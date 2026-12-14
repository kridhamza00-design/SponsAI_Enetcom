import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { withOrg, schema as s, type Tx } from "@/db";
import { toNumber } from "@/lib/util";
import { draftConversationReply } from "@/ai/tasks";
import { AIBudgetError, AIOutputError } from "@/ai/client";
import { loadProspect, upsertDraft, sendMessageInternal, refresh, type Ctx } from "@/server/outreach";

/* Reply drafting and the autopilot decision. Server-only: callable from actions and from the mailbox sync job. */
const aiErr = (e: unknown) => (e instanceof AIBudgetError ? "ai.budgetBlocked" : e instanceof AIOutputError ? "ai.failed" : "common.error");

/* ───────── Shared loaders ───────── */
export async function sponsorContext(tx: Tx, prospectId: string) {
  const base = await loadProspect(tx, prospectId);
  const [org] = await tx.select().from(s.organizations).where(eq(s.organizations.id, base.ev.organizationId));
  const thread = await tx.select().from(s.messages).where(eq(s.messages.prospectId, prospectId)).orderBy(asc(s.messages.createdAt));
  const [qual] = await tx.select().from(s.qualifications).where(eq(s.qualifications.prospectId, prospectId)).orderBy(desc(s.qualifications.version)).limit(1);
  const [dossier] = await tx.select().from(s.dossierVersions).where(eq(s.dossierVersions.prospectId, prospectId)).orderBy(desc(s.dossierVersions.version)).limit(1);
  const [deal] = await tx.select().from(s.deals).where(and(eq(s.deals.prospectId, prospectId), inArray(s.deals.status, ["proposed", "negotiating", "agreed", "signed"]))).orderBy(desc(s.deals.createdAt)).limit(1);
  const packages = await tx.select().from(s.packages).where(eq(s.packages.eventId, base.ev.id));
  const benefits = await tx.select().from(s.benefits).where(eq(s.benefits.eventId, base.ev.id));
  return { ...base, org, thread: thread.filter((m) => m.direction === "inbound" || m.status === "sent"), qual, dossier, deal, packages, benefits };
}

export const pkgView = (pk: typeof s.packages.$inferSelect, benefits: (typeof s.benefits.$inferSelect)[]) => ({
  name: pk.name, price: toNumber(pk.price),
  includes: pk.lines.map((l) => { const b = benefits.find((x) => x.id === l.benefitId); return b ? `${l.quantity} × ${b.name}` : null; }).filter((x): x is string => !!x),
});
export const dealView = (d: typeof s.deals.$inferSelect | undefined) => d ? { title: d.title, status: d.status, proposed: toNumber(d.proposedAmount), contracted: toNumber(d.contractedAmount), inKind: toNumber(d.inKindValue), exclusivity: d.exclusivity, unresolved: d.unresolved } : null;

/**
 * The AI drafts the next reply. Hybrid/manual: it stays a draft for a member to approve.
 * Autopilot: sent only if a mandate exists, the AI says it stays within it, the amount is inside the
 * bounds (checked here, not trusted from the model) and nothing calls for a human. Otherwise it escalates.
 */
export type ReplyDraftResult = { error?: string; ok?: string; sent?: boolean; escalated?: string | null };
export async function runReplyDraft(ctx: Ctx, senderName: string, eventId: string, prospectId: string, locale: "fr" | "en"): Promise<ReplyDraftResult> {
  const c = await withOrg(ctx, (tx) => sponsorContext(tx, prospectId));
  const mode = c.p.modeOverride ?? c.ev.negotiationMode;
  const mandate = mode === "autopilot" ? c.p.mandate : null;
  const fr = locale === "fr";
  let draftId: string;
  let reason: string | null = null;
  try {
    const { data } = await draftConversationReply(ctx, eventId, {
      orgName: c.org.name, senderName, company: c.co.name, mandate, deal: dealView(c.deal),
      packages: c.packages.map((pk) => pkgView(pk, c.benefits)), limits: c.ev.brief?.negotiationLimits ?? [],
      thread: c.thread.slice(-12).map((m) => ({ direction: m.direction, subject: m.subject, body: m.body.slice(0, 4000) })),
    }, locale);
    const amountOk = data.proposedAmount === null || (!!mandate && data.proposedAmount >= mandate.minPrice && data.proposedAmount <= mandate.maxDealValue);
    const lastIn = [...c.thread].reverse().find((m) => m.direction === "inbound");
    reason = mode !== "autopilot" ? null
      : !mandate ? (fr ? "Aucun mandat défini pour ce sponsor" : "No mandate set for this sponsor")
      : data.escalate ? data.escalationReason || (fr ? "Décision humaine requise" : "Needs a human decision")
      : !data.withinMandate ? (fr ? "La meilleure réponse sort du mandat" : "The best reply falls outside the mandate")
      : !amountOk ? (fr ? `Montant proposé (${data.proposedAmount}) hors mandat` : `Proposed amount (${data.proposedAmount}) outside the mandate`)
      : lastIn?.classificationConfidence === "low" ? (fr ? "Réponse ambiguë ou lecture incertaine" : "Ambiguous reply or uncertain reading")
      : lastIn && (lastIn.classification === "refusal" || lastIn.classification === "unsubscribe") ? (fr ? "Le sponsor a refusé ou demandé l'arrêt" : "The sponsor declined or asked to stop")
      : c.deal?.status === "agreed" || c.deal?.status === "signed" ? (fr ? "Accord prêt à signer : l'autopilote ne signe jamais" : "Deal ready to sign: the autopilot never signs")
      : null;
    const m = await upsertDraft(ctx, prospectId, "negotiation", c.p.contactEmail, data.subject, data.body, { escalationReason: reason });
    draftId = m.id;
  } catch (e) { return { error: aiErr(e) }; }

  if (mode !== "autopilot") { refresh(eventId); return {}; }
  if (reason) {
    // Logged so the daily digest can list what the autopilot handed back.
    await withOrg(ctx, (tx) => tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId, prospectId, type: "autopilot_escalated", summary: `${fr ? "L'autopilote a rendu la main" : "The autopilot handed back"} (${c.co.name}) : ${reason}` }));
    refresh(eventId);
    return { escalated: reason };
  }
  await withOrg(ctx, async (tx) => {
    const [m] = await tx.select().from(s.messages).where(eq(s.messages.id, draftId));
    await tx.update(s.messages).set({ approvedHash: m.contentHash, approvedAt: new Date(), status: "approved" }).where(eq(s.messages.id, draftId));
  });
  const r = await sendMessageInternal(ctx, senderName, eventId, draftId, { byAi: true });
  if (r.error) {
    // A send-time check failed (daily limit, opt-out, new reply): keep the draft and hand it back.
    // An uncertain delivery stays as it is so a member checks the mailbox before anything else goes out.
    if (r.error[0] !== "send.uncertain") await withOrg(ctx, (tx) => tx.update(s.messages).set({ status: "draft", approvedHash: null, approvedAt: null, escalationReason: r.error![0] }).where(eq(s.messages.id, draftId)));
    return { error: r.error[0], escalated: r.error[0] };
  }
  return { ok: "sponsor.autoSent", sent: true };
}


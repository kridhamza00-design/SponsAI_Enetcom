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
export async function runReplyDraft(ctx: Ctx, senderName: string, eventId: string, prospectId: string, locale: "fr" | "en"): Promise<{ error?: string; ok?: string }> {
  const c = await withOrg(ctx, (tx) => sponsorContext(tx, prospectId));
  const mode = c.p.modeOverride ?? c.ev.negotiationMode;
  const mandate = mode === "autopilot" ? c.p.mandate : null;
  let draftId: string;
  let auto = false;
  try {
    const { data } = await draftConversationReply(ctx, eventId, {
      orgName: c.org.name, senderName, company: c.co.name, mandate, deal: dealView(c.deal),
      packages: c.packages.map((pk) => pkgView(pk, c.benefits)), limits: c.ev.brief?.negotiationLimits ?? [],
      thread: c.thread.slice(-12).map((m) => ({ direction: m.direction, subject: m.subject, body: m.body.slice(0, 4000) })),
    }, locale);
    const amountOk = data.proposedAmount === null || (!!mandate && data.proposedAmount >= mandate.minPrice && data.proposedAmount <= mandate.maxDealValue);
    const lastIn = [...c.thread].reverse().find((m) => m.direction === "inbound");
    const unreadLanguage = lastIn?.classificationConfidence === "low";
    const reason = mode !== "autopilot" ? null
      : !mandate ? "Aucun mandat défini pour ce sponsor"
      : data.escalate ? data.escalationReason || "Décision humaine requise"
      : !data.withinMandate ? "La meilleure réponse sort du mandat"
      : !amountOk ? `Montant proposé (${data.proposedAmount}) hors mandat`
      : unreadLanguage ? "Réponse ambiguë ou lecture incertaine"
      : c.deal?.status === "agreed" ? "Accord prêt à signer : l'autopilote ne signe jamais"
      : null;
    auto = mode === "autopilot" && reason === null;
    const m = await upsertDraft(ctx, prospectId, "negotiation", c.p.contactEmail, data.subject, data.body, { escalationReason: reason });
    draftId = m.id;
  } catch (e) { return { error: aiErr(e) }; }

  if (auto) {
    await withOrg(ctx, async (tx) => {
      const [m] = await tx.select().from(s.messages).where(eq(s.messages.id, draftId));
      await tx.update(s.messages).set({ approvedHash: m.contentHash, approvedAt: new Date(), status: "approved" }).where(eq(s.messages.id, draftId));
    });
    const r = await sendMessageInternal(ctx, senderName, eventId, draftId, { byAi: true });
    if (r.error) return { error: r.error[0] };
    return { ok: "sponsor.autoSent" };
  }
  refresh(eventId);
  return {};
}


import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { withOrg, schema as s } from "@/db";
import { toNumber } from "@/lib/util";
import { draftConversationReply } from "@/ai/tasks";
import { loadProspect, upsertDraft, sendMessageInternal, refresh, type Ctx } from "@/server/outreach";

/* Server-only. Takes an explicit org context, so it must never be exported from a "use server" file. */

async function replyContext(ctx: Ctx, prospectId: string) {
  return withOrg(ctx, async (tx) => {
    const base = await loadProspect(tx, prospectId);
    const [org] = await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId));
    const thread = (await tx.select().from(s.messages).where(eq(s.messages.prospectId, prospectId)).orderBy(asc(s.messages.createdAt)))
      .filter((m) => m.direction === "inbound" || m.status === "sent");
    const [deal] = await tx.select().from(s.deals).where(and(eq(s.deals.prospectId, prospectId), inArray(s.deals.status, ["proposed", "negotiating", "agreed", "signed"]))).orderBy(desc(s.deals.createdAt)).limit(1);
    const packages = await tx.select().from(s.packages).where(eq(s.packages.eventId, base.ev.id));
    const benefits = await tx.select().from(s.benefits).where(eq(s.benefits.eventId, base.ev.id));
    return { ...base, org, thread, deal, packages, benefits };
  });
}

export type AutoReplyResult = { error?: string; sent?: boolean; escalated?: string | null };

/**
 * The AI drafts the next reply. Manual/hybrid: it stays a draft for a member to approve.
 * Autopilot: sent only if this deal has a mandate, the AI says it stays within it, the amount is inside the
 * bounds (checked here, not trusted from the model) and nothing calls for a human. Otherwise it escalates.
 * The autopilot never signs: an agreed deal always goes back to the team.
 */
export async function aiReply(ctx: Ctx, senderName: string, locale: "fr" | "en", eventId: string, prospectId: string): Promise<AutoReplyResult> {
  const c = await replyContext(ctx, prospectId);
  const mode = c.p.modeOverride ?? c.ev.negotiationMode;
  const mandate = mode === "autopilot" ? c.p.mandate : null;
  const { data } = await draftConversationReply(ctx, eventId, {
    orgName: c.org.name, senderName, company: c.co.name, mandate,
    deal: c.deal ? { title: c.deal.title, status: c.deal.status, proposed: toNumber(c.deal.proposedAmount), contracted: toNumber(c.deal.contractedAmount), inKind: toNumber(c.deal.inKindValue), exclusivity: c.deal.exclusivity, unresolved: c.deal.unresolved, proposedAmount: c.deal.proposedAmount } : null,
    packages: c.packages.map((pk) => ({ name: pk.name, price: toNumber(pk.price), includes: pk.lines.map((l) => { const b = c.benefits.find((x) => x.id === l.benefitId); return b ? `${l.quantity} × ${b.name}` : null; }).filter(Boolean) })),
    limits: c.ev.brief?.negotiationLimits ?? [],
    thread: c.thread.slice(-12).map((m) => ({ direction: m.direction, subject: m.subject, body: m.body.slice(0, 4000) })),
  }, locale);
  const fr = locale === "fr";
  const amountOk = data.proposedAmount === null || (!!mandate && data.proposedAmount >= mandate.minPrice && data.proposedAmount <= mandate.maxDealValue);
  const lastIn = [...c.thread].reverse().find((m) => m.direction === "inbound");
  const reason = mode !== "autopilot" ? null
    : !mandate ? (fr ? "Aucun mandat défini pour ce sponsor" : "No mandate set for this sponsor")
    : data.escalate ? data.escalationReason || (fr ? "Décision humaine requise" : "Needs a human decision")
    : !data.withinMandate ? (fr ? "La meilleure réponse sort du mandat" : "The best reply falls outside the mandate")
    : !amountOk ? (fr ? `Montant proposé (${data.proposedAmount}) hors mandat` : `Proposed amount (${data.proposedAmount}) outside the mandate`)
    : lastIn?.classificationConfidence === "low" ? (fr ? "Réponse ambiguë ou lecture incertaine" : "Ambiguous reply or uncertain reading")
    : lastIn && (lastIn.classification === "refusal" || lastIn.classification === "unsubscribe") ? (fr ? "Le sponsor a refusé ou demandé l'arrêt" : "The sponsor declined or asked to stop")
    : c.deal?.status === "agreed" || c.deal?.status === "signed" ? (fr ? "Accord prêt à signer : l'autopilote ne signe jamais" : "Deal ready to sign: the autopilot never signs")
    : null;
  const m = await upsertDraft(ctx, prospectId, "negotiation", c.p.contactEmail, data.subject, data.body, { escalationReason: reason });
  if (reason) {
    await withOrg(ctx, (tx) => tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId, prospectId, type: "autopilot_escalated", summary: `${fr ? "L'autopilote a rendu la main" : "The autopilot handed back"} (${c.co.name}) : ${reason}` }));
  }
  if (mode !== "autopilot" || reason) { refresh(eventId); return { escalated: reason }; }

  await withOrg(ctx, (tx) => tx.update(s.messages).set({ approvedHash: m.contentHash, approvedAt: new Date(), status: "approved" }).where(eq(s.messages.id, m.id)));
  const r = await sendMessageInternal(ctx, senderName, eventId, m.id, { byAi: true });
  if (r.error) {
    // A send-time check failed (daily limit, opt-out, new reply). Keep the draft and hand it back.
    // An uncertain delivery stays as it is: a member checks the mailbox before anything else goes out.
    if (r.error[0] !== "send.uncertain") await withOrg(ctx, (tx) => tx.update(s.messages).set({ status: "draft", approvedHash: null, approvedAt: null, escalationReason: r.error![0] }).where(eq(s.messages.id, m.id)));
    return { error: r.error[0], escalated: r.error[0] };
  }
  return { sent: true };
}

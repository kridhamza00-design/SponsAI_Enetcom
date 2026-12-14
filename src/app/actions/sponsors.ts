"use server";
import { z } from "zod";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { withOrg, schema as s, type Tx } from "@/db";
import { appContext } from "@/lib/context";
import { contentHash, randomToken, toNumber } from "@/lib/util";
import { heldByBenefit } from "@/lib/capacity";
import { checkCapacity, type Capacity } from "@/domain/deals";
import { advanceTo, isSponsorStage, type Stage } from "@/domain/pipeline";
import { relationshipInsight, extractQualification, generateDossier, negotiationCopilot, draftConversationReply } from "@/ai/tasks";
import { AIBudgetError, AIOutputError } from "@/ai/client";
import { loadProspect, upsertDraft, sendMessageInternal, refresh, type Ctx } from "@/server/outreach";
import type { AutopilotMandate, DealLine, DossierContent, SponsorQualification } from "@/db/schema";

const aiErr = (e: unknown) => (e instanceof AIBudgetError ? "ai.budgetBlocked" : e instanceof AIOutputError ? "ai.failed" : "common.error");
type R = { error?: string; ok?: string };

/* ───────── Shared loaders ───────── */
async function sponsorContext(tx: Tx, prospectId: string) {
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

async function setStage(tx: Tx, ctx: Ctx, p: { id: string; stage: Stage; eventId: string }, to: Stage, summary?: string) {
  const next = advanceTo(p.stage, to);
  if (next === p.stage) return;
  await tx.update(s.prospects).set({ stage: next, stageChangedAt: new Date() }).where(eq(s.prospects.id, p.id));
  if (summary) await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId: p.eventId, prospectId: p.id, actorId: ctx.userId, type: "stage", summary });
}

const pkgView = (pk: typeof s.packages.$inferSelect, benefits: (typeof s.benefits.$inferSelect)[]) => ({
  name: pk.name, price: toNumber(pk.price),
  includes: pk.lines.map((l) => { const b = benefits.find((x) => x.id === l.benefitId); return b ? `${l.quantity} × ${b.name}` : null; }).filter((x): x is string => !!x),
});
const dealView = (d: typeof s.deals.$inferSelect | undefined) => d ? { title: d.title, status: d.status, proposed: toNumber(d.proposedAmount), contracted: toNumber(d.contractedAmount), inKind: toNumber(d.inKindValue), exclusivity: d.exclusivity, unresolved: d.unresolved } : null;

/* ───────── AI summary of the relationship ───────── */
export async function refreshInsight(eventId: string, prospectId: string): Promise<R> {
  const { ctx, locale } = await appContext();
  const c = await withOrg(ctx, (tx) => sponsorContext(tx, prospectId));
  try {
    const { data } = await relationshipInsight(ctx, eventId, {
      orgName: c.org.name, company: c.co.name, stage: c.p.stage, qualification: c.qual?.data ?? null, deal: dealView(c.deal),
      dossier: c.dossier ? { version: c.dossier.version, status: c.dossier.status, options: c.dossier.content.options.map((o) => `${o.name} ${o.price}`) } : null,
      thread: c.thread.slice(-12).map((m) => ({ direction: m.direction, body: m.body.slice(0, 3000), at: (m.sentAt ?? m.createdAt).toISOString().slice(0, 10) })),
      limits: c.ev.brief?.negotiationLimits ?? [],
    }, locale);
    await withOrg(ctx, (tx) => tx.update(s.prospects).set({ insight: data, insightAt: new Date() }).where(eq(s.prospects.id, prospectId)));
  } catch (e) { return { error: aiErr(e) }; }
  refresh(eventId);
  return {};
}

/* ───────── Qualification (what the sponsor actually said) ───────── */
export async function extractQualificationAction(eventId: string, prospectId: string): Promise<R> {
  const { ctx, locale } = await appContext();
  const c = await withOrg(ctx, (tx) => sponsorContext(tx, prospectId));
  const replies = c.thread.filter((m) => m.direction === "inbound").map((m) => m.body);
  if (!replies.length) return { error: "sponsor.noReplies" };
  try {
    const { data } = await extractQualification(ctx, eventId, c.co.name, replies, c.qual?.confirmedAt ? c.qual.data : null, locale);
    await withOrg(ctx, (tx) => tx.insert(s.qualifications).values({ organizationId: ctx.orgId, prospectId, version: (c.qual?.version ?? 0) + 1, data }));
  } catch (e) { return { error: aiErr(e) }; }
  refresh(eventId);
  return {};
}

const lines = (v: FormDataEntryValue | null) => String(v ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
export async function saveQualification(eventId: string, prospectId: string, form: FormData) {
  const { ctx, session } = await appContext();
  const confirm = form.get("intent") === "confirm";
  const data: SponsorQualification = {
    objectives: String(form.get("objectives") ?? ""), audienceSought: String(form.get("audienceSought") ?? ""),
    contributionTypes: String(form.get("contributionTypes") ?? "").split(",").map((x) => x.trim()).filter(Boolean),
    budgetRange: String(form.get("budgetRange") ?? ""), timeline: String(form.get("timeline") ?? ""), requirements: String(form.get("requirements") ?? ""),
    decisionProcess: String(form.get("decisionProcess") ?? ""), unknowns: lines(form.get("unknowns")),
  };
  await withOrg(ctx, async (tx) => {
    const { p, co } = await loadProspect(tx, prospectId);
    const [last] = await tx.select().from(s.qualifications).where(eq(s.qualifications.prospectId, prospectId)).orderBy(desc(s.qualifications.version)).limit(1);
    const same = last && JSON.stringify(last.data) === JSON.stringify(data);
    if (same && !last.confirmedAt && confirm) await tx.update(s.qualifications).set({ confirmedAt: new Date() }).where(eq(s.qualifications.id, last.id));
    else if (!same) await tx.insert(s.qualifications).values({ organizationId: ctx.orgId, prospectId, version: (last?.version ?? 0) + 1, data, confirmedAt: confirm ? new Date() : null });
    if (confirm) {
      await setStage(tx, ctx, p, "qualification", `${session.name} a confirmé la qualification de ${co.name}`);
      // A dossier generated before this qualification must be reviewed.
      await tx.update(s.dossierVersions).set({ needsReview: true }).where(and(eq(s.dossierVersions.prospectId, prospectId), eq(s.dossierVersions.status, "draft")));
    }
  });
  refresh(eventId);
}

/* ───────── Dossier ───────── */
export async function generateDossierAction(eventId: string, prospectId: string): Promise<R> {
  const { ctx, locale } = await appContext();
  const c = await withOrg(ctx, async (tx) => ({
    ...(await sponsorContext(tx, prospectId)),
    facts: await tx.select().from(s.companyFacts).where(and(eq(s.companyFacts.verification, "verified"), eq(s.companyFacts.dismissed, false))),
  }));
  if (!isSponsorStage(c.p.stage)) return { error: "gate.needInterest" };
  if (!c.qual?.confirmedAt) return { error: "sponsor.needQualification" };
  try {
    const { data } = await generateDossier(ctx, eventId, {
      orgName: c.org.name, dnaSummary: c.org.dnaSummary?.summary ?? "",
      event: { name: c.ev.name, type: c.ev.type, city: c.ev.city, venue: c.ev.venue, startsOn: c.ev.startsOn, endsOn: c.ev.endsOn, audienceSize: c.ev.audienceSize, audience: c.ev.audienceDescription, website: c.ev.website },
      brief: c.ev.brief, company: { name: c.co.name, sector: c.co.sector }, verifiedFacts: c.facts.filter((f) => f.companyId === c.co.id).map((f) => f.statement),
      qualification: c.qual.data, packages: c.packages.map((pk) => pkgView(pk, c.benefits)), currency: c.ev.currency,
    }, locale);
    await withOrg(ctx, async (tx) => {
      const [last] = await tx.select({ v: s.dossierVersions.version }).from(s.dossierVersions).where(eq(s.dossierVersions.prospectId, prospectId)).orderBy(desc(s.dossierVersions.version)).limit(1);
      await tx.insert(s.dossierVersions).values({ organizationId: ctx.orgId, prospectId, version: (last?.v ?? 0) + 1, content: data, briefVersion: c.ev.briefVersion, qualificationVersion: c.qual!.version, contentHash: contentHash(JSON.stringify(data)) });
    });
  } catch (e) { return { error: aiErr(e) }; }
  refresh(eventId);
  return {};
}

const DossierEdit = z.object({ title: z.string().min(1), intro: z.string(), whyYou: z.string(), audience: z.string(), mutualBenefits: z.string(), activation: z.string(), limits: z.string(), questions: z.string(), nextSteps: z.string() });
export async function saveDossier(eventId: string, dossierId: string, form: FormData) {
  const { ctx } = await appContext();
  const d = DossierEdit.parse(Object.fromEntries(form));
  await withOrg(ctx, async (tx) => {
    const [dv] = await tx.select().from(s.dossierVersions).where(eq(s.dossierVersions.id, dossierId)).for("update");
    if (!dv || dv.status !== "draft") return; // approved versions are immutable
    const content: DossierContent = { ...dv.content, title: d.title, intro: d.intro, whyYou: d.whyYou, audience: d.audience, nextSteps: d.nextSteps,
      mutualBenefits: lines(d.mutualBenefits), activation: lines(d.activation), limits: lines(d.limits), questions: lines(d.questions) };
    await tx.update(s.dossierVersions).set({ content, contentHash: contentHash(JSON.stringify(content)), needsReview: false }).where(eq(s.dossierVersions.id, dossierId));
  });
  refresh(eventId);
}

export async function approveDossier(eventId: string, dossierId: string) {
  const { ctx, session } = await appContext();
  await withOrg(ctx, async (tx) => {
    const [dv] = await tx.select().from(s.dossierVersions).where(eq(s.dossierVersions.id, dossierId));
    if (!dv || dv.status !== "draft") return;
    await tx.update(s.dossierVersions).set({ status: "approved", approvedAt: new Date(), needsReview: false }).where(eq(s.dossierVersions.id, dossierId));
    const { p, co } = await loadProspect(tx, dv.prospectId);
    await setStage(tx, ctx, p, "dossier_ready", `${session.name} a approuvé le dossier v${dv.version} pour ${co.name}`);
  });
  refresh(eventId);
}

/** Creates a 14-day share link and prepares the email that carries it, for approval in the Conversation page. */
export async function prepareDossierEmail(eventId: string, dossierId: string): Promise<R> {
  const { ctx, session, locale } = await appContext();
  const res = await withOrg(ctx, async (tx) => {
    const [dv] = await tx.select().from(s.dossierVersions).where(eq(s.dossierVersions.id, dossierId));
    if (!dv || dv.status === "draft") return { error: "sponsor.approveFirst" };
    const { p, co, ev } = await loadProspect(tx, dv.prospectId);
    const token = randomToken(24);
    await tx.insert(s.shareLinks).values({ organizationId: ctx.orgId, dossierVersionId: dv.id, token, expiresAt: new Date(Date.now() + 14 * 864e5) });
    const url = `${process.env.APP_URL ?? "http://localhost:3000"}/share/${token}`;
    const fr = locale === "fr";
    const hello = p.contactName ? (fr ? `Bonjour ${p.contactName},` : `Hello ${p.contactName},`) : fr ? "Bonjour," : "Hello,";
    const body = fr
      ? `${hello}\n\nComme convenu, voici le dossier de partenariat que nous avons préparé pour ${co.name} dans le cadre de ${ev.name} :\n${url}\n\nIl reprend ce que vous nous avez partagé et propose quelques options. Nous restons disponibles pour en discuter et l'ajuster.\n\nBien cordialement,\n${session.name}`
      : `${hello}\n\nAs discussed, here is the partnership proposal we prepared for ${co.name} for ${ev.name}:\n${url}\n\nIt reflects what you shared with us and suggests a few options. We are happy to discuss and adjust it.\n\nBest regards,\n${session.name}`;
    return { p, subject: `${ev.name} × ${co.name} : ${fr ? "dossier de partenariat" : "partnership proposal"}`, body };
  });
  if ("error" in res) return { error: res.error };
  await upsertDraft(ctx, res.p.id, "dossier", res.p.contactEmail, res.subject, res.body);
  refresh(eventId);
  return { ok: "conversation" };
}

export async function revokeShareLink(eventId: string, linkId: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.update(s.shareLinks).set({ revokedAt: new Date() }).where(and(eq(s.shareLinks.id, linkId), isNull(s.shareLinks.revokedAt))));
  refresh(eventId);
}

/* ───────── Negotiation mode and autopilot mandate ───────── */
export async function setSponsorMode(eventId: string, prospectId: string, mode: string) {
  const { ctx } = await appContext();
  const m = z.enum(["manual", "hybrid", "autopilot", "inherit"]).parse(mode);
  await withOrg(ctx, (tx) => tx.update(s.prospects).set({ modeOverride: m === "inherit" ? null : m }).where(eq(s.prospects.id, prospectId)));
  refresh(eventId);
}

export async function saveMandate(eventId: string, prospectId: string, form: FormData) {
  const { ctx } = await appContext();
  const max = Number(form.get("maxDealValue")), min = Number(form.get("minPrice"));
  if (!(max > 0) || !(min >= 0) || min > max) return;
  const mandate: AutopilotMandate = { maxDealValue: max, minPrice: min, allowedConcessions: lines(form.get("allowed")), forbidden: lines(form.get("forbidden")) };
  await withOrg(ctx, (tx) => tx.update(s.prospects).set({ mandate }).where(eq(s.prospects.id, prospectId)));
  refresh(eventId);
}

/* ───────── Conversation ───────── */
export async function newBlankDraft(eventId: string, prospectId: string) {
  const { ctx } = await appContext();
  const { p, subject } = await withOrg(ctx, async (tx) => {
    const { p } = await loadProspect(tx, prospectId);
    const [last] = await tx.select().from(s.messages).where(and(eq(s.messages.prospectId, prospectId), inArray(s.messages.status, ["sent", "received"]))).orderBy(desc(s.messages.createdAt)).limit(1);
    return { p, subject: last?.subject ? (last.subject.startsWith("Re:") ? last.subject : `Re: ${last.subject}`) : "" };
  });
  await upsertDraft(ctx, p.id, "negotiation", p.contactEmail, subject, " ");
  refresh(eventId);
}

/**
 * The AI drafts the next reply. Hybrid/manual: it stays a draft for a member to approve.
 * Autopilot: sent only if a mandate exists, the AI says it stays within it, the amount is inside the
 * bounds (checked here, not trusted from the model) and nothing calls for a human. Otherwise it escalates.
 */
export async function draftReplyAction(eventId: string, prospectId: string): Promise<R> {
  const { ctx, session, locale } = await appContext();
  const c = await withOrg(ctx, (tx) => sponsorContext(tx, prospectId));
  const mode = c.p.modeOverride ?? c.ev.negotiationMode;
  const mandate = mode === "autopilot" ? c.p.mandate : null;
  let draftId: string;
  let auto = false;
  try {
    const { data } = await draftConversationReply(ctx, eventId, {
      orgName: c.org.name, senderName: session.name, company: c.co.name, mandate, deal: dealView(c.deal),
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
    const r = await sendMessageInternal(ctx, session.name, eventId, draftId, { byAi: true });
    if (r.error) return { error: r.error[0] };
    return { ok: "sponsor.autoSent" };
  }
  refresh(eventId);
  return {};
}

export async function copilotAction(eventId: string, prospectId: string) {
  const { ctx, locale } = await appContext();
  const c = await withOrg(ctx, async (tx) => {
    const base = await sponsorContext(tx, prospectId);
    const held = await heldByBenefit(tx, base.benefits.map((b) => b.id), base.deal?.id);
    return { ...base, held };
  });
  try {
    const { data } = await negotiationCopilot(ctx, eventId, {
      orgName: c.org.name, company: c.co.name, limits: c.ev.brief?.negotiationLimits ?? [], deal: dealView(c.deal) ?? {},
      inventory: c.benefits.map((b) => ({ name: b.name, available: b.quantityTotal - (c.held.get(b.id) ?? 0), unitCost: toNumber(b.unitCost), exclusive: b.exclusive })),
      thread: c.thread.slice(-12).map((m) => ({ direction: m.direction, body: m.body.slice(0, 4000) })),
    }, locale);
    return { data };
  } catch (e) { return { error: aiErr(e) }; }
}

/** Puts the copilot's suggested reply into the current draft (a member still approves it). */
export async function applyCopilotReply(eventId: string, prospectId: string, body: string) {
  const { ctx } = await appContext();
  const text = z.string().min(1).max(20000).parse(body);
  const { p, subject } = await withOrg(ctx, async (tx) => {
    const { p } = await loadProspect(tx, prospectId);
    const [last] = await tx.select().from(s.messages).where(and(eq(s.messages.prospectId, prospectId), inArray(s.messages.status, ["sent", "received"]))).orderBy(desc(s.messages.createdAt)).limit(1);
    return { p, subject: last?.subject ? (last.subject.startsWith("Re:") ? last.subject : `Re: ${last.subject}`) : "" };
  });
  await upsertDraft(ctx, p.id, "negotiation", p.contactEmail, subject, text);
  refresh(eventId);
}

/* ───────── Deal ───────── */
async function capacityFor(tx: Tx, eventId: string, excludeDealId?: string): Promise<Capacity[]> {
  const benefits = await tx.select().from(s.benefits).where(eq(s.benefits.eventId, eventId)).for("update");
  const held = await heldByBenefit(tx, benefits.map((b) => b.id), excludeDealId);
  return benefits.map((b) => ({ benefitId: b.id, name: b.name, total: b.quantityTotal, exclusive: b.exclusive, held: held.get(b.id) ?? 0, heldByOtherDeals: held.get(b.id) ?? 0 }));
}

async function reserve(tx: Tx, orgId: string, dealId: string, dealLines: DealLine[], status: "reserved" | "committed") {
  await tx.delete(s.reservations).where(eq(s.reservations.dealId, dealId));
  const rows = dealLines.filter((l) => l.quantity > 0).map((l) => ({ organizationId: orgId, dealId, benefitId: l.benefitId, quantity: l.quantity, status, expiresAt: status === "reserved" ? new Date(Date.now() + 21 * 864e5) : null }));
  if (rows.length) await tx.insert(s.reservations).values(rows);
}

export async function createDeal(eventId: string, prospectId: string, form: FormData): Promise<R> {
  const { ctx, session } = await appContext();
  const packageId = String(form.get("packageId") ?? "");
  return withOrg(ctx, async (tx) => {
    const { p, co, ev } = await loadProspect(tx, prospectId);
    const [existing] = await tx.select().from(s.deals).where(and(eq(s.deals.prospectId, prospectId), inArray(s.deals.status, ["proposed", "negotiating", "agreed", "signed"])));
    if (existing) return { error: "sponsor.dealExists" };
    const [pk] = packageId ? await tx.select().from(s.packages).where(and(eq(s.packages.id, packageId), eq(s.packages.eventId, ev.id))) : [];
    const dl: DealLine[] = pk?.lines ?? [];
    const problems = checkCapacity(dl, await capacityFor(tx, ev.id));
    if (problems.length) return { error: problems.join(" · ") };
    const [d] = await tx.insert(s.deals).values({ organizationId: ctx.orgId, prospectId, title: pk?.name ?? `${co.name} × ${ev.name}`, proposedAmount: pk?.price ?? "0", currency: ev.currency, lines: dl, status: "proposed" }).returning();
    await reserve(tx, ctx.orgId, d.id, dl, "reserved");
    await setStage(tx, ctx, p, "negotiation", `${session.name} a préparé une proposition pour ${co.name}`);
    refresh(eventId);
    return {};
  });
}

const DealEdit = z.object({
  title: z.string().trim().min(1), proposedAmount: z.coerce.number().min(0), inKindValue: z.coerce.number().min(0),
  inKindDescription: z.string(), exclusivity: z.string(), unresolved: z.string(), dueOn: z.string(),
});
export async function updateDeal(eventId: string, dealId: string, form: FormData): Promise<R> {
  const { ctx } = await appContext();
  const d = DealEdit.parse(Object.fromEntries([...form.entries()].filter(([k]) => !k.startsWith("q_") && !k.startsWith("$"))));
  const dl: DealLine[] = [...form.entries()].filter(([k]) => k.startsWith("q_")).map(([k, v]) => ({ benefitId: k.slice(2), quantity: Math.max(0, Math.floor(Number(v) || 0)) })).filter((l) => l.quantity > 0);
  const res = await withOrg(ctx, async (tx) => {
    const [deal] = await tx.select().from(s.deals).where(eq(s.deals.id, dealId)).for("update");
    if (!deal || deal.status === "signed" || deal.status === "cancelled") return { error: "sponsor.dealLocked" };
    const { ev } = await loadProspect(tx, deal.prospectId);
    const problems = checkCapacity(dl, await capacityFor(tx, ev.id, deal.id));
    if (problems.length) return { error: problems.join(" · ") };
    await tx.update(s.deals).set({ title: d.title, proposedAmount: d.proposedAmount.toFixed(3), inKindValue: d.inKindValue.toFixed(3), inKindDescription: d.inKindDescription || null, exclusivity: d.exclusivity || null, unresolved: d.unresolved || null, dueOn: d.dueOn || null, lines: dl, status: deal.status === "proposed" ? "negotiating" : deal.status }).where(eq(s.deals.id, dealId));
    await reserve(tx, ctx.orgId, deal.id, dl, deal.status === "agreed" ? "committed" : "reserved");
    return {};
  });
  refresh(eventId);
  return res;
}

export async function markAgreed(eventId: string, dealId: string, form: FormData): Promise<R> {
  const { ctx, session } = await appContext();
  const amount = Number(form.get("contractedAmount"));
  if (!(amount >= 0)) return { error: "common.required" };
  await withOrg(ctx, async (tx) => {
    const [deal] = await tx.select().from(s.deals).where(eq(s.deals.id, dealId)).for("update");
    if (!deal || deal.status === "signed" || deal.status === "cancelled") return;
    await tx.update(s.deals).set({ status: "agreed", contractedAmount: amount.toFixed(3) }).where(eq(s.deals.id, dealId));
    await reserve(tx, ctx.orgId, deal.id, deal.lines, "committed");
    const { p, co } = await loadProspect(tx, deal.prospectId);
    await setStage(tx, ctx, p, "agreed", `${session.name} a enregistré un accord avec ${co.name}`);
  });
  refresh(eventId);
  return {};
}

const MAX_CONTRACT = 10 * 1024 * 1024;
export async function signDeal(eventId: string, dealId: string, form: FormData): Promise<R> {
  const { ctx, session } = await appContext();
  if (form.get("confirm") !== "on") return { error: "sponsor.confirmSigned" };
  const file = form.get("contract");
  if (!(file instanceof File) || file.size === 0) return { error: "sponsor.needContract" };
  if (file.size > MAX_CONTRACT) return { error: "source.tooBig" };
  const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  return withOrg(ctx, async (tx) => {
    const [deal] = await tx.select().from(s.deals).where(eq(s.deals.id, dealId)).for("update");
    if (!deal || deal.status !== "agreed") return { error: "gate.needAgreedDeal" };
    const dir = path.join(process.env.UPLOAD_DIR ?? path.join(process.cwd(), "data", "uploads"), ctx.orgId, "contracts");
    await mkdir(dir, { recursive: true });
    const stored = `${deal.id}-${safe}`;
    await writeFile(path.join(dir, stored), Buffer.from(await file.arrayBuffer()));
    await tx.update(s.deals).set({ status: "signed", signedAt: new Date(), contractFileName: stored }).where(eq(s.deals.id, dealId));
    const { p, co } = await loadProspect(tx, deal.prospectId);
    await setStage(tx, ctx, p, "signed", `${session.name} a enregistré le contrat signé avec ${co.name}`);
    refresh(eventId);
    return {};
  });
}

export async function addPayment(eventId: string, dealId: string, form: FormData): Promise<R> {
  const { ctx, session } = await appContext();
  const d = z.object({ amount: z.coerce.number().positive(), receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reference: z.string(), kind: z.enum(["cash", "in_kind"]) }).safeParse(Object.fromEntries(form));
  if (!d.success) return { error: "common.required" };
  await withOrg(ctx, async (tx) => {
    const [deal] = await tx.select().from(s.deals).where(eq(s.deals.id, dealId));
    if (!deal || deal.status !== "signed") return;
    await tx.insert(s.payments).values({ organizationId: ctx.orgId, dealId, amount: d.data.amount.toFixed(3), currency: deal.currency, kind: d.data.kind, receivedOn: d.data.receivedOn, reference: d.data.reference || null });
    const { p, co } = await loadProspect(tx, deal.prospectId);
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId, prospectId: p.id, actorId: ctx.userId, type: "payment", summary: `${session.name} a enregistré un versement de ${co.name}` });
  });
  refresh(eventId);
  return {};
}

export async function cancelDeal(eventId: string, dealId: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, async (tx) => {
    const [deal] = await tx.select().from(s.deals).where(eq(s.deals.id, dealId));
    if (!deal || deal.status === "signed") return;
    await tx.update(s.deals).set({ status: "cancelled" }).where(eq(s.deals.id, dealId));
    await tx.update(s.reservations).set({ status: "released" }).where(eq(s.reservations.dealId, dealId));
  });
  refresh(eventId);
}

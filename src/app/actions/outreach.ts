"use server";
import { z } from "zod";
import { and, eq, gte, desc, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { withOrg, schema as s, type Tx } from "@/db";
import { appContext } from "@/lib/context";
import { contentHash } from "@/lib/util";
import { draftHandshake } from "@/ai/tasks";
import { AIBudgetError, AIOutputError } from "@/ai/client";
import { loadProspect, upsertDraft, sendMessageInternal, recordInbound, classifyInbound, refresh } from "@/server/outreach";
const aiErr = (e: unknown) => (e instanceof AIBudgetError ? "ai.budgetBlocked" : e instanceof AIOutputError ? "ai.failed" : "common.error");

export async function draftHandshakeAction(prospectId: string): Promise<{ error?: string }> {
  const { ctx, session, locale } = await appContext();
  const { p, co, ev, org, facts } = await withOrg(ctx, async (tx) => {
    const base = await loadProspect(tx, prospectId);
    return { ...base, org: (await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId)))[0],
      facts: await tx.select().from(s.companyFacts).where(and(eq(s.companyFacts.companyId, base.co.id), eq(s.companyFacts.verification, "verified"), eq(s.companyFacts.dismissed, false))) };
  });
  try {
    const { data } = await draftHandshake(ctx, ev.id, {
      orgName: org.name, senderName: session.name,
      event: { name: ev.name, type: ev.type, city: ev.city, startsOn: ev.startsOn, audienceSize: ev.audienceSize, audienceDescription: ev.audienceDescription, website: ev.website },
      brief: ev.brief, company: { name: co.name, sector: co.sector }, verifiedFacts: facts.map((f) => f.statement), contactName: p.contactName,
    }, locale);
    await upsertDraft(ctx, p.id, "handshake", p.contactEmail, data.subject, data.body);
  } catch (e) { return { error: aiErr(e) }; }
  refresh(ev.id);
  return {};
}

export async function saveDraft(eventId: string, messageId: string, form: FormData) {
  const { ctx } = await appContext();
  const d = z.object({ toEmail: z.email().or(z.literal("")), subject: z.string(), body: z.string().min(1) }).parse(Object.fromEntries(form));
  await withOrg(ctx, async (tx) => {
    const [m] = await tx.select().from(s.messages).where(eq(s.messages.id, messageId));
    if (!m || m.status === "sent") return;
    const hash = contentHash(d.toEmail || null, d.subject, d.body);
    if (hash === m.contentHash) return;
    await tx.update(s.messages).set({ toEmail: d.toEmail || null, subject: d.subject, body: d.body, contentHash: hash, revision: m.revision + 1, status: "draft", approvedHash: null, approvedAt: null }).where(eq(s.messages.id, messageId));
    if (d.toEmail) await tx.update(s.prospects).set({ contactEmail: d.toEmail }).where(eq(s.prospects.id, m.prospectId));
  });
  refresh(eventId);
}

export async function approveMessage(eventId: string, messageId: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, async (tx) => {
    const [m] = await tx.select().from(s.messages).where(eq(s.messages.id, messageId));
    if (!m || m.status === "sent") return;
    await tx.update(s.messages).set({ approvedHash: m.contentHash, approvedAt: new Date(), status: "approved" }).where(eq(s.messages.id, messageId));
  });
  refresh(eventId);
}

/** Re-checks everything right before transmission, then sends through the connected mailbox (or demo outbox). */
export async function sendMessage(eventId: string, messageId: string): Promise<{ error?: string[] }> {
  const { ctx, session } = await appContext();
  return sendMessageInternal(ctx, session.name, eventId, messageId);
}

/* ── Inbound replies ── */
export async function logReply(eventId: string, prospectId: string, body: string): Promise<{ error?: string }> {
  const { ctx, locale } = await appContext();
  const text = z.string().trim().min(2).max(20000).parse(body);
  const r = await recordInbound(ctx, prospectId, text);
  if (r) await classifyInbound(ctx, eventId, r.message.id, text, locale).catch(() => null);
  refresh(eventId);
  return {};
}

const CATS = ["interest", "dossier_request", "question", "redirect", "auto_reply", "refusal", "unsubscribe"] as const;
/** The organiser confirms the reading of a reply; only then does the pipeline move (spec 2.2.3). */
export async function confirmReply(eventId: string, messageId: string, category: (typeof CATS)[number], redirectTo?: string) {
  const { ctx, session } = await appContext();
  const cat = z.enum(CATS).parse(category);
  await withOrg(ctx, async (tx) => {
    const [m] = await tx.select().from(s.messages).where(eq(s.messages.id, messageId));
    const { p, co } = await loadProspect(tx, m.prospectId);
    await tx.update(s.messages).set({ classification: cat, classificationConfirmed: true }).where(eq(s.messages.id, messageId));
    const now = new Date();
    if (cat === "interest" || cat === "dossier_request") {
      if (["handshake_sent", "reply_to_qualify", "selected", "identified"].includes(p.stage)) await tx.update(s.prospects).set({ stage: "interested", stageChangedAt: now }).where(eq(s.prospects.id, p.id));
      await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId, prospectId: p.id, actorId: ctx.userId, type: "interest", summary: `${co.name} est intéressé : ajouté aux sponsors` });
    } else if (cat === "refusal") {
      await tx.update(s.prospects).set({ stage: "lost", lostReason: "Refus du sponsor", stageChangedAt: now }).where(eq(s.prospects.id, p.id));
    } else if (cat === "unsubscribe") {
      if (p.contactEmail) await tx.insert(s.suppressions).values({ organizationId: ctx.orgId, email: p.contactEmail.toLowerCase(), reason: "Demande du destinataire" }).onConflictDoNothing();
      await tx.update(s.prospects).set({ stage: "lost", lostReason: "Désinscription", stageChangedAt: now }).where(eq(s.prospects.id, p.id));
    } else if (cat === "redirect" && redirectTo && z.email().safeParse(redirectTo).success) {
      await tx.update(s.prospects).set({ contactEmail: redirectTo, stage: "selected", stageChangedAt: now, notes: `${p.notes ?? ""}\nRedirigé vers ${redirectTo} par ${session.name}`.trim() }).where(eq(s.prospects.id, p.id));
    }
  });
  refresh(eventId);
}

export async function updateContact(eventId: string, prospectId: string, form: FormData) {
  const { ctx } = await appContext();
  const d = z.object({ contactName: z.string().trim(), contactEmail: z.email().or(z.literal("")), contactRole: z.string().trim() }).parse(Object.fromEntries(form));
  await withOrg(ctx, (tx) => tx.update(s.prospects).set({ contactName: d.contactName || null, contactEmail: d.contactEmail || null, contactRole: d.contactRole || null }).where(eq(s.prospects.id, prospectId)));
  refresh(eventId);
}

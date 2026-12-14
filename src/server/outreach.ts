import "server-only";
import { and, eq, gte, desc, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { withOrg, schema as s, type Tx } from "@/db";
import { contentHash } from "@/lib/util";
import { preSendCheck } from "@/domain/outreach";
import { advanceTo, type Stage } from "@/domain/pipeline";
import { classifyReply } from "@/ai/tasks";
import { getMailer } from "@/email";
import { unsubscribeUrl } from "@/lib/unsubscribe";

/* Internal helpers that take an explicit org context. Never export these from a "use server" file:
   that would let a browser call them with an arbitrary organisation id. */
export type Ctx = { orgId: string; userId: string };
export const refresh = (eventId: string) => revalidatePath(`/events/${eventId}`, "layout");

export async function loadProspect(tx: Tx, prospectId: string) {
  const [p] = await tx.select().from(s.prospects).where(eq(s.prospects.id, prospectId));
  if (!p) throw new Error("not found");
  const [co] = await tx.select().from(s.companies).where(eq(s.companies.id, p.companyId));
  const [ev] = await tx.select().from(s.events).where(eq(s.events.id, p.eventId));
  return { p, co, ev };
}

/** Creates or replaces the current outbound draft. Any change produces a new revision and voids approval. */
export async function upsertDraft(ctx: Ctx, prospectId: string, kind: "handshake" | "followup" | "negotiation" | "dossier", to: string | null, subject: string, body: string, extra: Partial<typeof s.messages.$inferInsert> = {}) {
  return withOrg(ctx, async (tx) => {
    const [existing] = await tx.select().from(s.messages).where(and(eq(s.messages.prospectId, prospectId), eq(s.messages.direction, "outbound"), ne(s.messages.status, "sent"), ne(s.messages.status, "uncertain"))).orderBy(desc(s.messages.createdAt)).limit(1);
    const hash = contentHash(to, subject, body);
    if (existing) {
      const [m] = await tx.update(s.messages).set({ kind, toEmail: to, subject, body, contentHash: hash, revision: existing.contentHash === hash ? existing.revision : existing.revision + 1, status: "draft", approvedHash: existing.contentHash === hash ? existing.approvedHash : null, approvedAt: existing.contentHash === hash ? existing.approvedAt : null, ...extra }).where(eq(s.messages.id, existing.id)).returning();
      return m;
    }
    const [m] = await tx.insert(s.messages).values({ organizationId: ctx.orgId, prospectId, direction: "outbound", kind, toEmail: to, subject, body, contentHash: hash, status: "draft", createdBy: ctx.userId, ...extra }).returning();
    return m;
  });
}

export async function sendMessageInternal(ctx: Ctx, actorName: string, eventId: string, messageId: string, opts: { byAi?: boolean } = {}): Promise<{ error?: string[] }> {
  const result = await withOrg(ctx, async (tx) => {
    const [m] = await tx.select().from(s.messages).where(eq(s.messages.id, messageId)).for("update");
    if (!m) return { error: ["common.error"] };
    const { p, co, ev } = await loadProspect(tx, m.prospectId);
    const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0);
    const sentToday = await tx.select({ to: s.messages.toEmail, prospectId: s.messages.prospectId }).from(s.messages).where(and(eq(s.messages.direction, "outbound"), eq(s.messages.status, "sent"), gte(s.messages.sentAt, startOfDay)));
    const previouslySent = await tx.select({ n: sql<number>`count(*)::int` }).from(s.messages).where(and(eq(s.messages.prospectId, p.id), eq(s.messages.direction, "outbound"), eq(s.messages.status, "sent")));
    const suppressed = m.toEmail ? (await tx.select().from(s.suppressions).where(eq(s.suppressions.email, m.toEmail.toLowerCase()))).length > 0 : false;
    const [lastIn] = await tx.select().from(s.messages).where(and(eq(s.messages.prospectId, p.id), eq(s.messages.direction, "inbound"))).orderBy(desc(s.messages.createdAt)).limit(1);
    const isNew = previouslySent[0].n === 0;
    const errors = preSendCheck({
      status: m.status, contentHash: contentHash(m.toEmail, m.subject, m.body), approvedHash: m.approvedHash, toEmail: m.toEmail, suppressed,
      sentToday: sentToday.length, newRecipientsToday: new Set(sentToday.filter((x) => x.to).map((x) => x.prospectId)).size, isNewRecipient: isNew,
      newerInboundSinceDraft: !!lastIn && lastIn.createdAt > (m.approvedAt ?? m.createdAt),
    });
    if (errors.length) return { error: errors };
    const idem = `${m.id}:${m.revision}`;
    await tx.update(s.messages).set({ idempotencyKey: idem }).where(eq(s.messages.id, m.id));
    const [prevThread] = await tx.select({ k: s.messages.threadKey }).from(s.messages).where(and(eq(s.messages.prospectId, p.id), sql`${s.messages.threadKey} is not null`)).orderBy(desc(s.messages.createdAt)).limit(1);
    const { mailer, from } = await getMailer(tx, ctx.orgId);
    const [org] = await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId));
    const res = await mailer.send({ from: from ?? "outbox@sponsai.local", fromName: `${org.name} via SponsAi`, to: m.toEmail!, subject: m.subject ?? "", body: m.body, threadKey: prevThread?.k ?? null, unsubscribeUrl: unsubscribeUrl(ctx.orgId, m.toEmail!) });
    if (res.status !== "sent") {
      await tx.update(s.messages).set({ status: res.status }).where(eq(s.messages.id, m.id));
      return { error: [res.status === "uncertain" ? "send.uncertain" : "send.failed"] };
    }
    await tx.update(s.messages).set({ status: "sent", sentAt: new Date(), providerMessageId: res.providerMessageId, threadKey: res.threadKey, fromEmail: from, sentByAi: !!opts.byAi }).where(eq(s.messages.id, m.id));
    let next: Stage = p.stage;
    if (m.kind === "handshake") next = advanceTo(p.stage, "handshake_sent");
    if (m.kind === "dossier") {
      const [dv] = await tx.select().from(s.dossierVersions).where(and(eq(s.dossierVersions.prospectId, p.id), ne(s.dossierVersions.status, "draft"))).orderBy(desc(s.dossierVersions.version)).limit(1);
      if (dv) { await tx.update(s.dossierVersions).set({ status: "sent", sentAt: new Date() }).where(eq(s.dossierVersions.id, dv.id)); next = advanceTo(p.stage, "dossier_sent"); }
    }
    await tx.update(s.prospects).set(next !== p.stage ? { stage: next, stageChangedAt: new Date(), firstContactAt: p.firstContactAt ?? new Date() } : { firstContactAt: p.firstContactAt ?? new Date() }).where(eq(s.prospects.id, p.id));
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId: ev.id, prospectId: p.id, actorId: opts.byAi ? null : ctx.userId, type: "message_sent", summary: `${opts.byAi ? "L'IA" : actorName} a envoyé un message à ${co.name}` });
    return {};
  });
  refresh(eventId);
  return result;
}

export async function recordInbound(ctx: Ctx, prospectId: string, body: string, opts: { subject?: string | null; from?: string | null; providerMessageId?: string | null; threadKey?: string | null } = {}) {
  return withOrg(ctx, async (tx) => {
    const { p, co, ev } = await loadProspect(tx, prospectId);
    const [m] = await tx.insert(s.messages).values({
      organizationId: ctx.orgId, prospectId, direction: "inbound", kind: "reply", body, subject: opts.subject ?? null, fromEmail: opts.from ?? null,
      contentHash: contentHash(body), status: "received", providerMessageId: opts.providerMessageId ?? null, threadKey: opts.threadKey ?? null,
      idempotencyKey: opts.providerMessageId ? `in:${opts.providerMessageId}` : null,
    }).onConflictDoNothing().returning();
    if (!m) return null;
    if (p.stage === "handshake_sent") await tx.update(s.prospects).set({ stage: "reply_to_qualify", stageChangedAt: new Date() }).where(eq(s.prospects.id, p.id));
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId: ev.id, prospectId: p.id, type: "reply", summary: `Nouvelle réponse de ${co.name}` });
    return { message: m, eventId: ev.id };
  });
}

export async function classifyInbound(ctx: Ctx, eventId: string, messageId: string, text: string, locale: "fr" | "en") {
  const { data } = await classifyReply(ctx, eventId, text, locale);
  await withOrg(ctx, (tx) => tx.update(s.messages).set({ classification: data.category, classificationConfidence: data.confidence, escalationReason: data.redirectTo }).where(eq(s.messages.id, messageId)));
  return data;
}


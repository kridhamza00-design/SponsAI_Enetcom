import "server-only";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { withOrg, schema as s, db } from "@/db";
import { gmailApi, gmailMailer, GmailApiError, GmailAuthError } from "@/email/gmail";
import { parseIncoming, isCandidateReply, type Incoming } from "@/email/mime";
import { recordInbound, classifyInbound, type Ctx } from "@/server/outreach";
import { runReplyDraft } from "@/server/autopilot";
import { isSponsorStage } from "@/domain/pipeline";
import { dayIn, hourIn, previousDay, digestEmail, digestIsEmpty } from "@/domain/digest";
import type { DigestContent } from "@/db/schema";

/* Background work: Gmail reply sync and the autopilot daily digest. Server-only, explicit org context. */

type Actor = { ctx: Ctx; name: string; locale: "fr" | "en" };

/** Acts as the organisation's owner (or first member): jobs need a real user id for audit columns. */
async function orgActor(orgId: string): Promise<Actor | null> {
  return withOrg({ orgId, userId: "" }, async (tx) => {
    const [m] = await tx.select({ userId: s.memberships.userId, name: s.users.name, locale: s.users.locale })
      .from(s.memberships).innerJoin(s.users, eq(s.users.id, s.memberships.userId))
      .where(eq(s.memberships.organizationId, orgId))
      .orderBy(sql`case ${s.memberships.role} when 'owner' then 0 when 'admin' then 1 else 2 end`, asc(s.memberships.createdAt)).limit(1);
    return m ? { ctx: { orgId, userId: m.userId }, name: m.name, locale: m.locale === "en" ? "en" : "fr" } : null;
  });
}

/** Finds the sponsor a reply belongs to: same Gmail thread first, then the sender's address on a contacted prospect. */
async function matchProspect(ctx: Ctx, mail: Incoming) {
  return withOrg(ctx, async (tx) => {
    const [byThread] = await tx.select({ id: s.messages.prospectId }).from(s.messages).where(eq(s.messages.threadKey, mail.threadId)).limit(1);
    if (byThread) return byThread.id;
    if (!mail.from) return null;
    const [byEmail] = await tx.select({ id: s.prospects.id }).from(s.prospects)
      .where(and(sql`lower(${s.prospects.contactEmail}) = ${mail.from}`, isNotNull(s.prospects.firstContactAt), sql`${s.prospects.stage} <> 'lost'`))
      .orderBy(desc(s.prospects.stageChangedAt)).limit(1);
    return byEmail?.id ?? null;
  });
}

export type SyncResult = { imported: number; autoSent: number; escalated: number; error?: string };

/** Reads new Gmail messages since the last sync and files sponsor replies into their conversation. */
export async function syncGmail(orgId: string): Promise<SyncResult> {
  const actor = await orgActor(orgId);
  if (!actor) return { imported: 0, autoSent: 0, escalated: 0, error: "no_member" };
  const { ctx } = actor;
  const [integ] = await withOrg(ctx, (tx) => tx.select().from(s.integrations).where(and(eq(s.integrations.provider, "gmail"), eq(s.integrations.status, "active"))));
  if (!integ?.secretEnc || !integ.account) return { imported: 0, autoSent: 0, escalated: 0, error: "not_connected" };
  const res: SyncResult = { imported: 0, autoSent: 0, escalated: 0 };
  const meta = integ.meta as { historyId?: string };
  try {
    const api = gmailApi(integ.secretEnc);
    let ids: string[];
    let historyId: string;
    if (meta.historyId) {
      try { ({ ids, historyId } = await api.history(meta.historyId)); }
      catch (e) {
        if (!(e instanceof GmailApiError && e.status === 404)) throw e;
        // History expired (mailbox not synced for about a week): fall back to a date window.
        ids = await api.recent("in:inbox newer_than:7d"); historyId = (await api.profile()).historyId;
      }
    } else {
      historyId = (await api.profile()).historyId;
      ids = await api.recent("in:inbox newer_than:7d");
    }
    const touched = new Map<string, { eventId: string; messageId: string; prospectId: string; category: string }>();
    for (const id of ids.reverse()) {
      const raw = await api.message(id);
      if (!isCandidateReply(raw, integ.account)) continue;
      const mail = parseIncoming(raw);
      if (!mail.body) continue;
      const prospectId = await matchProspect(ctx, mail);
      if (!prospectId) continue;
      const r = await recordInbound(ctx, prospectId, mail.body, { subject: mail.subject, from: mail.from, providerMessageId: mail.id, threadKey: mail.threadId });
      if (!r) continue; // already imported
      res.imported++;
      const data = await classifyInbound(ctx, r.eventId, r.message.id, mail.body, actor.locale).catch(() => null);
      touched.set(prospectId, { eventId: r.eventId, messageId: r.message.id, prospectId, category: data?.category ?? "question" });
    }
    // Autopilot only answers sponsors already in a conversation (interest confirmed by a member), one reply per sync.
    for (const t of touched.values()) {
      if (t.category === "auto_reply") continue;
      const [p] = await withOrg(ctx, (tx) => tx.select({ stage: s.prospects.stage, mode: s.prospects.modeOverride, eventMode: s.events.negotiationMode })
        .from(s.prospects).innerJoin(s.events, eq(s.events.id, s.prospects.eventId)).where(eq(s.prospects.id, t.prospectId)));
      if (!p || (p.mode ?? p.eventMode) !== "autopilot" || !isSponsorStage(p.stage)) continue;
      try {
        const r = await runReplyDraft(ctx, actor.name, t.eventId, t.prospectId, actor.locale);
        if (r.sent) res.autoSent++; else if (r.escalated) res.escalated++;
      } catch { res.escalated++; }
    }
    await withOrg(ctx, (tx) => tx.update(s.integrations).set({ lastSyncAt: new Date(), meta: { ...integ.meta, historyId, error: null, lastImported: res.imported } }).where(eq(s.integrations.id, integ.id)));
  } catch (e) {
    const lost = e instanceof GmailAuthError;
    await withOrg(ctx, (tx) => tx.update(s.integrations).set({ status: lost ? "error" : integ.status, lastSyncAt: new Date(), meta: { ...integ.meta, error: lost ? "auth" : "sync" } }).where(eq(s.integrations.id, integ.id)));
    res.error = lost ? "auth" : "sync";
  }
  return res;
}

/* ───────── Autopilot daily digest ───────── */

export async function buildDigest(ctx: Ctx, day: string, tz: string): Promise<DigestContent> {
  return withOrg(ctx, async (tx) => {
    const inDay = (col: typeof s.messages.sentAt | typeof s.activities.createdAt) => sql`(${col} at time zone ${tz})::date = ${day}::date`;
    const sent = await tx.select({ prospectId: s.prospects.id, eventId: s.prospects.eventId, company: s.companies.name, subject: s.messages.subject, at: s.messages.sentAt })
      .from(s.messages).innerJoin(s.prospects, eq(s.prospects.id, s.messages.prospectId)).innerJoin(s.companies, eq(s.companies.id, s.prospects.companyId))
      .where(and(eq(s.messages.sentByAi, true), eq(s.messages.status, "sent"), inDay(s.messages.sentAt))).orderBy(asc(s.messages.sentAt));
    const escalated = await tx.select({ prospectId: s.activities.prospectId, eventId: s.activities.eventId, summary: s.activities.summary, at: s.activities.createdAt, company: s.companies.name })
      .from(s.activities).innerJoin(s.prospects, eq(s.prospects.id, s.activities.prospectId)).innerJoin(s.companies, eq(s.companies.id, s.prospects.companyId))
      .where(and(eq(s.activities.type, "autopilot_escalated"), inDay(s.activities.createdAt))).orderBy(asc(s.activities.createdAt));
    const waiting = await tx.select({ prospectId: s.prospects.id, eventId: s.prospects.eventId, company: s.companies.name, since: s.messages.createdAt })
      .from(s.messages).innerJoin(s.prospects, eq(s.prospects.id, s.messages.prospectId)).innerJoin(s.companies, eq(s.companies.id, s.prospects.companyId))
      .where(and(eq(s.messages.direction, "outbound"), eq(s.messages.status, "draft"), isNotNull(s.messages.escalationReason), sql`${s.prospects.stage} <> 'lost'`));
    return {
      sent: sent.map((m) => ({ prospectId: m.prospectId, eventId: m.eventId, company: m.company, subject: m.subject, amount: null, at: (m.at ?? new Date()).toISOString() })),
      escalated: escalated.map((a) => ({ prospectId: a.prospectId!, eventId: a.eventId!, company: a.company, reason: a.summary.split(" : ").slice(1).join(" : ") || a.summary, at: a.at.toISOString() })),
      waiting: waiting.map((w) => ({ prospectId: w.prospectId, eventId: w.eventId, company: w.company, since: w.since.toISOString() })),
    };
  });
}

/**
 * Builds yesterday's digest once, after 07:00 in the organisation's time zone, and emails it to every member
 * from the connected mailbox when the organisation keeps the digest on and something happened.
 */
export async function runDigest(orgId: string, opts: { force?: boolean; now?: Date } = {}) {
  const actor = await orgActor(orgId);
  if (!actor) return null;
  const { ctx } = actor;
  const now = opts.now ?? new Date();
  const [org] = await withOrg(ctx, (tx) => tx.select().from(s.organizations).where(eq(s.organizations.id, orgId)));
  if (!opts.force && hourIn(org.timezone, now) < 7) return null;
  const day = previousDay(dayIn(org.timezone, now));
  const [existing] = await withOrg(ctx, (tx) => tx.select().from(s.autopilotDigests).where(eq(s.autopilotDigests.day, day)));
  if (existing && !opts.force) return existing;
  const content = await buildDigest(ctx, day, org.timezone);
  const [row] = await withOrg(ctx, (tx) => tx.insert(s.autopilotDigests).values({ organizationId: orgId, day, content })
    .onConflictDoUpdate({ target: [s.autopilotDigests.organizationId, s.autopilotDigests.day], set: { content } }).returning());
  if (!org.autopilotDigest || digestIsEmpty(content) || (row.emailedAt && !opts.force)) return row;

  const { integ, members } = await withOrg(ctx, async (tx) => ({
    integ: (await tx.select().from(s.integrations).where(and(eq(s.integrations.provider, "gmail"), eq(s.integrations.status, "active"))))[0],
    members: await tx.select({ email: s.users.email }).from(s.memberships).innerJoin(s.users, eq(s.users.id, s.memberships.userId)).where(eq(s.memberships.organizationId, orgId)),
  }));
  if (!integ?.secretEnc || !integ.account) return row;
  const mailer = gmailMailer(integ.secretEnc, integ.account);
  const { subject, body } = digestEmail(content, org.name, day, actor.locale, process.env.APP_URL ?? "http://localhost:3000");
  const to: string[] = [];
  for (const m of members) {
    const r = await mailer.send({ from: integ.account, fromName: "SponsAi", to: m.email, subject, body, unsubscribeUrl: `${process.env.APP_URL ?? "http://localhost:3000"}/settings` });
    if (r.status === "sent") to.push(m.email);
  }
  const [done] = await withOrg(ctx, (tx) => tx.update(s.autopilotDigests).set({ emailedTo: to, emailedAt: to.length ? new Date() : null }).where(eq(s.autopilotDigests.id, row.id)).returning());
  return done;
}

/* ───────── Scheduler entry point ───────── */

const g = globalThis as unknown as { sponsaiTickRunning?: boolean };

/** One pass over every organisation: Gmail sync, then the daily digest. Safe to call often; overlapping calls are skipped. */
export async function runTick() {
  if (g.sponsaiTickRunning) return { skipped: true };
  g.sponsaiTickRunning = true;
  try {
    const gmailOrgs = await db.execute<{ organization_id: string }>(sql`select organization_id from integration_orgs('gmail')`);
    const synced: Record<string, SyncResult> = {};
    for (const o of gmailOrgs) synced[o.organization_id] = await syncGmail(o.organization_id).catch((e) => ({ imported: 0, autoSent: 0, escalated: 0, error: String(e) }));
    const autoOrgs = await db.execute<{ organization_id: string }>(sql`select organization_id from autopilot_orgs()`);
    for (const o of autoOrgs) await runDigest(o.organization_id).catch(() => null);
    return { synced, digests: autoOrgs.length };
  } finally {
    g.sponsaiTickRunning = false;
  }
}

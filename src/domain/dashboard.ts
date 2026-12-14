/**
 * Dashboard metrics. Pure functions over rows loaded for one organization, so every figure
 * can be tested and traced back to the records it comes from.
 *
 * Definitions (shown to the user in the formula note):
 * - Proposed: amount on deals still open (proposed, negotiating, agreed). A proposal is never revenue.
 * - Contracted: contracted amount on signed deals.
 * - Received: payments recorded against non-cancelled deals. A promise never counts as received.
 * - In-kind: valued in-kind contributions, kept apart from cash.
 */
import { isSponsorStage, type Stage } from "./pipeline";

export type DashEvent = { id: string; name: string; status: string; startsOn: string | null; targetAmount: number; briefConfirmed: boolean };
export type DashProspect = { id: string; eventId: string; company: string; stage: Stage; firstContactAt: Date | null; stageChangedAt: Date };
export type DashDeal = {
  id: string; prospectId: string; status: "proposed" | "negotiating" | "agreed" | "signed" | "cancelled";
  proposed: number; contracted: number; inKind: number; createdAt: Date; signedAt: Date | null; dueOn: string | null;
};
export type DashPayment = { dealId: string; amount: number; receivedOn: string };
export type DashMessage = {
  id: string; prospectId: string; direction: "outbound" | "inbound"; status: string; classification: string | null;
  classificationConfirmed: boolean; sentAt: Date | null; createdAt: Date;
};
export type DashDossier = { prospectId: string; status: string; sentAt: Date | null };

export type DashInput = {
  now: Date;
  events: DashEvent[];
  prospects: DashProspect[];
  deals: DashDeal[];
  payments: DashPayment[];
  messages: DashMessage[];
  dossiers: DashDossier[];
};

const DAY = 86_400_000;
const OPEN = new Set(["proposed", "negotiating", "agreed"]);
/** Rounds to millimes so sums of TND amounts stay exact. */
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const sum = (xs: number[]) => r3(xs.reduce((a, b) => a + Math.round(b * 1000) / 1000, 0));
const dateOf = (d: string) => new Date(d.length === 10 ? d + "T12:00:00Z" : d);

export function computeDashboard(input: DashInput) {
  const { now, events, prospects, deals, payments, messages, dossiers } = input;
  const prospectById = new Map(prospects.map((p) => [p.id, p]));
  const eventById = new Map(events.map((e) => [e.id, e]));
  const live = deals.filter((d) => d.status !== "cancelled" && prospectById.has(d.prospectId));
  const dealById = new Map(live.map((d) => [d.id, d]));
  const pays = payments.filter((p) => dealById.has(p.dealId));
  const signed = live.filter((d) => d.status === "signed");
  const open = live.filter((d) => OPEN.has(d.status));
  const receivedBy = new Map<string, number>();
  for (const p of pays) receivedBy.set(p.dealId, r3((receivedBy.get(p.dealId) ?? 0) + p.amount));

  /* ── Money ── */
  const contracted = sum(signed.map((d) => d.contracted));
  const received = sum(pays.map((p) => p.amount));
  const proposed = sum(open.map((d) => d.proposed));
  const inKindSigned = sum(signed.map((d) => d.inKind));
  const inKindOpen = sum(open.map((d) => d.inKind));
  const outstanding = r3(Math.max(0, contracted - received));
  const since30 = now.getTime() - 30 * DAY;
  const contracted30 = sum(signed.filter((d) => d.signedAt && d.signedAt.getTime() >= since30).map((d) => d.contracted));
  const received30 = sum(pays.filter((p) => dateOf(p.receivedOn).getTime() >= since30).map((p) => p.amount));

  /* ── Funnel, by evidence rather than by current column ── */
  const inbound = new Set(messages.filter((m) => m.direction === "inbound").map((m) => m.prospectId));
  const interestMsg = new Set(messages.filter((m) => m.direction === "inbound" && m.classificationConfirmed && (m.classification === "interest" || m.classification === "dossier_request")).map((m) => m.prospectId));
  const sentOut = new Set(messages.filter((m) => m.direction === "outbound" && m.status === "sent").map((m) => m.prospectId));
  const dossierSent = new Set(dossiers.filter((d) => d.status === "sent" || d.sentAt).map((d) => d.prospectId));
  const dealFor = new Map<string, DashDeal>();
  for (const d of live) { const cur = dealFor.get(d.prospectId); if (!cur || d.createdAt > cur.createdAt) dealFor.set(d.prospectId, d); }
  const reached = (p: DashProspect) => {
    const deal = dealFor.get(p.id);
    const isSigned = p.stage === "signed" || deal?.status === "signed";
    const negotiating = isSigned || !!deal || p.stage === "negotiation" || p.stage === "agreed";
    const dossier = negotiating || dossierSent.has(p.id) || p.stage === "dossier_sent";
    const interested = dossier || interestMsg.has(p.id) || isSponsorStage(p.stage);
    const replied = interested || inbound.has(p.id) || p.stage === "reply_to_qualify";
    const contacted = replied || sentOut.has(p.id) || !!p.firstContactAt || p.stage === "handshake_sent";
    return [contacted, replied, interested, dossier, negotiating, isSigned];
  };
  const FUNNEL_KEYS = ["contacted", "replied", "interested", "dossier", "negotiating", "signed"] as const;
  const counts = [0, 0, 0, 0, 0, 0];
  for (const p of prospects) reached(p).forEach((ok, i) => { if (ok) counts[i]++; });
  const funnel = FUNNEL_KEYS.map((key, i) => ({
    key, count: counts[i],
    fromPrevious: i === 0 ? null : counts[i - 1] ? counts[i] / counts[i - 1] : null,
  }));
  const contactedCount = counts[0];
  const replyRate = contactedCount ? counts[1] / contactedCount : null;
  const winRate = contactedCount ? counts[5] / contactedCount : null;
  const activeSponsors = prospects.filter((p) => isSponsorStage(p.stage) && p.stage !== "signed").length;
  const signDays = signed.flatMap((d) => {
    const p = prospectById.get(d.prospectId);
    return d.signedAt && p?.firstContactAt ? [Math.max(0, Math.round((d.signedAt.getTime() - p.firstContactAt.getTime()) / DAY))] : [];
  }).sort((a, b) => a - b);
  const medianDaysToSign = signDays.length ? signDays[Math.floor((signDays.length - 1) / 2)] : null;
  const avgDeal = signed.length ? r3(contracted / signed.length) : null;

  /* ── Goal and milestones (on contracted cash) ── */
  const target = sum(events.map((e) => e.targetAmount));
  const crossing = [...signed].filter((d) => d.signedAt).sort((a, b) => a.signedAt!.getTime() - b.signedAt!.getTime());
  const milestones = [0.25, 0.5, 0.75, 1].map((share) => {
    const amount = r3(target * share);
    let acc = 0, at: Date | null = null;
    if (target > 0) for (const d of crossing) { acc += d.contracted; if (acc >= amount - 0.0005) { at = d.signedAt; break; } }
    return { share, amount, reachedAt: at };
  });
  const upcoming = events.filter((e) => e.startsOn && dateOf(e.startsOn).getTime() >= now.getTime() - DAY)
    .sort((a, b) => dateOf(a.startsOn!).getTime() - dateOf(b.startsOn!).getTime())[0] ?? null;
  const daysLeft = upcoming ? Math.max(0, Math.ceil((dateOf(upcoming.startsOn!).getTime() - now.getTime()) / DAY)) : null;
  const remaining = r3(Math.max(0, target - contracted));
  const perWeekNeeded = daysLeft && remaining > 0 ? r3(remaining / Math.max(1, daysLeft / 7)) : null;

  /* ── Funding over time: weekly cumulative ── */
  const firsts = [
    ...live.map((d) => d.createdAt.getTime()),
    ...signed.flatMap((d) => (d.signedAt ? [d.signedAt.getTime()] : [])),
    ...pays.map((p) => dateOf(p.receivedOn).getTime()),
  ];
  const weekStart = (t: number) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); const dow = (d.getUTCDay() + 6) % 7; return d.getTime() - dow * DAY; };
  const lastWeek = weekStart(now.getTime());
  const firstWeek = Math.min(lastWeek - 11 * 7 * DAY, firsts.length ? weekStart(Math.min(...firsts)) : lastWeek);
  const timeline: { week: string; proposed: number; contracted: number; received: number }[] = [];
  for (let w = firstWeek; w <= lastWeek; w += 7 * DAY) {
    const end = w + 7 * DAY;
    timeline.push({
      week: new Date(w).toISOString().slice(0, 10),
      // Everything ever put on the table (signed deals keep their proposal), so the line never drops on signature.
      proposed: sum(live.filter((d) => Math.min(d.createdAt.getTime(), d.signedAt?.getTime() ?? Infinity) < end).map((d) => Math.max(d.proposed, d.contracted))),
      contracted: sum(signed.filter((d) => d.signedAt && d.signedAt.getTime() < end).map((d) => d.contracted)),
      received: sum(pays.filter((p) => dateOf(p.receivedOn).getTime() < end).map((p) => p.amount)),
    });
  }

  /* ── Outreach per week (last 12 weeks) ── */
  const outreach: { week: string; sent: number; replies: number }[] = [];
  for (let w = lastWeek - 11 * 7 * DAY; w <= lastWeek; w += 7 * DAY) {
    const end = w + 7 * DAY;
    const inWeek = (d: Date | null) => !!d && d.getTime() >= w && d.getTime() < end;
    outreach.push({
      week: new Date(w).toISOString().slice(0, 10),
      sent: messages.filter((m) => m.direction === "outbound" && m.status === "sent" && inWeek(m.sentAt)).length,
      replies: messages.filter((m) => m.direction === "inbound" && inWeek(m.createdAt)).length,
    });
  }

  /* ── Money by sponsor and by event ── */
  type Row = { id: string; label: string; received: number; contracted: number; proposed: number; inKind: number; target?: number };
  const bySponsorMap = new Map<string, Row & { eventId: string; prospectId: string; status: DashDeal["status"]; event: string }>();
  for (const d of live) {
    const p = prospectById.get(d.prospectId)!;
    const rec = receivedBy.get(d.id) ?? 0;
    const row = bySponsorMap.get(p.id) ?? {
      id: p.id, prospectId: p.id, eventId: p.eventId, event: eventById.get(p.eventId)?.name ?? "", label: p.company,
      received: 0, contracted: 0, proposed: 0, inKind: 0, status: d.status,
    };
    row.received = r3(row.received + rec);
    if (d.status === "signed") row.contracted = r3(row.contracted + d.contracted);
    else row.proposed = r3(row.proposed + d.proposed);
    row.inKind = r3(row.inKind + d.inKind);
    if (d.status === "signed" || row.status !== "signed") row.status = d.status;
    bySponsorMap.set(p.id, row);
  }
  const value = (r: Row) => r.contracted + r.proposed + r.inKind;
  const sponsors = [...bySponsorMap.values()].sort((a, b) => value(b) - value(a) || a.label.localeCompare(b.label));
  const byEvent: Row[] = events.map((e) => {
    const rows = sponsors.filter((s) => s.eventId === e.id);
    return {
      id: e.id, label: e.name, target: e.targetAmount,
      received: sum(rows.map((r) => r.received)), contracted: sum(rows.map((r) => r.contracted)),
      proposed: sum(rows.map((r) => r.proposed)), inKind: sum(rows.map((r) => r.inKind)),
    };
  });

  /* ── What to do now ── */
  type Todo = { kind: "reply" | "draft" | "dossier" | "sign" | "overdue" | "due" | "followup" | "brief"; prospectId?: string; sponsor?: boolean; eventId: string; label: string; date: Date | null; rank: number };
  const todos: Todo[] = [];
  const pTodo = (p: DashProspect, kind: Todo["kind"], date: Date | null, rank: number) => todos.push({ kind, prospectId: p.id, sponsor: isSponsorStage(p.stage), eventId: p.eventId, label: p.company, date, rank });
  const pendingReplies = new Map<string, DashMessage>();
  for (const m of messages) if (m.direction === "inbound" && !m.classificationConfirmed) pendingReplies.set(m.prospectId, m);
  for (const p of prospects) {
    if (p.stage === "lost" || p.stage === "signed") continue;
    const reply = pendingReplies.get(p.id);
    if (reply || p.stage === "reply_to_qualify") pTodo(p, "reply", reply?.createdAt ?? p.stageChangedAt, 1);
    else if (p.stage === "handshake_sent" && !inbound.has(p.id) && p.firstContactAt && now.getTime() - p.firstContactAt.getTime() > 7 * DAY) pTodo(p, "followup", p.firstContactAt, 6);
  }
  const drafted = new Set<string>();
  for (const m of messages) if (m.direction === "outbound" && (m.status === "draft" || m.status === "approved") && !drafted.has(m.prospectId)) {
    const p = prospectById.get(m.prospectId); if (!p || p.stage === "lost") continue;
    drafted.add(m.prospectId); pTodo(p, "draft", m.createdAt, 2);
  }
  for (const d of dossiers) if (d.status === "draft") { const p = prospectById.get(d.prospectId); if (p && p.stage !== "lost") pTodo(p, "dossier", null, 3); }
  for (const d of open) if (d.status === "agreed") pTodo(prospectById.get(d.prospectId)!, "sign", null, 4);
  for (const d of signed) {
    if (!d.dueOn || (receivedBy.get(d.id) ?? 0) >= d.contracted) continue;
    const due = dateOf(d.dueOn);
    const days = (due.getTime() - now.getTime()) / DAY;
    if (days < 0) pTodo(prospectById.get(d.prospectId)!, "overdue", due, 0);
    else if (days <= 30) pTodo(prospectById.get(d.prospectId)!, "due", due, 5);
  }
  for (const e of events) if (!e.briefConfirmed && (e.status === "active" || e.status === "negotiation")) todos.push({ kind: "brief", eventId: e.id, label: e.name, date: null, rank: 7 });
  todos.sort((a, b) => a.rank - b.rank || (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));

  return {
    money: { contracted, received, proposed, inKindSigned, inKindOpen, outstanding, contracted30, received30 },
    counts: { contacted: contactedCount, replyRate, winRate, signed: signed.length, openDeals: open.length, activeSponsors, medianDaysToSign, avgDeal },
    goal: { target, contracted, received, proposed, remaining, milestones, upcoming: upcoming ? { id: upcoming.id, name: upcoming.name, startsOn: upcoming.startsOn! } : null, daysLeft, perWeekNeeded },
    funnel, timeline, outreach,
    sponsors, byEvent,
    mix: { signed: { cash: contracted, inKind: inKindSigned }, open: { cash: proposed, inKind: inKindOpen } },
    todos,
  };
}

export type Dashboard = ReturnType<typeof computeDashboard>;
export type DashTodo = Dashboard["todos"][number];

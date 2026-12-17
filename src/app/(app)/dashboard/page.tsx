import Link from "next/link";
import { eq } from "drizzle-orm";
import {
  TriangleAlert, Wallet, MessageCircleReply, PenLine, FileText, FileCheck, Send, ClipboardCheck, Check, CalendarDays, ChevronRight, Plus,
} from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { loadDashboard } from "@/lib/dashboard";
import { todoHref } from "@/lib/todo-href";
import type { Dashboard, DashTodo } from "@/domain/dashboard";
import { Chip, Empty, type Tone } from "@/components/ui/bits";
import { PASTELS, Shape, type Pastel, type ShapeKind } from "@/components/ui/shapes";
import { FundingChart, FunnelChart, MixBars, MoneyChart, OutreachChart } from "@/components/dashboard/charts";
import { cx, formatDate, formatMoney } from "@/lib/util";
import type { Dict } from "@/i18n";

export const metadata = { title: "Tableau de bord" };

const MONEY = { received: "#8a3414", contracted: "#d4552a", proposed: "#eb9a74" };
const TODO_TONE: Record<DashTodo["kind"], Pastel> = { overdue: "rose", due: "lemon", reply: "sky", draft: "lilac", dossier: "olive", sign: "olive", followup: "sky", brief: "lemon" };
const TODO_ICON = { overdue: TriangleAlert, due: Wallet, reply: MessageCircleReply, draft: PenLine, dossier: FileText, sign: FileCheck, followup: Send, brief: ClipboardCheck } as const;
const SPONSOR_TONES: Pastel[] = ["lemon", "rose", "sky", "olive", "lilac"];
const STATUS_TONE: Record<string, Tone> = { proposed: "muted", negotiating: "butter", agreed: "sky", signed: "sage", cancelled: "muted" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const { t, session, ctx, locale } = await appContext();
  const { scope: rawScope } = await searchParams;
  const scope = rawScope && (rawScope === "all" || /^[0-9a-f-]{36}$/i.test(rawScope)) ? rawScope : "current";
  const [{ data, events, scopeCount, currency }, org] = await Promise.all([
    loadDashboard(ctx, scope),
    withOrg(ctx, async (tx) => (await tx.select({ dnaStatus: s.organizations.dnaStatus }).from(s.organizations).where(eq(s.organizations.id, ctx.orgId)))[0]),
  ]);
  const money = (v: number) => formatMoney(v, currency, locale);
  const pct = (v: number | null) => (v === null ? "–" : new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { style: "percent", maximumFractionDigits: 0 }).format(v));
  const first = session.name.split(" ")[0];

  const scopes: [string, string][] = [
    ["current", t.dash.scope.current],
    ...events.filter((e) => e.status !== "closed").map((e) => [e.id, e.name] as [string, string]),
    ["all", t.dash.scope.all],
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl sm:text-5xl">{t.dash.hello}, {first}</h1>
          {events.length ? (
            <p className="mt-2 max-w-[60ch] text-ink-soft">
              {data.todos.length === 0 ? t.dash.waiting.zero : data.todos.length === 1 ? t.dash.waiting.one : t.dash.waiting.many.replace("{n}", String(data.todos.length))}
            </p>
          ) : null}
        </div>
        {events.length ? (
          <nav aria-label={t.dash.scopeLabel} className="flex flex-wrap gap-2">
            {scopes.map(([k, label]) => (
              <Link key={k} href={k === "current" ? "/dashboard" : `/dashboard?scope=${k}`} aria-current={scope === k ? "page" : undefined}
                className="pill">{label}</Link>
            ))}
          </nav>
        ) : null}
      </header>

      {org?.dnaStatus !== "confirmed" ? (
        <Link href="/onboarding" className="card flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-white">
          <div><p className="font-semibold">{t.dash.completeProfile}</p><p className="text-sm text-muted">{t.dash.completeProfileSub}</p></div>
          <ChevronRight className="size-5 text-muted" />
        </Link>
      ) : null}

      {!events.length ? (
        <Empty icon={<CalendarDays className="size-8" />} title={t.dash.empty}>
          <Link href="/events/new" className="btn btn-primary btn-sm"><Plus className="size-4" />{t.dash.createFirst}</Link>
        </Empty>
      ) : (
        <>
          <Kpis data={data} t={t} money={money} pct={pct} />
          <SmallStats data={data} t={t} money={money} pct={pct} />

          <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
            <div className="min-w-0 space-y-6">
              <Goal data={data} t={t} money={money} pct={pct} locale={locale} />
              <Card title={t.dash.timeline.title} sub={t.dash.timeline.sub}><FundingChart data={data.timeline} target={data.goal.target} currency={currency} /></Card>
            </div>
            <div className="min-w-0 space-y-6">
              <Todos todos={data.todos} t={t} locale={locale} />
              <Card title={t.dash.mix.title} sub={t.dash.mix.sub}><MixBars mix={data.mix} currency={currency} /></Card>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title={t.dash.funnel.title} sub={t.dash.funnel.sub}><FunnelChart steps={data.funnel} /></Card>
            <Card title={t.dash.money.title}>
              <MoneyChart currency={currency}
                bySponsor={byCompany(data.sponsors)}
                byEvent={data.byEvent.filter((r) => scopeCount > 1 || r.received + r.contracted + r.proposed + r.inKind > 0 || r.target)} />
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <MainSponsors data={data} t={t} money={money} pct={pct} />
            <Card title={t.dash.outreach.title} sub={t.dash.outreach.sub}><OutreachChart data={data.outreach} /></Card>
          </div>

          <p className="text-xs text-muted">{t.dash.formula}</p>
        </>
      )}
    </div>
  );
}

/** One bar per company: a sponsor of several events adds up. */
function byCompany(rows: Dashboard["sponsors"]) {
  const map = new Map<string, { id: string; label: string; received: number; contracted: number; proposed: number; inKind: number }>();
  for (const r of rows) {
    const cur = map.get(r.label) ?? { id: r.label, label: r.label, received: 0, contracted: 0, proposed: 0, inKind: 0 };
    cur.received += r.received; cur.contracted += r.contracted; cur.proposed += r.proposed; cur.inKind += r.inKind;
    map.set(r.label, cur);
  }
  return [...map.values()].sort((a, b) => b.contracted + b.proposed + b.inKind - (a.contracted + a.proposed + a.inKind));
}

type Helpers = { data: Dashboard; t: Dict; money: (v: number) => string; pct: (v: number | null) => string };

function Card({ title, sub, children, className }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx("card min-w-0 p-5 sm:p-6", className)}>
      <h2 className="h-display text-2xl">{title}</h2>
      {sub ? <p className="mt-0.5 text-sm text-muted">{sub}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Kpis({ data, t, money, pct }: Helpers) {
  const { money: m, counts: c, goal } = data;
  const cards: { label: string; value: string; sub: string; delta?: number; color: Pastel; shape: ShapeKind; pos: string }[] = [
    { label: t.dash.kpi.contracted, value: money(m.contracted), sub: goal.target ? `${pct(m.contracted / goal.target)} ${t.dash.ofGoal}` : t.dash.noGoal, delta: m.contracted30, color: "lemon", shape: "plus", pos: "-right-14 -top-14 size-40 rotate-12" },
    { label: t.dash.kpi.received, value: money(m.received), sub: m.contracted ? `${pct(m.received / m.contracted)} ${t.dash.ofContracted}` : "–", delta: m.received30, color: "rose", shape: "drop", pos: "-right-16 -top-16 size-40" },
    { label: t.dash.kpi.proposed, value: money(m.proposed), sub: `${c.openDeals} ${c.openDeals > 1 ? t.dash.openDeals : t.dash.openDeal}`, color: "sky", shape: "burst", pos: "-right-16 -bottom-20 size-44" },
    { label: t.dash.kpi.signed, value: String(c.signed), sub: c.winRate === null ? "–" : `${pct(c.winRate)} ${t.dash.winRate}`, color: "olive", shape: "tri", pos: "-right-10 -bottom-14 size-36 -rotate-6" },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((k) => (
        <div key={k.label} className={cx("relative isolate overflow-hidden rounded-[var(--radius-card)] p-5", PASTELS[k.color].bg)}>
          <Shape kind={k.shape} className={cx(k.pos, PASTELS[k.color].shape)} />
          <p className="text-sm font-medium text-ink/80">{k.label}</p>
          <p className="mt-3 text-[2rem] font-semibold leading-none tracking-tight tabular-nums">{k.value}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink/75">
            <span>{k.sub}</span>
            {k.delta ? <span className="rounded-full bg-paper/80 px-2 py-0.5 font-semibold text-ink">+{money(k.delta)} {t.dash.last30}</span> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function SmallStats({ data, t, money, pct }: Helpers) {
  const { counts: c, money: m } = data;
  const items = [
    [t.dash.small.contacted, String(c.contacted)],
    [t.dash.small.replyRate, pct(c.replyRate)],
    [t.dash.small.active, String(c.activeSponsors)],
    [t.dash.small.avgDeal, c.avgDeal === null ? "–" : money(c.avgDeal)],
    [t.dash.small.inKind, money(m.inKindSigned)],
    [t.dash.small.daysToSign, c.medianDaysToSign === null ? "–" : `${c.medianDaysToSign} ${t.dash.daysUnit}`],
  ];
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {items.map(([label, value]) => (
        <div key={label} className="panel px-4 py-3">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-0.5 text-lg font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Goal({ data, t, money, pct, locale }: Helpers & { locale: string }) {
  const g = data.goal;
  if (!g.target) {
    return <Card title={t.dash.goal.title}><p className="text-sm text-muted">{t.dash.goal.noTarget}</p></Card>;
  }
  const scale = Math.max(g.target, g.contracted + g.proposed);
  const w = (v: number) => `${(Math.max(0, v) / scale) * 100}%`;
  const received = Math.min(g.received, g.contracted);
  const segs = [
    { key: "received", v: received, c: MONEY.received, label: t.dash.legend.received },
    { key: "unpaid", v: g.contracted - received, c: MONEY.contracted, label: t.dash.legend.unpaid },
    { key: "proposed", v: g.proposed, c: MONEY.proposed, label: t.dash.legend.open },
  ].filter((x) => x.v > 0);
  const done = g.contracted >= g.target;
  return (
    <Card title={t.dash.goal.title}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="text-sm text-ink-soft">
          <span className="text-2xl font-semibold text-ink">{money(g.contracted)}</span> {t.dash.goal.of} {money(g.target)}
          <span className="ml-2 text-muted">({pct(g.contracted / g.target)})</span>
        </p>
        <p className="text-sm text-muted">
          {done ? <span className="inline-flex items-center gap-1 font-medium text-sage"><Check className="size-4" />{t.dash.goal.reached}</span>
            : <>{money(g.remaining)} {t.dash.goal.toGo}</>}
          {g.upcoming && g.daysLeft !== null ? <> · {g.daysLeft} {t.dash.goal.before} {g.upcoming.name}</> : null}
        </p>
      </div>

      <div className="relative mt-5 pb-7">
        <div className="relative flex h-3 gap-0.5 overflow-hidden rounded-full bg-sand-deep" role="img"
          aria-label={`${t.dash.goal.title}: ${segs.map((x) => `${x.label} ${money(x.v)}`).join(", ")}, ${t.dash.legend.target} ${money(g.target)}`}>
          {segs.map((x) => <div key={x.key} className="h-full first:rounded-l-full" style={{ width: w(x.v), background: x.c }} title={`${x.label} ${money(x.v)}`} />)}
        </div>
        {g.milestones.map((ms) => (
          <div key={ms.share} className="absolute top-0 -translate-x-1/2" style={{ left: w(ms.amount) }}>
            <div className={cx("mx-auto h-3 w-0.5", ms.share === 1 ? "bg-ink" : "bg-paper")} />
            <div className="mt-1.5 text-center text-[11px] tabular-nums text-muted">{ms.share === 1 ? t.dash.legend.target : pct(ms.share)}</div>
          </div>
        ))}
      </div>

      <ol className="grid gap-3 sm:grid-cols-4">
        {g.milestones.map((ms) => (
          <li key={ms.share} className={cx("rounded-xl px-3 py-2.5", ms.reachedAt ? "bg-sage-soft" : "bg-sand")}>
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              {ms.reachedAt ? <Check className="size-4 text-sage" aria-hidden /> : <span aria-hidden className="size-2 rounded-full border border-muted" />}
              {money(ms.amount)}
            </p>
            <p className="mt-0.5 text-xs text-ink-soft">{ms.reachedAt ? `${t.dash.goal.reachedOn} ${formatDate(ms.reachedAt, locale)}` : t.dash.goal.pending}</p>
          </li>
        ))}
      </ol>
      {!done && g.perWeekNeeded ? (
        <p className="mt-4 text-sm text-ink-soft"><span className="font-semibold text-ink">{money(g.perWeekNeeded)}</span> {t.dash.goal.perWeek}
          {g.upcoming ? <> ({t.dash.goal.eventDay} {formatDate(g.upcoming.startsOn, locale)})</> : null}</p>
      ) : null}
    </Card>
  );
}

function Todos({ todos, t, locale }: { todos: DashTodo[]; t: Dict; locale: string }) {
  const shown = todos.slice(0, 7);
  return (
    <Card title={t.dash.todo.title}>
      {shown.length === 0 ? <p className="text-sm text-muted">{t.dash.todo.empty}</p> : (
        <ul className="space-y-2">
          {shown.map((td, i) => {
            const Icon = TODO_ICON[td.kind];
            const urgent = td.kind === "overdue";
            return (
              <li key={`${td.kind}-${td.prospectId ?? td.eventId}-${i}`}>
                <Link href={todoHref(td)} className={cx("group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition", urgent ? "bg-rose/35 hover:bg-rose/50" : "bg-panel hover:bg-sand-deep")}>
                  <span className={cx("grid size-9 shrink-0 place-items-center rounded-full text-ink", PASTELS[TODO_TONE[td.kind]].bg)}><Icon className="size-4" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{td.label}</span>
                    <span className={cx("block text-xs", urgent ? "font-medium text-ink" : "text-ink-soft")}>
                      {t.dash.todo.kinds[td.kind]}{td.date && (td.kind === "overdue" || td.kind === "due") ? ` · ${formatDate(td.date, locale)}` : ""}
                    </span>
                  </span>
                  <ChevronRight className="size-4 text-muted transition group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {todos.length > shown.length ? <p className="mt-2 text-xs text-muted">+{todos.length - shown.length} {t.dash.todo.more}</p> : null}
    </Card>
  );
}

function MainSponsors({ data, t, money, pct }: Helpers) {
  const top = data.sponsors.slice(0, 5);
  return (
    <Card title={t.dash.main.title}>
      {top.length === 0 ? <p className="text-sm text-muted">{t.dash.main.empty}</p> : (
        <ul className="space-y-2">
          {top.map((sp, i) => {
            const value = sp.contracted + sp.proposed;
            const paid = sp.contracted ? Math.min(1, sp.received / sp.contracted) : null;
            return (
              <li key={sp.id}>
                <Link href={`/events/${sp.eventId}/sponsors/${sp.prospectId}`} className="group grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 rounded-2xl bg-panel px-3 py-3 transition hover:bg-sand-deep">
                  <span aria-hidden className={cx("grid size-10 place-items-center rounded-full text-sm font-semibold text-ink", PASTELS[SPONSOR_TONES[i % SPONSOR_TONES.length]].bg)}>{sp.label.slice(0, 1)}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2"><span className="truncate font-medium">{sp.label}</span><Chip tone={STATUS_TONE[sp.status]}>{t.dash.main.status[sp.status]}</Chip></span>
                    <span className="block truncate text-xs text-muted">{sp.event}{sp.inKind ? ` · ${t.dash.legend.inKind} ${money(sp.inKind)}` : ""}</span>
                  </span>
                  <span className="text-right">
                    <span className="inline-block rounded-full bg-paper px-3 py-1 font-semibold tabular-nums">{money(value)}</span>
                    {paid !== null ? (
                      <span className="mt-1 flex items-center justify-end gap-2 text-xs text-muted">
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-sand-deep"><span className="block h-full rounded-full" style={{ width: `${paid * 100}%`, background: MONEY.received }} /></span>
                        {pct(paid)} {t.dash.main.paid}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

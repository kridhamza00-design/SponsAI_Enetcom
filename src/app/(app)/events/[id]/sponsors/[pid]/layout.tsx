import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import { ArrowLeft, ArrowUpRight, ChevronRight, Globe, Mail } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { getSponsor } from "@/lib/sponsors";
import { SPONSOR_LANES } from "@/domain/pipeline";
import { EventTabs } from "@/components/events/tabs";
import { SponsorModeSelect } from "@/components/sponsors/mode-select";
import { Alert } from "@/components/ui/bits";
import { PASTELS, Shape, type Pastel } from "@/components/ui/shapes";
import { cx, daysBetween, formatDate, formatMoney, toNumber } from "@/lib/util";

const LANE_COLOR: Pastel[] = ["sky", "lilac", "lemon", "olive"];

export default async function SponsorLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const sp = await getSponsor(ctx, id, pid);
  if (!sp.isSponsor && sp.p.stage !== "lost") redirect(`/events/${id}/prospection/${pid}`);
  // Same company in the organisation's other events: the "previous diagnosis" of the relationship.
  const history = await withOrg(ctx, (tx) => tx
    .select({ id: s.prospects.id, eventId: s.events.id, event: s.events.name, startsOn: s.events.startsOn, stage: s.prospects.stage })
    .from(s.prospects).innerJoin(s.events, eq(s.events.id, s.prospects.eventId))
    .where(and(eq(s.prospects.companyId, sp.co.id), ne(s.prospects.id, pid)))
    .orderBy(desc(s.events.startsOn)).limit(4));
  const laneIdx = SPONSOR_LANES.findIndex((l) => (l.stages as readonly string[]).includes(sp.p.stage));
  const tone = PASTELS[LANE_COLOR[Math.max(0, laneIdx)]];
  const base = `/events/${id}/sponsors/${pid}`;
  const money = (n: number) => formatMoney(n, ev.currency, locale);
  const { deal } = sp;
  const contracted = deal && (deal.status === "agreed" || deal.status === "signed") ? toNumber(deal.contractedAmount) : 0;
  const tiles: { label: string; value: string; color: Pastel }[] = [
    { label: t.sponsor.proposed, value: deal ? money(toNumber(deal.proposedAmount)) : t.sponsor.none, color: "sky" },
    { label: t.sponsor.contracted, value: contracted ? money(contracted) : t.sponsor.none, color: "lemon" },
    { label: t.sponsor.received, value: sp.received ? money(sp.received) : t.sponsor.none, color: "olive" },
    { label: t.sponsor.outstanding, value: contracted ? money(Math.max(0, contracted - sp.received)) : t.sponsor.none, color: "rose" },
  ];
  const now = new Date();
  const rows: [string, React.ReactNode][] = [
    [t.sponsor.sector, sp.co.sector || t.common.unknown],
    [t.sponsor.city, sp.co.city || t.common.unknown],
    [t.sponsor.website, sp.co.website ? <a className="link inline-flex items-center gap-1" href={sp.co.website} target="_blank" rel="noreferrer"><Globe className="size-3.5" aria-hidden />{sp.co.domain}</a> : t.common.unknown],
    [t.prospect.contact, sp.p.contactEmail ? <>{sp.p.contactName ? <span className="block">{sp.p.contactName}</span> : null}<a className="link block break-all font-medium" href={`mailto:${sp.p.contactEmail}`}>{sp.p.contactEmail}</a></> : t.prospection.contactMissing],
    [t.sponsor.firstContact, sp.p.firstContactAt ? `${formatDate(sp.p.firstContactAt, locale)} (${daysBetween(sp.p.firstContactAt, now)} ${t.common.days})` : t.sponsor.none],
    [t.sponsor.lastExchange, sp.lastAt ? formatDate(sp.lastAt, locale) : t.sponsor.none],
  ];

  return (
    <div>
      <nav aria-label="Breadcrumb" className="no-print flex items-center gap-2 text-sm">
        <Link href={`/events/${id}/sponsors`} className="grid size-8 place-items-center rounded-full border border-dashed border-ink/40 transition hover:bg-paper" aria-label={t.events.tabs.sponsors}><ArrowLeft className="size-4" /></Link>
        <Link href={`/events/${id}/sponsors`} className="text-ink-soft hover:text-ink">{t.events.tabs.sponsors}</Link>
        <ChevronRight className="size-3.5 text-muted" aria-hidden />
        <span className="font-medium">{sp.co.name}</span>
      </nav>

      <div className="mt-5 grid gap-8 xl:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="space-y-6">
          <div className="flex items-start gap-4">
            <span aria-hidden className={cx("relative isolate grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl text-3xl font-semibold", tone.bg)}>
              <Shape kind="burst" className={cx("-right-5 -top-5 size-12", tone.shape)} />
              {sp.co.name.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <h2 className="h-display text-3xl leading-[1.05]">{sp.co.name}</h2>
              <p className="mt-1.5 text-sm text-ink-soft">{t.pipeline.stages[sp.p.stage as keyof typeof t.pipeline.stages]}</p>
            </div>
          </div>

          <section className="overflow-hidden rounded-2xl bg-panel">
            <div className={cx("flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold", tone.bg)}>
              <span className="inline-flex min-w-0 items-center gap-1.5"><Mail className="size-4 shrink-0" aria-hidden /><span className="truncate">{sp.sent.length} {t.sponsor.exchanges}</span></span>
              <span className="tabular-nums">{ev.name}</span>
            </div>
            <dl className="space-y-2.5 px-4 py-4 text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3"><dt className="text-ink-soft">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <div className="border-t border-line/80 px-4 py-3">
              <SponsorModeSelect className="flex w-full" eventId={id} prospectId={pid} override={sp.p.modeOverride} eventMode={ev.negotiationMode} />
            </div>
          </section>

          <dl className="grid grid-cols-2 gap-2">
            {tiles.map((x) => (
              <div key={x.label} className="panel px-3.5 py-3">
                <dt className="flex items-center gap-1.5 text-xs text-ink-soft"><span aria-hidden className={cx("size-2.5 rounded-full", PASTELS[x.color].bg)} />{x.label}</dt>
                <dd className="mt-1 font-semibold tabular-nums">{x.value}</dd>
              </div>
            ))}
          </dl>

          <section>
            <h3 className="h-display mb-3 text-xl">{t.sponsor.history}</h3>
            {history.length === 0 ? <p className="text-sm text-muted">{t.sponsor.historyEmpty}</p> : (
              <ul className="space-y-2">
                {history.map((h, i) => (
                  <li key={h.id}>
                    <Link href={`/events/${h.eventId}`} className="group flex items-center gap-3 rounded-2xl px-1 py-1.5 transition hover:bg-panel">
                      <span aria-hidden className={cx("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold", PASTELS[(["sky", "rose", "lemon", "olive"] as Pastel[])[i % 4]].bg)}>{h.event.slice(0, 1)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{h.event}</span>
                        <span className="block text-xs text-ink-soft">{t.pipeline.stages[h.stage as keyof typeof t.pipeline.stages]}{h.startsOn ? ` · ${formatDate(h.startsOn, locale)}` : ""}</span>
                      </span>
                      <span className="grid size-8 place-items-center rounded-full border border-ink/20 transition group-hover:bg-ink group-hover:text-paper"><ArrowUpRight className="size-4" aria-hidden /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        <div className="min-w-0">
          <ol className="grid grid-cols-4 gap-2" aria-label={t.sponsor.stageNow}>
            {SPONSOR_LANES.map((l, i) => (
              <li key={l.key} aria-current={i === laneIdx ? "step" : undefined}>
                <div className={cx("h-2 rounded-full", i < laneIdx ? "bg-ink" : i === laneIdx ? PASTELS[LANE_COLOR[i]].bg + " ring-1 ring-ink" : "bg-sand-deep")} />
                <p className={cx("mt-1.5 text-xs", i === laneIdx ? "font-semibold text-ink" : "text-muted")}>{t.sponsor.lanes[l.key]}</p>
              </li>
            ))}
          </ol>
          {sp.p.stage === "lost" ? <div className="mt-4"><Alert tone="blush">{t.outreach.lost}{sp.p.lostReason ? ` : ${sp.p.lostReason}` : ""}</Alert></div> : null}
          <div className="mt-4 mb-6 border-b border-line">
            <EventTabs base={base} tabs={[
              { href: "", label: t.sponsor.tabs.summary },
              { href: "/conversation", label: t.sponsor.tabs.conversation, count: sp.sent.length },
              { href: "/dossier", label: t.sponsor.tabs.dossier },
              { href: "/deal", label: t.sponsor.tabs.deal },
            ]} />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

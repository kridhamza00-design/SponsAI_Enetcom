import Link from "next/link";
import { Handshake, Bot, PenLine, MessageCircleReply, AlertTriangle } from "lucide-react";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { listSponsors } from "@/lib/sponsors";
import { SPONSOR_LANES } from "@/domain/pipeline";
import { Empty, Progress } from "@/components/ui/bits";
import { cx, daysBetween, formatMoney, toNumber } from "@/lib/util";

const LANE_BG = { qualifying: "bg-butter-soft", dossier: "bg-peach-soft", negotiation: "bg-blush-soft", won: "bg-sage-soft" } as const;
const LANE_DOT = { qualifying: "bg-butter", dossier: "bg-ember", negotiation: "bg-blush", won: "bg-sage" } as const;

export default async function SponsorsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const rows = await listSponsors(ctx, id);
  const now = new Date();
  if (!rows.length) {
    return <Empty icon={<Handshake className="size-8" />} title={t.sponsor.emptyTitle}><p className="max-w-md text-sm text-muted">{t.sponsor.emptySub}</p><Link href={`/events/${id}/prospection`} className="btn btn-dark btn-sm">{t.events.tabs.prospection}</Link></Empty>;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {SPONSOR_LANES.map((lane) => {
        const items = rows.filter((r) => (lane.stages as readonly string[]).includes(r.p.stage));
        const total = items.reduce((a, r) => a + toNumber(r.deal ? (r.deal.status === "agreed" || r.deal.status === "signed" ? r.deal.contractedAmount : r.deal.proposedAmount) : "0"), 0);
        return (
          <section key={lane.key} className="rounded-[var(--radius-card)] bg-paper/60 p-3 ring-1 ring-line" aria-label={t.sponsor.lanes[lane.key]}>
            <header className="mb-3 flex items-center justify-between px-1">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><span className={cx("size-2.5 rounded-full", LANE_DOT[lane.key])} />{t.sponsor.lanes[lane.key]}<span className="text-muted">{items.length}</span></h2>
              {total ? <span className="text-xs text-muted">{formatMoney(total, ev.currency, locale)}</span> : null}
            </header>
            <ul className="space-y-3">
              {items.map(({ p, co, deal, received, lastAt, awaitingUs, draft, escalated }) => {
                const amount = deal ? toNumber(deal.status === "agreed" || deal.status === "signed" ? deal.contractedAmount : deal.proposedAmount) : 0;
                const mode = p.modeOverride ?? ev.negotiationMode;
                return (
                  <li key={p.id}>
                    <Link href={`/events/${id}/sponsors/${p.id}`} className={cx("block rounded-3xl p-4 transition hover:-translate-y-0.5 hover:shadow-md", LANE_BG[lane.key])}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0"><p className="truncate font-semibold">{co.name}</p><p className="truncate text-xs text-ink-soft/70">{co.sector}</p></div>
                        {mode === "autopilot" ? <Bot className="size-4 shrink-0 text-lilac" aria-label={t.modes.autopilot} /> : null}
                      </div>
                      {amount ? <p className="mt-3 text-xl font-semibold tabular-nums">{formatMoney(amount, ev.currency, locale)}</p> : <p className="mt-3 text-sm text-ink-soft/70">{t.sponsor.noAmount}</p>}
                      {deal?.status === "signed" && amount ? <Progress className="mt-2" tone="sage" value={received / amount} label={t.sponsor.received} /> : null}
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {escalated ? <span className="chip bg-paper text-blush"><AlertTriangle className="size-3" />{t.sponsor.escalatedBanner}</span>
                          : draft ? <span className="chip bg-paper text-ink-soft"><PenLine className="size-3" />{t.common.draft}</span>
                          : awaitingUs ? <span className="chip bg-ink text-paper"><MessageCircleReply className="size-3" />{t.sponsor.actions.reply}</span> : null}
                        {lastAt ? <span className="ml-auto text-ink-soft/70">{daysBetween(lastAt, now)} {t.common.days}</span> : null}
                      </div>
                    </Link>
                  </li>
                );
              })}
              {!items.length ? <li className="rounded-3xl border border-dashed border-line p-4 text-center text-xs text-muted">{t.sponsor.laneEmpty}</li> : null}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

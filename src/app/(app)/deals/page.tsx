import Link from "next/link";
import { desc } from "drizzle-orm";
import { HandCoins } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getOrg } from "@/lib/org";
import { DEAL_ORDER, dealTotals, listDeals, type DealStatus } from "@/lib/deals";
import { DealsTable, MoneyStrip, PaymentsLedger } from "@/components/deals/deal-views";
import { Empty } from "@/components/ui/bits";
import { cx } from "@/lib/util";

export async function generateMetadata() {
  const { t } = await appContext();
  return { title: t.deals.title };
}

const pill = (active: boolean) => cx("rounded-full px-4 py-1.5 text-sm transition", active ? "bg-ink text-paper" : "bg-paper text-ink-soft hover:bg-sand-deep");

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ status?: string; event?: string }> }) {
  const { ctx, t, locale } = await appContext();
  const sp = await searchParams;
  const status = DEAL_ORDER.includes(sp.status as DealStatus) ? (sp.status as DealStatus) : undefined;
  const [org, events] = await Promise.all([
    getOrg(ctx),
    withOrg(ctx, (tx) => tx.select({ id: s.events.id, name: s.events.name }).from(s.events).orderBy(desc(s.events.startsOn))),
  ]);
  const eventId = events.some((e) => e.id === sp.event) ? sp.event : undefined;
  const { deals, payments, paymentsTotal } = await listDeals(ctx, { eventId });
  const totals = dealTotals(deals, paymentsTotal);
  const shown = status ? deals.filter((d) => d.status === status) : deals;
  const href = (q: { status?: string; event?: string }) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]).toString();
    return p ? `/deals?${p}` : "/deals";
  };
  const eventNames = new Map(events.map((e) => [e.id, e.name]));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="h-display text-4xl sm:text-5xl">{t.deals.title}</h1>
        <p className="mt-2 text-muted">{t.deals.sub}</p>
      </header>

      {events.length > 1 ? (
        <nav className="flex flex-wrap gap-2" aria-label={t.deals.filterEvent}>
          <Link href={href({ status })} className={pill(!eventId)} aria-current={!eventId ? "page" : undefined}>{t.deals.allEvents}</Link>
          {events.map((e) => (
            <Link key={e.id} href={href({ status, event: e.id })} className={pill(eventId === e.id)} aria-current={eventId === e.id ? "page" : undefined}>{e.name}</Link>
          ))}
        </nav>
      ) : null}

      <MoneyStrip totals={totals} currency={org?.currency ?? "TND"} locale={locale} t={t} />

      {deals.length === 0 ? (
        <Empty icon={<HandCoins className="size-8" />} title={t.deals.empty}>
          <Link href="/events" className="btn btn-primary btn-sm">{t.nav.events}</Link>
        </Empty>
      ) : (
        <>
          <nav className="flex flex-wrap gap-2" aria-label={t.deals.filterStatus}>
            <Link href={href({ event: eventId })} className={pill(!status)} aria-current={!status ? "page" : undefined}>
              {t.deals.allStatuses} <span className="ml-1 tabular-nums opacity-60">{deals.length}</span>
            </Link>
            {DEAL_ORDER.filter((k) => deals.some((d) => d.status === k)).map((k) => (
              <Link key={k} href={href({ status: k, event: eventId })} className={pill(status === k)} aria-current={status === k ? "page" : undefined}>
                {t.deals.status[k]} <span className="ml-1 tabular-nums opacity-60">{deals.filter((d) => d.status === k).length}</span>
              </Link>
            ))}
          </nav>
          {shown.length ? <DealsTable deals={shown} t={t} locale={locale} showEvent={!eventId && events.length > 1} /> : <Empty title={t.deals.noMatch} />}
        </>
      )}

      <PaymentsLedger payments={payments} t={t} locale={locale} showEvent={!eventId && events.length > 1} events={eventNames} />
    </div>
  );
}

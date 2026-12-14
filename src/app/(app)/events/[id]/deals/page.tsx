import Link from "next/link";
import { HandCoins } from "lucide-react";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { counterpartStock, dealTotals, listDeals } from "@/lib/deals";
import { CounterpartStock, DealsTable, MoneyStrip, PaymentsLedger } from "@/components/deals/deal-views";
import { Empty } from "@/components/ui/bits";
import { toNumber } from "@/lib/util";

export default async function EventDeals({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const [{ deals, payments, paymentsTotal }, stock] = await Promise.all([listDeals(ctx, { eventId: id }), counterpartStock(ctx, id)]);
  const totals = dealTotals(deals, paymentsTotal);
  const target = toNumber(ev.targetAmount) || undefined;

  return (
    <div className="space-y-6">
      <MoneyStrip totals={totals} currency={ev.currency} locale={locale} t={t} target={target} />
      {deals.length === 0 ? (
        <Empty icon={<HandCoins className="size-8" />} title={t.deals.emptyEvent}>
          <Link href={`/events/${id}/sponsors`} className="btn btn-primary btn-sm">{t.deals.goSponsors}</Link>
        </Empty>
      ) : <DealsTable deals={deals} t={t} locale={locale} />}
      <div className="grid gap-6 lg:grid-cols-2">
        <CounterpartStock stock={stock} t={t} />
        <PaymentsLedger payments={payments} t={t} locale={locale} />
      </div>
    </div>
  );
}

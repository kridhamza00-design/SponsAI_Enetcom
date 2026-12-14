import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Dict } from "@/i18n";
import type { DealRow, DealStatus, PaymentRow, dealTotals } from "@/lib/deals";
import { Chip, Progress, type Tone } from "@/components/ui/bits";
import { cx, formatDate, formatMoney } from "@/lib/util";

export const STATUS_TONE: Record<DealStatus, Tone> = { proposed: "sky", negotiating: "butter", agreed: "lilac", signed: "sage", cancelled: "muted" };
const n = (tpl: string, v: number | string) => tpl.replace("{n}", String(v)).replace("{v}", String(v));
export const dealHref = (d: { eventId: string; prospectId: string }) => `/events/${d.eventId}/sponsors/${d.prospectId}/deal`;

type Totals = ReturnType<typeof dealTotals>;

/** The three money figures side by side, never merged, plus what is still to collect. */
export function MoneyStrip({ totals, currency, locale, t, target }: { totals: Totals; currency: string; locale: string; t: Dict; target?: number }) {
  const money = (v: number) => formatMoney(v, currency, locale);
  const items = [
    { label: t.deals.proposed, value: totals.proposed, sub: n(t.deals.proposedSub, totals.openCount) },
    { label: t.deals.contracted, value: totals.contracted, sub: target ? `${Math.round((totals.contracted / target) * 100)} % ${t.deals.ofTarget} (${money(target)})` : n(t.deals.contractedSub, totals.signedCount) },
    { label: t.deals.received, value: totals.received, sub: n(t.deals.receivedSub, totals.paymentsCount) },
    { label: t.deals.outstanding, value: totals.outstanding, sub: totals.overdueCount ? n(t.deals.overdueSub, totals.overdueCount) : t.deals.noOverdue, alert: totals.overdueCount > 0 },
  ];
  return (
    <section className="card p-2" aria-label={t.deals.title}>
      <dl className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-line">
        {items.map((it) => (
          <div key={it.label} className="px-3 py-3 sm:px-4 sm:py-4">
            <dt className="text-sm text-muted">{it.label}</dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-3xl">{money(it.value)}</dd>
            <dd className={cx("mt-1 text-xs tabular-nums", it.alert ? "font-semibold text-blush" : "text-muted")}>{it.sub}</dd>
          </div>
        ))}
      </dl>
      {target ? <div className="px-4 pb-2"><Progress value={target ? totals.contracted / target : 0} tone="sage" label={t.deals.contracted} /></div> : null}
      <p className="border-t border-line px-4 py-3 text-xs text-muted">
        {t.deals.formula}{totals.inKind > 0 ? ` ${n(t.deals.inKindLine, money(totals.inKind))}` : ""}
      </p>
    </section>
  );
}

function Amount({ v, currency, locale, strong }: { v: number; currency: string; locale: string; strong?: boolean }) {
  return v ? <span className={cx("tabular-nums", strong && "font-semibold")}>{formatMoney(v, currency, locale)}</span> : <span className="text-muted">—</span>;
}

export function DealsTable({ deals, t, locale, showEvent }: { deals: DealRow[]; t: Dict; locale: string; showEvent?: boolean }) {
  return (
    <>
    <ul className="card divide-y divide-line sm:hidden">
      {deals.map((d) => (
        <li key={d.id}>
          <Link href={dealHref(d)} className={cx("block p-4", d.status === "cancelled" && "text-muted")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{d.companyName}</p>
                <p className="truncate text-xs text-muted">{showEvent ? d.eventName : d.title}</p>
              </div>
              <Chip tone={STATUS_TONE[d.status]}>{t.deals.status[d.status]}</Chip>
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div><dt className="text-muted">{d.status === "signed" ? t.deals.contracted : t.deals.proposed}</dt><dd className="text-sm font-semibold tabular-nums">{formatMoney(d.status === "signed" ? d.contracted : d.proposed, d.currency, locale)}</dd></div>
              <div><dt className="text-muted">{t.deals.received}</dt><dd className="text-sm tabular-nums"><Amount v={d.received} currency={d.currency} locale={locale} /></dd></div>
              <div><dt className="text-muted">{t.deals.due}</dt><dd className={cx("text-sm tabular-nums", d.overdue && "font-semibold text-blush")}>{d.dueOn ? formatDate(d.dueOn, locale) : "—"}</dd></div>
            </dl>
          </Link>
        </li>
      ))}
    </ul>
    <div className="card hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th scope="col" className="px-5 py-3 font-semibold">{t.deals.sponsor}</th>
            {showEvent ? <th scope="col" className="px-3 py-3 font-semibold">{t.deals.event}</th> : null}
            <th scope="col" className="px-3 py-3 font-semibold">{t.deals.filterStatus}</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">{t.deals.proposed}</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">{t.deals.contracted}</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">{t.deals.received}</th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">{t.deals.toCollect}</th>
            <th scope="col" className="px-3 py-3 font-semibold">{t.deals.due}</th>
            <th scope="col" className="w-12 px-4 py-3"><span className="sr-only">{t.deals.open}</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {deals.map((d) => (
            <tr key={d.id} className={cx("transition hover:bg-sand/60", d.status === "cancelled" && "text-muted")}>
              <td className="px-5 py-4">
                <Link href={dealHref(d)} className="font-semibold text-ink hover:text-ember-deep">{d.companyName}</Link>
                <div className="max-w-[28ch] truncate text-xs text-muted" title={d.title}>{d.title}</div>
              </td>
              {showEvent ? <td className="px-3 py-4 whitespace-nowrap"><Link href={`/events/${d.eventId}/deals`} className="hover:text-ember-deep">{d.eventName}</Link></td> : null}
              <td className="px-3 py-4"><Chip tone={STATUS_TONE[d.status]}>{t.deals.status[d.status]}</Chip></td>
              <td className="px-3 py-4 text-right"><Amount v={d.status === "signed" || d.status === "cancelled" ? 0 : d.proposed} currency={d.currency} locale={locale} /></td>
              <td className="px-3 py-4 text-right"><Amount v={d.contracted} currency={d.currency} locale={locale} strong /></td>
              <td className="px-3 py-4 text-right"><Amount v={d.received} currency={d.currency} locale={locale} /></td>
              <td className="px-3 py-4 text-right"><Amount v={d.outstanding} currency={d.currency} locale={locale} /></td>
              <td className="px-3 py-4 whitespace-nowrap tabular-nums">
                {d.dueOn ? formatDate(d.dueOn, locale) : <span className="text-muted">—</span>}
                {d.overdue ? <Chip tone="blush" className="ml-2">{t.deals.overdue}</Chip> : null}
              </td>
              <td className="px-4 py-4 text-right">
                <Link href={dealHref(d)} className="inline-flex size-8 items-center justify-center rounded-full border border-line text-ink-soft transition hover:bg-ink hover:text-paper" aria-label={`${t.deals.open} : ${d.companyName}`}><ArrowRight className="size-4" aria-hidden /></Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

export function PaymentsLedger({ payments, t, locale, showEvent, events }: { payments: PaymentRow[]; t: Dict; locale: string; showEvent?: boolean; events?: Map<string, string> }) {
  return (
    <section className="card p-6">
      <h2 className="h-display mb-4 text-2xl">{t.deals.ledger}</h2>
      {payments.length === 0 ? <p className="text-sm text-muted">{t.deals.noPayments}</p> : (
        <ul className="divide-y divide-line">
          {payments.map((p) => (
            <li key={p.id} className="flex items-baseline justify-between gap-4 py-3 text-sm">
              <div className="min-w-0">
                <Link href={dealHref(p)} className="font-semibold hover:text-ember-deep">{p.companyName}</Link>
                <div className="truncate text-xs text-muted tabular-nums">
                  {formatDate(p.receivedOn, locale)}
                  {p.reference ? ` · ${p.reference}` : ""}
                  {p.kind === "in_kind" ? ` · ${t.deals.inKind}` : ""}
                  {showEvent && events?.get(p.eventId) ? ` · ${events.get(p.eventId)}` : ""}
                </div>
              </div>
              <span className="shrink-0 font-semibold tabular-nums text-sage">{formatMoney(p.amount, p.currency, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Stock = { id: string; name: string; total: number; exclusive: boolean; committed: number; reserved: number; left: number };
export function CounterpartStock({ stock, t }: { stock: Stock[]; t: Dict }) {
  if (!stock.length) return null;
  return (
    <section className="card p-6">
      <h2 className="h-display text-2xl">{t.deals.counterparts}</h2>
      <p className="mt-1 mb-4 text-sm text-muted">{t.deals.counterpartsSub}</p>
      <ul className="space-y-4">
        {stock.map((b) => (
          <li key={b.id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 font-medium">
                {b.name}
                {b.exclusive ? <Chip tone="lilac" className="ml-2">{t.deals.exclusive}</Chip> : null}
              </span>
              <span className={cx("shrink-0 tabular-nums", b.left === 0 ? "font-semibold text-blush" : "text-ink-soft")}>
                {b.left} / {b.total}
              </span>
            </div>
            <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-sand-deep" role="img"
              aria-label={`${t.deals.committed} ${b.committed}, ${t.deals.reserved} ${b.reserved}, ${t.deals.left} ${b.left}`}>
              <div className="h-full bg-ink" style={{ width: `${(b.committed / b.total) * 100}%` }} />
              <div className="h-full bg-butter" style={{ width: `${(b.reserved / b.total) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-ink" aria-hidden />{t.deals.committed}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-butter" aria-hidden />{t.deals.reserved}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-sand-deep" aria-hidden />{t.deals.left}</span>
      </p>
    </section>
  );
}

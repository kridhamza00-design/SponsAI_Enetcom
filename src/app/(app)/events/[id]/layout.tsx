import { SPONSOR_STAGES } from "@/domain/pipeline";
import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { MapPin, Users, CalendarDays, Pencil } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { EventTabs } from "@/components/events/tabs";
import { StatusSelect } from "@/components/events/status-select";
import { Progress } from "@/components/ui/bits";
import { formatDate, formatMoney, sumMoney, toNumber } from "@/lib/util";


export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const { counts, signed } = await withOrg(ctx, async (tx) => {
    const rows = await tx.select({ stage: s.prospects.stage, n: sql<number>`count(*)::int` }).from(s.prospects).where(eq(s.prospects.eventId, id)).groupBy(s.prospects.stage);
    const signed = await tx.select({ amount: s.deals.contractedAmount }).from(s.deals).innerJoin(s.prospects, eq(s.prospects.id, s.deals.prospectId))
      .where(and(eq(s.prospects.eventId, id), eq(s.deals.status, "signed")));
    return { counts: rows, signed };
  });
  const sponsors = counts.filter((c) => (SPONSOR_STAGES as readonly string[]).includes(c.stage)).reduce((a, c) => a + c.n, 0);
  const prospection = counts.filter((c) => !(SPONSOR_STAGES as readonly string[]).includes(c.stage) && c.stage !== "lost").reduce((a, c) => a + c.n, 0);
  const contracted = sumMoney(signed.map((r) => r.amount));
  const target = toNumber(ev.targetAmount);
  const base = `/events/${id}`;
  return (
    <div>
      <header className="mb-2">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="h-display text-4xl sm:text-5xl">{ev.name}</h1>
              <StatusSelect id={ev.id} status={ev.status} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
              <span className="inline-flex items-center gap-1"><CalendarDays className="size-4" />{formatDate(ev.startsOn, locale)}{ev.endsOn && ev.endsOn !== ev.startsOn ? ` → ${formatDate(ev.endsOn, locale)}` : ""}</span>
              {ev.city ? <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{[ev.venue, ev.city].filter(Boolean).join(", ")}</span> : null}
              {ev.audienceSize ? <span className="inline-flex items-center gap-1"><Users className="size-4" />{ev.audienceSize.toLocaleString(locale)} {t.events.participants}</span> : null}
              <Link href={`${base}/edit`} className="no-print inline-flex items-center gap-1 text-ink-soft hover:text-ember-deep"><Pencil className="size-3.5" />{t.workspace.edit}</Link>
            </div>
          </div>
          <div className="w-full max-w-xs">
            <div className="flex items-baseline justify-between"><span className="text-3xl font-semibold tracking-tight tabular-nums">{formatMoney(contracted, ev.currency, locale)}</span><span className="text-sm text-muted">/ {formatMoney(target, ev.currency, locale)}</span></div>
            <Progress className="mt-2" value={target ? contracted / target : 0} label={t.dash.contracted} />
            <p className="mt-1 text-xs text-muted">{t.dash.contracted}</p>
          </div>
        </div>
      </header>
      <div className="mb-8 border-b border-line">
        <EventTabs base={base} tabs={[
          { href: "", label: t.events.tabs.overview },
          { href: "/prospection", label: t.events.tabs.prospection, count: prospection },
          { href: "/sponsors", label: t.events.tabs.sponsors, count: sponsors },
          { href: "/deals", label: t.events.tabs.deals },
        ]} />
      </div>
      {children}
    </div>
  );
}

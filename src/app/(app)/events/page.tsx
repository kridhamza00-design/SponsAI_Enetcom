import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { Plus, MapPin, Users, CalendarDays } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { Chip, Empty, Progress } from "@/components/ui/bits";
import { formatMoney, sumMoney, toNumber, cx } from "@/lib/util";

export const metadata = { title: "Événements" };
const STATUS_TONE = { draft: "muted", active: "sky", negotiation: "butter", closed: "sage" } as const;

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { ctx, t, locale } = await appContext();
  const { status } = await searchParams;
  const { events, deals } = await withOrg(ctx, async (tx) => {
    const events = await tx.select().from(s.events).orderBy(desc(s.events.startsOn));
    const ids = events.map((e) => e.id);
    const deals = ids.length ? await tx.select({ eventId: s.prospects.eventId, contracted: s.deals.contractedAmount, status: s.deals.status })
      .from(s.deals).innerJoin(s.prospects, eq(s.prospects.id, s.deals.prospectId)).where(inArray(s.prospects.eventId, ids)) : [];
    return { events, deals };
  });
  const filtered = status ? events.filter((e) => e.status === status) : events;
  const filters = [["", t.common.all], ...Object.entries(t.events.status)] as [string, string][];
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="h-display text-4xl sm:text-5xl">{t.events.title}</h1>
        <Link href="/events/new" className="btn btn-primary"><Plus className="size-4" />{t.events.new}</Link>
      </div>
      <nav className="mb-6 flex flex-wrap gap-2" aria-label="Filtres">
        {filters.map(([k, label]) => (
          <Link key={k} href={k ? `/events?status=${k}` : "/events"} className={cx("rounded-full px-4 py-1.5 text-sm transition", (status ?? "") === k ? "bg-ink text-paper" : "bg-paper text-ink-soft hover:bg-sand-deep")}>
            {label} <span className="ml-1 opacity-60">{k ? events.filter((e) => e.status === k).length : events.length}</span>
          </Link>
        ))}
      </nav>
      {filtered.length === 0 ? (
        <Empty icon={<CalendarDays className="size-8" />} title={t.events.empty}><Link href="/events/new" className="btn btn-primary btn-sm">{t.events.new}</Link></Empty>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {filtered.map((e) => {
            const contracted = sumMoney(deals.filter((d) => d.eventId === e.id && d.status === "signed").map((d) => d.contracted));
            const target = toNumber(e.targetAmount);
            const d = e.startsOn ? new Date(e.startsOn + "T12:00:00Z") : null;
            return (
              <li key={e.id}>
                <Link href={`/events/${e.id}`} className="group grid items-center gap-4 py-6 transition hover:bg-paper/60 sm:grid-cols-[90px_1fr_220px] sm:px-3">
                  <div className="text-center">
                    {d ? (<><div className="h-display text-4xl leading-none">{d.getUTCDate()}</div><div className="eyebrow mt-1">{d.toLocaleDateString(locale, { month: "short", year: "numeric", timeZone: "UTC" })}</div></>) : <div className="text-muted">—</div>}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="h-display text-2xl group-hover:text-ember-deep">{e.name}</h2>
                      <Chip tone={STATUS_TONE[e.status]}>{t.events.status[e.status]}</Chip>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                      <span>{t.events.types[e.type as keyof typeof t.events.types] ?? e.type}</span>
                      {e.city ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{e.city}</span> : null}
                      {e.audienceSize ? <span className="inline-flex items-center gap-1"><Users className="size-3.5" />{e.audienceSize.toLocaleString(locale)} {t.events.participants}</span> : null}
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm"><span className="font-semibold">{formatMoney(contracted, e.currency, locale)}</span><span className="text-muted">{t.events.target} {formatMoney(target, e.currency, locale)}</span></div>
                    <Progress className="mt-2" value={target ? contracted / target : 0} label={t.dash.contracted} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

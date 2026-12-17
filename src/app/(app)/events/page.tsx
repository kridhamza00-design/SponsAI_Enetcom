import Link from "next/link";
import { desc, eq, inArray, and } from "drizzle-orm";
import { Plus, MapPin, Users, CalendarDays, ArrowRight } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { SPONSOR_STAGES } from "@/domain/pipeline";
import { Empty } from "@/components/ui/bits";
import { PASTELS, Shape, type Pastel } from "@/components/ui/shapes";
import { formatMoney, sumMoney, toNumber, cx } from "@/lib/util";

export const metadata = { title: "Événements" };
const STATUS_COLOR: Record<string, Pastel> = { draft: "lilac", active: "sky", negotiation: "lemon", closed: "olive" };
const AVATAR: Pastel[] = ["rose", "lemon", "sky", "olive"];

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { ctx, t, locale } = await appContext();
  const { status } = await searchParams;
  const { events, deals, sponsors } = await withOrg(ctx, async (tx) => {
    const events = await tx.select().from(s.events).orderBy(desc(s.events.startsOn));
    const ids = events.map((e) => e.id);
    const deals = ids.length ? await tx.select({ eventId: s.prospects.eventId, contracted: s.deals.contractedAmount, status: s.deals.status })
      .from(s.deals).innerJoin(s.prospects, eq(s.prospects.id, s.deals.prospectId)).where(inArray(s.prospects.eventId, ids)) : [];
    const sponsors = ids.length ? await tx.select({ eventId: s.prospects.eventId, name: s.companies.name })
      .from(s.prospects).innerJoin(s.companies, eq(s.companies.id, s.prospects.companyId))
      .where(and(inArray(s.prospects.eventId, ids), inArray(s.prospects.stage, [...SPONSOR_STAGES]))) : [];
    return { events, deals, sponsors };
  });
  const filtered = status ? events.filter((e) => e.status === status) : events;
  const filters = [["", t.common.all], ...Object.entries(t.events.status)] as [string, string][];
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="h-display text-4xl sm:text-5xl">{t.events.title}</h1>
        <nav className="flex flex-wrap gap-2" aria-label={t.events.setStatus}>
          {filters.map(([k, label]) => (
            <Link key={k} href={k ? `/events?status=${k}` : "/events"} aria-current={(status ?? "") === k ? "page" : undefined} className="pill">
              {label} <span className="tabular-nums opacity-60">{k ? events.filter((e) => e.status === k).length : events.length}</span>
            </Link>
          ))}
        </nav>
      </div>
      {filtered.length === 0 ? (
        <Empty icon={<CalendarDays className="size-8" />} title={t.events.empty}><Link href="/events/new" className="btn btn-primary btn-sm">{t.events.new}</Link></Empty>
      ) : (
        <ul className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {filtered.map((e) => {
            const contracted = sumMoney(deals.filter((d) => d.eventId === e.id && d.status === "signed").map((d) => d.contracted));
            const target = toNumber(e.targetAmount);
            const share = target ? Math.min(1, contracted / target) : 0;
            const names = sponsors.filter((x) => x.eventId === e.id).map((x) => x.name);
            const color = PASTELS[STATUS_COLOR[e.status] ?? "sky"];
            const start = e.startsOn ? new Date(e.startsOn + "T12:00:00Z") : null;
            return (
              <li key={e.id}>
                <Link href={`/events/${e.id}`} className={cx("card-ink group flex h-full flex-col p-5 transition hover:-translate-y-0.5", color.bg)}>
                  <div className="flex items-start justify-between gap-3">
                    <span className="chip bg-ink px-3 py-1 text-paper">{t.events.status[e.status]}</span>
                    {start ? (
                      <span className="text-right text-sm font-medium tabular-nums">
                        {start.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="h-display mt-4 text-2xl">{e.name}</h2>
                  <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink/75">
                    <span>{t.events.types[e.type as keyof typeof t.events.types] ?? e.type}</span>
                    {e.city ? <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{e.city}</span> : null}
                    {e.audienceSize ? <span className="inline-flex items-center gap-1"><Users className="size-3.5" aria-hidden />{e.audienceSize.toLocaleString(locale)} {t.events.participants}</span> : null}
                  </p>
                  <div className="mt-6">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span>{t.events.funding}</span>
                      <span className="tabular-nums"><span className="font-semibold">{formatMoney(contracted, e.currency, locale)}</span> / {formatMoney(target, e.currency, locale)}</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/15" role="progressbar" aria-label={t.events.funding} aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full rounded-full bg-ink" style={{ width: `${share * 100}%` }} />
                    </div>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-3 pt-6">
                    {names.length ? (
                      <span className="flex items-center" title={names.join(", ")}>
                        {names.slice(0, 3).map((n, i) => (
                          <span key={n + i} aria-hidden className={cx("-ml-2 grid size-9 place-items-center rounded-full border-[1.5px] border-ink text-xs font-semibold first:ml-0", PASTELS[AVATAR[i % AVATAR.length]].bg)}>{n.slice(0, 1)}</span>
                        ))}
                        {names.length > 3 ? <span aria-hidden className="-ml-2 grid size-9 place-items-center rounded-full border-[1.5px] border-ink bg-paper text-xs font-semibold">+{names.length - 3}</span> : null}
                        <span className="ml-2 text-sm">{names.length} {names.length > 1 ? t.events.tabs.sponsors.toLowerCase() : "sponsor"}</span>
                      </span>
                    ) : <span className="text-sm text-ink/70">{t.events.noSponsors}</span>}
                    <span className="btn btn-primary btn-sm group-hover:bg-ember-deep">{t.common.open}<ArrowRight className="size-3.5" aria-hidden /></span>
                  </div>
                </Link>
              </li>
            );
          })}
          <li>
            <div className="relative isolate flex h-full min-h-64 flex-col overflow-hidden rounded-[var(--radius-card)] bg-ink p-6 text-paper">
              <Shape kind="arch" className="-right-10 -bottom-16 size-48 text-white/[.06]" />
              <h2 className="h-display text-2xl">{t.events.promoTitle}</h2>
              <p className="mt-2 max-w-[42ch] text-sm text-paper/70">{t.events.promoSub}</p>
              <Link href="/events/new" className="btn btn-primary mt-auto self-start"><Plus className="size-4" aria-hidden />{t.events.new}</Link>
            </div>
          </li>
        </ul>
      )}
    </div>
  );
}

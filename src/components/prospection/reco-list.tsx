"use client";
import { useState, useTransition } from "react";
import { Plus, Loader2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { addToProspection } from "@/app/actions/prospection";
import { ScoreDots } from "./score";
import { Chip } from "@/components/ui/bits";
import type { MatchResult } from "@/db/schema";
import { cx } from "@/lib/util";

export type Reco = { id: string; name: string; sector: string; city: string | null; description: string | null; source: string; match: MatchResult; facts: string[] };

export function RecoList({ eventId, items }: { eventId: string; items: Reco[] }) {
  const { t } = useT();
  const [sel, setSel] = useState<string[]>([]);
  const [limit, setLimit] = useState(8);
  const [pending, start] = useTransition();
  const add = (ids: string[]) => start(async () => { await addToProspection(eventId, ids); setSel([]); });
  if (!items.length) return <p className="rounded-2xl bg-sand px-4 py-6 text-center text-sm text-muted">{t.prospection.noReco}</p>;
  return (
    <div>
      {sel.length ? (
        <div className="sticky top-16 z-10 mb-3 flex items-center justify-between rounded-2xl bg-ink px-4 py-2.5 text-paper lg:top-3">
          <span className="text-sm">{sel.length} ✓</span>
          <button className="btn btn-primary btn-sm" disabled={pending} onClick={() => add(sel)}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{t.sponsors.addSelected}</button>
        </div>
      ) : null}
      <ul className="divide-y divide-line">
        {items.slice(0, limit).map((c) => {
          const on = sel.includes(c.id);
          return (
            <li key={c.id} className={cx("grid items-center gap-3 py-3 sm:grid-cols-[auto_1fr_auto_auto]", c.match.blocked && "opacity-60")}>
              <input type="checkbox" className="size-4 accent-ember" aria-label={c.name} checked={on} disabled={!!c.match.blocked} onChange={() => setSel(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.name}</span><span className="text-xs text-muted">{c.sector}{c.city ? ` · ${c.city}` : ""}</span>
                  {c.source !== "base" ? <Chip tone="sky">{t.prospection.sources[c.source as keyof typeof t.prospection.sources] ?? c.source}</Chip> : null}</div>
                <p className="mt-0.5 truncate text-xs text-muted">{c.match.blocked ?? [c.match.audience.reason, c.match.territory.reason, c.match.fit.reason].join(" · ")}</p>
              </div>
              <ScoreDots match={c.match} t={t} />
              <button className="btn btn-ghost btn-sm" disabled={pending || !!c.match.blocked} onClick={() => add([c.id])}><Plus className="size-4" />{t.sponsors.add}</button>
            </li>
          );
        })}
      </ul>
      {items.length > limit ? <button className="btn btn-ghost btn-sm mt-3" onClick={() => setLimit(limit + 10)}>{t.prospection.showMore} ({items.length - limit})</button> : null}
    </div>
  );
}

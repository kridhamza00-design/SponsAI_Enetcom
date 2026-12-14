import { Ban } from "lucide-react";
import type { MatchResult } from "@/db/schema";
import type { Dict } from "@/i18n";
import { cx } from "@/lib/util";

/** Three criteria, two dots each; undocumented shows dashed. Text alternative given for screen readers. */
export function ScoreDots({ match, t, compact = false }: { match: MatchResult; t: Dict; compact?: boolean }) {
  const crit = [["audience", match.audience], ["territory", match.territory], ["fit", match.fit]] as const;
  return (
    <div className="flex items-center gap-3">
      <div className={cx("rounded-xl px-2.5 py-1 text-center", match.blocked ? "bg-blush-soft text-blush" : match.total === null ? "bg-butter-soft text-butter" : "bg-ink text-paper")}>
        <div className="text-sm leading-tight font-bold">{match.blocked ? <Ban className="mx-auto size-4" aria-hidden /> : match.total === null ? "?" : `${match.total}/6`}</div>
        {!compact ? <div className="text-[10px] leading-tight">{match.blocked ? t.sponsors.blocked : match.total === null ? t.sponsors.toQualify : t.sponsors.score}</div> : null}
      </div>
      {!compact ? (
        <div className="space-y-0.5">
          {crit.map(([k, c]) => (
            <div key={k} className="flex items-center gap-1.5 text-[11px] text-muted" title={c.reason}>
              <span className="w-16">{t.sponsors.criteria[k]}</span>
              {[0, 1].map((i) => <span key={i} className={cx("size-2 rounded-full", c.score === null ? "border border-dashed border-muted" : i < c.score ? "bg-ember" : "bg-sand-deep")} />)}
              <span className="sr-only">{c.score === null ? t.sponsors.undocumented : `${c.score}/2`} : {c.reason}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

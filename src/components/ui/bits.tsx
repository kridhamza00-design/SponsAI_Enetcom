import { cx } from "@/lib/util";

const TONES = {
  ember: "bg-ember-soft text-ember-deep", sage: "bg-sage-soft text-sage", butter: "bg-butter-soft text-butter",
  lilac: "bg-lilac-soft text-lilac", sky: "bg-sky-soft text-sky", blush: "bg-blush-soft text-blush",
  ink: "bg-ink text-paper", muted: "bg-sand-deep text-ink-soft",
} as const;
export type Tone = keyof typeof TONES;

export function Chip({ tone = "muted", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cx("chip", TONES[tone], className)}>{children}</span>;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Progress({ value, tone = "ember", className, label }: { value: number; tone?: "ember" | "sage" | "ink"; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, value * 100));
  const bg = tone === "sage" ? "bg-sage" : tone === "ink" ? "bg-ink" : "bg-ember";
  return (
    <div className={cx("h-2 w-full overflow-hidden rounded-full bg-sand-deep", className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cx("h-full rounded-full transition-all", bg)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dashed border-line px-6 py-12 text-center">
      {icon ? <div className="text-muted">{icon}</div> : null}
      <p className="font-medium text-ink-soft">{title}</p>
      {children}
    </div>
  );
}

export function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="h-display text-2xl">{title}</h2>
        {sub ? <p className="mt-1 text-sm text-muted">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Alert({ tone = "ember", children }: { tone?: Tone; children: React.ReactNode }) {
  return <div className={cx("rounded-xl px-4 py-3 text-sm", TONES[tone])} role="status">{children}</div>;
}

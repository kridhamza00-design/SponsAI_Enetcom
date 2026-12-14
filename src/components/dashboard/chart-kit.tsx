"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";

/**
 * Chart colors, validated against the card surface (#fbf8f2) with the dataviz validator:
 * - MONEY is an ordinal ember ramp (received darkest, proposed lightest): the same money at three levels of certainty.
 * - PAIR is a two-slot categorical set (ember, blue) for cash vs in-kind and sent vs replies.
 */
export const MONEY = { received: "#8a3414", contracted: "#d4552a", proposed: "#eb9a74" } as const;
export const PAIR = { a: "#d4552a", b: "#2f6fae" } as const;
export const INK = { grid: "#ece3d4", axis: "#cfc3ae", text: "#7d7467", strong: "#1b1813", surface: "#fbf8f2", ref: "#7d7467" } as const;

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Width of a container, kept current with ResizeObserver. */
export function useWidth<T extends HTMLElement>(fallback = 640) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useIso(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function useFormat(currency: string) {
  const { locale } = useT();
  const tag = locale === "fr" ? "fr-FR" : "en-GB";
  const money = (n: number) => new Intl.NumberFormat(locale === "fr" ? "fr-TN" : "en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  const compact = (n: number) => new Intl.NumberFormat(tag, { notation: "compact", maximumFractionDigits: 1 }).format(n);
  const pct = (n: number) => new Intl.NumberFormat(tag, { style: "percent", maximumFractionDigits: 0 }).format(n);
  const day = (iso: string) => new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T12:00:00Z"));
  const month = (iso: string) => new Intl.DateTimeFormat(tag, { month: "short", timeZone: "UTC" }).format(new Date(iso + "T12:00:00Z"));
  return { money, compact, pct, day, month, tag };
}

/** Rounds an axis maximum up to a clean step; returns the top value and evenly spaced ticks. */
export function niceTicks(max: number, target = 5) {
  if (max <= 0) return { top: 4, ticks: [0, 1, 2, 3, 4] };
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const top = Math.ceil(max / step - 1e-9) * step;
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
}

export type TipRow = { color?: string; line?: boolean; label: string; value: string };
export type Tip = { x: number; y: number; title: string; rows: TipRow[] } | null;

/** One floating readout per chart. Values lead, labels follow; keys are short strokes or swatches. */
export function Tooltip({ tip, width }: { tip: Tip; width: number }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x + 14, 0), Math.max(0, width - 220));
  const flip = tip.x + 14 + 200 > width;
  return (
    <div role="presentation" className="pointer-events-none absolute z-10 min-w-40 rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-lg shadow-ink/5"
      style={{ left: flip ? Math.max(0, tip.x - 214) : left, top: Math.max(0, tip.y - 10) }}>
      <div className="mb-1 text-muted">{tip.title}</div>
      <ul className="space-y-0.5">
        {tip.rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            {r.color ? <span aria-hidden className={r.line ? "h-0.5 w-3 rounded-full" : "size-2.5 rounded-[3px]"} style={{ background: r.color }} /> : null}
            <span className="font-semibold tabular-nums text-ink">{r.value}</span>
            <span className="text-muted">{r.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Legend({ items }: { items: { color: string; label: string; line?: boolean; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          {i.dashed ? <span aria-hidden className="w-3.5 border-t-[1.5px] border-dashed" style={{ borderColor: i.color }} />
            : <span aria-hidden className={i.line ? "h-0.5 w-3.5 rounded-full" : "size-2.5 rounded-[3px]"} style={{ background: i.color }} />}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Table view: every value a chart shows stays reachable without hovering. */
export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  const { t } = useT();
  return (
    <details className="group mt-3 text-xs">
      <summary className="cursor-pointer select-none text-muted hover:text-ink">{t.dash.table}</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-line">
        <table className="w-full tabular-nums">
          <thead className="sticky top-0 bg-sand text-left text-muted"><tr>{head.map((h, i) => <th key={h} className={i ? "px-2 py-1.5 text-right font-medium" : "px-2 py-1.5 font-medium"}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, ri) => <tr key={ri}>{r.map((c, i) => <td key={i} className={i ? "px-2 py-1 text-right" : "px-2 py-1"}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Path for a horizontal bar, square at the baseline (left) and 4px round at the data end. */
export function hBar(x: number, y: number, w: number, h: number, roundEnd: boolean) {
  if (w <= 0) return "";
  const r = roundEnd ? Math.min(4, w, h / 2) : 0;
  return `M${x},${y}H${x + w - r}${r ? `A${r},${r} 0 0 1 ${x + w},${y + r}` : ""}V${y + h - r}${r ? `A${r},${r} 0 0 1 ${x + w - r},${y + h}` : ""}H${x}Z`;
}

/** Path for a column, square at the baseline (bottom) and 4px round at the top. */
export function vBar(x: number, base: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  const top = base - h;
  return `M${x},${base}V${top + r}A${r},${r} 0 0 1 ${x + r},${top}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${top + r}V${base}Z`;
}

"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { cx } from "@/lib/util";
import { DataTable, INK, Legend, MONEY, PAIR, Tooltip, hBar, niceTicks, useFormat, useWidth, vBar, type Tip, type TipRow } from "./chart-kit";

/* ───────────── Funding over time (3 cumulative lines + goal line) ───────────── */
type TimePoint = { week: string; proposed: number; contracted: number; received: number };

export function FundingChart({ data, target, currency }: { data: TimePoint[]; target: number; currency: string }) {
  const { t } = useT();
  const f = useFormat(currency);
  const [ref, width] = useWidth<HTMLDivElement>();
  const [idx, setIdx] = useState<number | null>(null);
  const H = 260, padL = 48, padR = 104, padT = 16, padB = 28;
  const plotW = Math.max(100, width - padL - padR), plotH = H - padT - padB;
  const maxV = Math.max(target, ...data.map((d) => d.proposed), 1);
  const { top, ticks } = niceTicks(maxV);
  const x = (i: number) => padL + (data.length <= 1 ? plotW : (i / (data.length - 1)) * plotW);
  const y = (v: number) => padT + plotH - (v / top) * plotH;
  const series = [
    { key: "proposed", color: MONEY.proposed, label: t.dash.legend.proposed },
    { key: "contracted", color: MONEY.contracted, label: t.dash.legend.contracted },
    { key: "received", color: MONEY.received, label: t.dash.legend.received },
  ] as const;
  const path = (k: (typeof series)[number]["key"]) => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
  const last = data.at(-1);

  // Direct end labels only when they sit well apart; otherwise the legend carries identity.
  const ends = last ? series.map((s) => ({ ...s, y: y(last[s.key]) })).sort((a, b) => a.y - b.y) : [];
  const labelsFit = ends.every((e, i) => i === 0 || e.y - ends[i - 1].y >= 26);

  const monthTicks: { i: number; m: string }[] = [];
  data.forEach((d, i) => {
    const m = d.week.slice(0, 7);
    const prev = monthTicks.at(-1);
    if (prev?.m === m) return;
    if (prev && x(i) - x(prev.i) < 40) { if (prev.i === 0) monthTicks[monthTicks.length - 1] = { i, m }; return; }
    monthTicks.push({ i, m });
  });
  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * width;
    const i = Math.round(((px - padL) / plotW) * (data.length - 1));
    setIdx(Math.max(0, Math.min(data.length - 1, i)));
  };
  const cur = idx !== null ? data[idx] : null;
  const tip: Tip = cur && idx !== null ? {
    x: x(idx), y: padT, title: `${t.dash.week} ${f.day(cur.week)}`,
    rows: ([...series].reverse().map((s) => ({ color: s.color as string, line: true, label: s.label, value: f.money(cur[s.key]) })) as TipRow[])
      .concat(target ? [{ color: INK.ref, line: true, label: t.dash.legend.target, value: f.money(target) }] : []),
  } : null;

  return (
    <div>
      <Legend items={[...[...series].reverse().map((s) => ({ color: s.color as string, label: s.label, line: true })), ...(target ? [{ color: INK.ref as string, label: t.dash.legend.target, dashed: true }] : [])]} />
      <div ref={ref} className="relative mt-3">
        <svg width={width} height={H} role="img" tabIndex={0} className="block touch-none outline-none focus-visible:ring-2 focus-visible:ring-ember/40 rounded-lg"
          aria-label={`${t.dash.timeline.title}. ${last ? series.map((s) => `${s.label} ${f.money(last[s.key])}`).join(", ") : ""}`}
          onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setIdx(null)} onBlur={() => setIdx(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setIdx((i) => Math.min(data.length - 1, (i ?? -1) + 1));
            if (e.key === "ArrowLeft") setIdx((i) => Math.max(0, (i ?? data.length) - 1));
          }}>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={padL} x2={padL + plotW} y1={y(v)} y2={y(v)} stroke={v === 0 ? INK.axis : INK.grid} strokeWidth={1} />
              <text x={padL - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.text} className="tabular-nums">{f.compact(v)}</text>
            </g>
          ))}
          {monthTicks.map(({ i, m }) => (
            <text key={m} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : "middle"} fontSize={11} fill={INK.text}>{f.month(m + "-15")}</text>
          ))}
          {target > 0 ? (
            <g>
              <line x1={padL} x2={padL + plotW} y1={y(target)} y2={y(target)} stroke={INK.ref} strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={padL + plotW + 8} y={y(target)} dy="0.32em" fontSize={11} fill={INK.text}>{t.dash.legend.target} {f.compact(target)}</text>
            </g>
          ) : null}
          {series.map((s) => <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
          {last ? series.map((s) => <circle key={s.key} cx={x(data.length - 1)} cy={y(last[s.key])} r={4} fill={s.color} stroke={INK.surface} strokeWidth={2} />) : null}
          {last && labelsFit ? ends.filter((e) => Math.abs(e.y - y(target)) >= 14 || !target).map((e) => (
            <text key={e.key} x={padL + plotW + 8} y={e.y} dy="0.32em" fontSize={11} fill={INK.strong} className="tabular-nums">{f.compact(last[e.key])}</text>
          )) : null}
          {cur && idx !== null ? (
            <g pointerEvents="none">
              <line x1={x(idx)} x2={x(idx)} y1={padT} y2={padT + plotH} stroke={INK.axis} strokeWidth={1} />
              {series.map((s) => <circle key={s.key} cx={x(idx)} cy={y(cur[s.key])} r={4} fill={s.color} stroke={INK.surface} strokeWidth={2} />)}
            </g>
          ) : null}
        </svg>
        <Tooltip tip={tip} width={width} />
      </div>
      <DataTable head={[t.dash.week, t.dash.legend.proposed, t.dash.legend.contracted, t.dash.legend.received]}
        rows={data.map((d) => [f.day(d.week), f.money(d.proposed), f.money(d.contracted), f.money(d.received)])} />
    </div>
  );
}

/* ───────────── Funnel (single series, horizontal bars) ───────────── */
type FunnelStep = { key: "contacted" | "replied" | "interested" | "dossier" | "negotiating" | "signed"; count: number; fromPrevious: number | null };

export function FunnelChart({ steps }: { steps: FunnelStep[] }) {
  const { t } = useT();
  const f = useFormat("TND");
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...steps.map((s) => s.count));
  return (
    <div>
      <ul className="space-y-2.5" onPointerLeave={() => setHover(null)}>
        {steps.map((s, i) => {
          const share = s.count / max;
          return (
            <li key={s.key} tabIndex={0} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              className="relative grid grid-cols-[8.5rem_1fr] items-center gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ember/40"
              aria-label={`${t.dash.funnel.steps[s.key]}: ${s.count}${s.fromPrevious !== null ? `, ${f.pct(s.fromPrevious)} ${t.dash.funnel.ofPrev}` : ""}`}>
              <span className="truncate text-sm text-ink-soft">{t.dash.funnel.steps[s.key]}</span>
              <div className="flex items-center gap-2">
                <div className={cx("h-5 rounded-r-[4px] transition-[filter]", hover === i && "brightness-110")}
                  style={{ width: `calc(${(share * 100).toFixed(2)}% - 2.5rem)`, minWidth: s.count ? 3 : 0, background: MONEY.contracted }} />
                <span className="text-sm font-semibold tabular-nums">{s.count}</span>
              </div>
              {hover === i ? (
                <div role="presentation" className="pointer-events-none absolute left-36 top-7 z-10 rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-lg shadow-ink/5">
                  <div className="font-semibold tabular-nums text-ink">{s.count} <span className="font-normal text-muted">{t.dash.funnel.steps[s.key]}</span></div>
                  {s.fromPrevious !== null ? <div className="tabular-nums"><span className="font-semibold">{f.pct(s.fromPrevious)}</span> <span className="text-muted">{t.dash.funnel.ofPrev}</span></div> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <DataTable head={[t.dash.item, "#", "%"]} rows={steps.map((s) => [t.dash.funnel.steps[s.key], s.count, s.fromPrevious === null ? "" : f.pct(s.fromPrevious)])} />
    </div>
  );
}

/* ───────────── Money by sponsor / by event (stacked horizontal bars) ───────────── */
type MoneyRow = { id: string; label: string; received: number; contracted: number; proposed: number; inKind: number; target?: number };

export function MoneyChart({ bySponsor, byEvent, currency }: { bySponsor: MoneyRow[]; byEvent: MoneyRow[]; currency: string }) {
  const { t } = useT();
  const f = useFormat(currency);
  const [mode, setMode] = useState<"sponsor" | "event">("sponsor");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip>(null);
  const LIMIT = 6;
  const src = mode === "sponsor" ? bySponsor : byEvent;
  let rows = src;
  if (mode === "sponsor" && src.length > LIMIT + 1) {
    const rest = src.slice(LIMIT);
    const add = (k: "received" | "contracted" | "proposed" | "inKind") => rest.reduce((a, r) => a + r[k], 0);
    rows = [...src.slice(0, LIMIT), { id: "other", label: `${t.dash.money.other} (${rest.length})`, received: add("received"), contracted: add("contracted"), proposed: add("proposed"), inKind: add("inKind") }];
  }
  const segs = (r: MoneyRow) => [
    { key: "received", color: MONEY.received, label: t.dash.legend.received, v: Math.min(r.received, r.contracted || r.received) },
    { key: "unpaid", color: MONEY.contracted, label: t.dash.legend.unpaid, v: Math.max(0, r.contracted - r.received) },
    { key: "proposed", color: MONEY.proposed, label: t.dash.legend.open, v: r.proposed },
  ];
  const total = (r: MoneyRow) => segs(r).reduce((a, s) => a + s.v, 0);
  const labelW = Math.min(150, Math.max(96, width * 0.3)), valueW = 64;
  const plotW = Math.max(60, width - labelW - valueW - 8);
  const max = Math.max(1, ...rows.map((r) => Math.max(total(r), r.target ?? 0)));
  const rowH = 32, barH = 18;
  const H = Math.max(rowH, rows.length * rowH);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Legend items={[{ color: MONEY.received, label: t.dash.legend.received }, { color: MONEY.contracted, label: t.dash.legend.unpaid }, { color: MONEY.proposed, label: t.dash.legend.open }]} />
        <div role="tablist" aria-label={t.dash.money.title} className="inline-flex rounded-full bg-sand p-0.5 text-xs">
          {(["sponsor", "event"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setTip(null); }}
              className={cx("rounded-full px-3 py-1 font-medium transition", mode === m ? "bg-ink text-paper" : "text-ink-soft hover:text-ink")}>
              {m === "sponsor" ? t.dash.money.bySponsor : t.dash.money.byEvent}
            </button>
          ))}
        </div>
      </div>
      <div ref={ref} className="relative mt-4" onPointerLeave={() => setTip(null)}>
        {rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">{t.dash.noData}</p> : (
          <svg width={width} height={H} role="img" aria-label={`${t.dash.money.title}. ${rows.map((r) => `${r.label} ${f.money(total(r))}`).join(", ")}`} className="block">
            {rows.map((r, i) => {
              const y0 = i * rowH + (rowH - barH) / 2;
              let acc = labelW;
              const parts = segs(r).filter((s) => s.v > 0);
              const tipFor = (): Tip => ({
                x: labelW, y: i * rowH + rowH, title: r.label,
                rows: [
                  ...segs(r).map((s): TipRow => ({ color: s.color, label: s.label, value: f.money(s.v) })),
                  ...(r.inKind ? [{ label: t.dash.legend.inKind, value: f.money(r.inKind) }] : []),
                  ...(r.target ? [{ label: t.dash.legend.target, value: f.money(r.target) }] : []),
                ],
              });
              return (
                <g key={r.id} tabIndex={0} className="outline-none" onPointerEnter={() => setTip(tipFor())} onFocus={() => setTip(tipFor())} onBlur={() => setTip(null)}>
                  <rect x={0} y={i * rowH} width={width} height={rowH} fill={tip?.title === r.label ? INK.grid : "transparent"} opacity={0.5} rx={6} />
                  <text x={0} y={y0 + barH / 2} dy="0.32em" fontSize={12} fill={INK.strong}>{r.label.length > 22 ? r.label.slice(0, 21) + "…" : r.label}</text>
                  {parts.map((s, si) => {
                    const w = (s.v / max) * plotW;
                    const gap = si < parts.length - 1 ? 2 : 0;
                    const d = hBar(acc, y0, Math.max(0, w - gap), barH, si === parts.length - 1);
                    acc += w;
                    return <path key={s.key} d={d} fill={s.color} />;
                  })}
                  {r.target ? <line x1={labelW + (r.target / max) * plotW} x2={labelW + (r.target / max) * plotW} y1={y0 - 3} y2={y0 + barH + 3} stroke={INK.ref} strokeWidth={1.5} strokeDasharray="3 2" /> : null}
                  <text x={width} y={y0 + barH / 2} dy="0.32em" textAnchor="end" fontSize={12} fontWeight={600} fill={INK.strong} className="tabular-nums">{f.compact(total(r))}</text>
                </g>
              );
            })}
          </svg>
        )}
        <Tooltip tip={tip} width={width} />
      </div>
      {mode === "event" && byEvent.some((r) => r.target) ? <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><span aria-hidden className="h-3 border-l-[1.5px] border-dashed" style={{ borderColor: INK.ref }} />{t.dash.legend.target}</p> : null}
      <DataTable head={[t.dash.item, t.dash.legend.received, t.dash.legend.unpaid, t.dash.legend.open, t.dash.legend.inKind]}
        rows={src.map((r) => [r.label, f.money(Math.min(r.received, r.contracted || r.received)), f.money(Math.max(0, r.contracted - r.received)), f.money(r.proposed), f.money(r.inKind)])} />
    </div>
  );
}

/* ───────────── Cash vs in-kind (tall segmented bars) ───────────── */
export function MixBars({ mix, currency }: { mix: { signed: { cash: number; inKind: number }; open: { cash: number; inKind: number } }; currency: string }) {
  const { t } = useT();
  const f = useFormat(currency);
  const [hover, setHover] = useState<string | null>(null);
  const bars = [{ key: "signed", label: t.dash.mix.signed, ...mix.signed }, { key: "open", label: t.dash.mix.open, ...mix.open }];
  return (
    <div>
      <Legend items={[{ color: PAIR.a, label: t.dash.legend.cash }, { color: PAIR.b, label: t.dash.legend.inKind }]} />
      <div className="mt-4 space-y-4">
        {bars.map((b) => {
          const tot = b.cash + b.inKind;
          const parts = [{ k: "cash", label: t.dash.legend.cash, v: b.cash, c: PAIR.a }, { k: "inKind", label: t.dash.legend.inKind, v: b.inKind, c: PAIR.b }].filter((p) => p.v > 0);
          return (
            <div key={b.key}>
              <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className="text-ink-soft">{b.label}</span><span className="font-semibold tabular-nums">{f.money(tot)}</span></div>
              {tot === 0 ? <div className="h-7 rounded-[4px] bg-sand-deep" aria-label={`${b.label}: ${f.money(0)}`} /> : (
                <div className="relative flex h-7 gap-0.5" role="img" aria-label={`${b.label}: ${parts.map((p) => `${p.label} ${f.money(p.v)} (${f.pct(p.v / tot)})`).join(", ")}`}>
                  {parts.map((p) => {
                    const share = p.v / tot;
                    const id = b.key + p.k;
                    return (
                      <div key={p.k} tabIndex={0} onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(id)} onBlur={() => setHover(null)}
                        className={cx("relative flex items-center rounded-[4px] px-2 text-xs font-semibold text-white outline-none transition-[filter] focus-visible:ring-2 focus-visible:ring-ink/40", hover === id && "brightness-110")}
                        style={{ flexGrow: share, flexBasis: 0, background: p.c }}>
                        {share >= 0.14 ? <span className="tabular-nums">{f.pct(share)}</span> : null}
                        {hover === id ? (
                          <div role="presentation" className="pointer-events-none absolute left-0 top-8 z-10 whitespace-nowrap rounded-xl border border-line bg-white px-3 py-2 text-xs font-normal text-ink shadow-lg shadow-ink/5">
                            <span className="font-semibold tabular-nums">{f.money(p.v)}</span> <span className="text-muted">{p.label} · {f.pct(share)}</span>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <DataTable head={[t.dash.item, t.dash.legend.cash, t.dash.legend.inKind]} rows={bars.map((b) => [b.label, f.money(b.cash), f.money(b.inKind)])} />
    </div>
  );
}

/* ───────────── Outreach per week (grouped columns) ───────────── */
export function OutreachChart({ data }: { data: { week: string; sent: number; replies: number }[] }) {
  const { t } = useT();
  const f = useFormat("TND");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [idx, setIdx] = useState<number | null>(null);
  const H = 200, padL = 28, padB = 24, padT = 8;
  const plotW = Math.max(100, width - padL), plotH = H - padT - padB;
  const { top, ticks } = niceTicks(Math.max(4, ...data.map((d) => Math.max(d.sent, d.replies))), 4);
  const band = plotW / Math.max(1, data.length);
  const colW = Math.min(12, (band - 8) / 2);
  const y = (v: number) => padT + plotH - (v / top) * plotH;
  const cur = idx !== null ? data[idx] : null;
  const tip: Tip = cur && idx !== null ? {
    x: padL + idx * band + band / 2, y: padT, title: `${t.dash.week} ${f.day(cur.week)}`,
    rows: [{ color: PAIR.b, label: t.dash.legend.sent, value: String(cur.sent) }, { color: PAIR.a, label: t.dash.legend.replies, value: String(cur.replies) }],
  } : null;
  return (
    <div>
      <Legend items={[{ color: PAIR.b, label: t.dash.legend.sent }, { color: PAIR.a, label: t.dash.legend.replies }]} />
      <div ref={ref} className="relative mt-3" onPointerLeave={() => setIdx(null)}>
        <svg width={width} height={H} role="img" aria-label={`${t.dash.outreach.title}. ${t.dash.legend.sent} ${data.reduce((a, d) => a + d.sent, 0)}, ${t.dash.legend.replies} ${data.reduce((a, d) => a + d.replies, 0)}`} className="block">
          {ticks.map((v) => (
            <g key={v}>
              <line x1={padL} x2={padL + plotW} y1={y(v)} y2={y(v)} stroke={v === 0 ? INK.axis : INK.grid} strokeWidth={1} />
              <text x={padL - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.text} className="tabular-nums">{v}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx0 = padL + i * band + band / 2;
            return (
              <g key={d.week} tabIndex={0} className="outline-none" onPointerEnter={() => setIdx(i)} onFocus={() => setIdx(i)} onBlur={() => setIdx(null)}>
                <rect x={padL + i * band} y={padT} width={band} height={plotH} fill={idx === i ? INK.grid : "transparent"} opacity={0.6} />
                <path d={vBar(cx0 - colW - 1, y(0), colW, y(0) - y(d.sent))} fill={PAIR.b} />
                <path d={vBar(cx0 + 1, y(0), colW, y(0) - y(d.replies))} fill={PAIR.a} />
                {i % 2 === (data.length - 1) % 2 ? <text x={cx0} y={H - 6} textAnchor="middle" fontSize={11} fill={INK.text}>{f.day(d.week)}</text> : null}
              </g>
            );
          })}
        </svg>
        <Tooltip tip={tip} width={width} />
      </div>
      <DataTable head={[t.dash.week, t.dash.legend.sent, t.dash.legend.replies]} rows={data.map((d) => [f.day(d.week), d.sent, d.replies])} />
    </div>
  );
}

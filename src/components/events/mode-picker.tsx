"use client";
import { useTransition } from "react";
import { Hand, Handshake, Bot } from "lucide-react";
import { useT } from "@/i18n/client";
import { setNegotiationMode } from "@/app/actions/events";
import { cx } from "@/lib/util";

type Mode = "manual" | "hybrid" | "autopilot";
export function ModePicker({ eventId, mode }: { eventId: string; mode: Mode }) {
  const { t } = useT();
  const [pending, start] = useTransition();
  const opts: { k: Mode; icon: typeof Hand; label: string; sub: string }[] = [
    { k: "manual", icon: Hand, label: t.modes.manual, sub: t.modes.manualSub },
    { k: "hybrid", icon: Handshake, label: t.modes.hybrid, sub: t.modes.hybridSub },
    { k: "autopilot", icon: Bot, label: t.modes.autopilot, sub: t.modes.autopilotSub },
  ];
  return (
    <div role="radiogroup" aria-label={t.modes.title} className="space-y-2">
      {opts.map(({ k, icon: Icon, label, sub }) => (
        <button key={k} role="radio" aria-checked={mode === k} disabled={pending} onClick={() => start(() => setNegotiationMode(eventId, k))}
          className={cx("flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition", mode === k ? "border-ember bg-ember-soft/50" : "border-line bg-white hover:border-ink-soft")}>
          <Icon className={cx("mt-0.5 size-5 shrink-0", mode === k ? "text-ember" : "text-muted")} />
          <span><span className="block text-sm font-semibold">{label}</span><span className="block text-xs text-muted">{sub}</span></span>
        </button>
      ))}
    </div>
  );
}

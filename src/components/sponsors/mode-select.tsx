"use client";
import { useTransition } from "react";
import { Bot, Hand, Handshake } from "lucide-react";
import { useT } from "@/i18n/client";
import { setSponsorMode } from "@/app/actions/sponsors";

export function SponsorModeSelect({ eventId, prospectId, override, eventMode }: { eventId: string; prospectId: string; override: string | null; eventMode: string }) {
  const { t } = useT();
  const [pending, start] = useTransition();
  const effective = override ?? eventMode;
  const Icon = effective === "autopilot" ? Bot : effective === "manual" ? Hand : Handshake;
  const label = (m: string) => t.modes[m as "manual" | "hybrid" | "autopilot"];
  return (
    <label className="inline-flex items-center gap-2 rounded-full bg-paper py-1 pr-2 pl-3 text-sm ring-1 ring-line">
      <Icon className="size-4 text-ember" aria-hidden />
      <span className="sr-only">{t.sponsor.mode}</span>
      <select className="bg-transparent font-semibold outline-none" disabled={pending} value={override ?? "inherit"} onChange={(e) => start(() => setSponsorMode(eventId, prospectId, e.target.value))}>
        <option value="inherit">{t.sponsor.inherit} ({label(eventMode)})</option>
        <option value="manual">{t.modes.manual}</option>
        <option value="hybrid">{t.modes.hybrid}</option>
        <option value="autopilot">{t.modes.autopilot}</option>
      </select>
    </label>
  );
}

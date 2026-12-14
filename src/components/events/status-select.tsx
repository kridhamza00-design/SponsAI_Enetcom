"use client";
import { useTransition } from "react";
import { setEventStatus } from "@/app/actions/events";
import { useT } from "@/i18n/client";

export function StatusSelect({ id, status }: { id: string; status: "draft" | "active" | "negotiation" | "closed" }) {
  const { t } = useT();
  const [pending, start] = useTransition();
  return (
    <select aria-label={t.events.setStatus} disabled={pending} value={status} onChange={(e) => start(() => setEventStatus(id, e.target.value as typeof status))}
      className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold">
      {Object.entries(t.events.status).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}

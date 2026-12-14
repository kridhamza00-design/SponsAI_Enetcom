import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Globe } from "lucide-react";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { getSponsor } from "@/lib/sponsors";
import { SPONSOR_LANES } from "@/domain/pipeline";
import { EventTabs } from "@/components/events/tabs";
import { SponsorModeSelect } from "@/components/sponsors/mode-select";
import { Alert } from "@/components/ui/bits";
import { cx } from "@/lib/util";

export default async function SponsorLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const { ctx, t } = await appContext();
  const ev = await getEvent(ctx, id);
  const sp = await getSponsor(ctx, id, pid);
  if (!sp.isSponsor && sp.p.stage !== "lost") redirect(`/events/${id}/prospection/${pid}`);
  const laneIdx = SPONSOR_LANES.findIndex((l) => (l.stages as readonly string[]).includes(sp.p.stage));
  const base = `/events/${id}/sponsors/${pid}`;
  return (
    <div>
      <Link href={`/events/${id}/sponsors`} className="link no-print inline-flex items-center gap-1 text-sm"><ArrowLeft className="size-4" />{t.events.tabs.sponsors}</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="h-display text-4xl">{sp.co.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted">
            <span>{sp.co.sector}{sp.co.city ? ` · ${sp.co.city}` : ""}</span>
            {sp.co.website ? <a className="link inline-flex items-center gap-1" href={sp.co.website} target="_blank" rel="noreferrer"><Globe className="size-3.5" />{sp.co.domain}</a> : null}
          </p>
        </div>
        <SponsorModeSelect eventId={id} prospectId={pid} override={sp.p.modeOverride} eventMode={ev.negotiationMode} />
      </div>
      <ol className="mt-5 grid grid-cols-4 gap-2" aria-label="Progress">
        {SPONSOR_LANES.map((l, i) => (
          <li key={l.key} aria-current={i === laneIdx ? "step" : undefined}>
            <div className={cx("h-1.5 rounded-full", i < laneIdx ? "bg-ink" : i === laneIdx ? "bg-ember" : "bg-sand-deep")} />
            <p className={cx("mt-1.5 text-xs", i === laneIdx ? "font-semibold text-ink" : "text-muted")}>{t.sponsor.lanes[l.key]}</p>
          </li>
        ))}
      </ol>
      {sp.p.stage === "lost" ? <div className="mt-4"><Alert tone="blush">{t.outreach.lost}{sp.p.lostReason ? ` : ${sp.p.lostReason}` : ""}</Alert></div> : null}
      <div className="mt-5 mb-6 border-b border-line">
        <EventTabs base={base} tabs={[
          { href: "", label: t.sponsor.tabs.summary },
          { href: "/conversation", label: t.sponsor.tabs.conversation, count: sp.sent.length },
          { href: "/dossier", label: t.sponsor.tabs.dossier },
          { href: "/deal", label: t.sponsor.tabs.deal },
        ]} />
      </div>
      {children}
    </div>
  );
}

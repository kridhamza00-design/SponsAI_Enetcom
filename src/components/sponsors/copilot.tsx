"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Compass, Loader2, PenLine } from "lucide-react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { Alert } from "@/components/ui/bits";
import { copilotAction, applyCopilotReply } from "@/app/actions/sponsors";

type Out = { summary: string; suggestedReply: string; concessions: { text: string; impact: string }[]; warnings: string[] };

export function Copilot({ eventId, prospectId }: { eventId: string; prospectId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [out, setOut] = useState<Out | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [using, startUse] = useTransition();
  return (
    <div>
      <p className="text-sm text-muted">{t.sponsor.copilotEmpty}</p>
      <button type="button" className="btn btn-ghost btn-sm mt-3" disabled={pending}
        onClick={() => start(async () => { setErr(null); const r = await copilotAction(eventId, prospectId); if ("error" in r && r.error) setErr(r.error); else if ("data" in r && r.data) setOut(r.data); })}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Compass className="size-4" />}{t.prospect.askCopilot}
      </button>
      {err ? <div className="mt-3"><Alert tone="ember">{tk(t, err)}</Alert></div> : null}
      {out ? (
        <div className="mt-4 space-y-4 text-sm">
          <p className="text-ink-soft">{out.summary}</p>
          {out.warnings.length ? <Alert tone="butter"><ul className="list-disc pl-4">{out.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></Alert> : null}
          {out.concessions.length ? (
            <div><h4 className="mb-1 font-semibold">{t.prospect.concessions}</h4>
              <ul className="space-y-1.5">{out.concessions.map((c, i) => <li key={i} className="rounded-xl bg-sand p-2.5"><p>{c.text}</p><p className="text-xs text-muted">{c.impact}</p></li>)}</ul>
            </div>
          ) : null}
          <div className="rounded-xl bg-sand p-3"><p className="whitespace-pre-wrap">{out.suggestedReply}</p></div>
          <button type="button" className="btn btn-dark btn-sm" disabled={using}
            onClick={() => startUse(async () => { await applyCopilotReply(eventId, prospectId, out.suggestedReply); router.refresh(); })}>
            {using ? <Loader2 className="size-4 animate-spin" /> : <PenLine className="size-4" />}{t.prospect.useReply}
          </button>
        </div>
      ) : null}
    </div>
  );
}

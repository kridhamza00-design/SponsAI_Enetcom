"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Inbox, Loader2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { logReply } from "@/app/actions/outreach";

/** Records a reply by hand (or from demo presets) until a Gmail mailbox syncs replies automatically. */
export function ReplyLogger({ eventId, prospectId, demo }: { eventId: string; prospectId: string; demo: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const presets = t.outreach.presets;
  return (
    <div className="space-y-3">
      {demo ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>{t.outreach.demoInbox}</span>
          {(Object.keys(presets) as (keyof typeof presets)[]).map((k) => (
            <button key={k} type="button" className="chip bg-sand-deep text-ink-soft hover:bg-ink hover:text-paper" onClick={() => setText(presets[k].text)}>{presets[k].label}</button>
          ))}
        </div>
      ) : null}
      <textarea className="input min-h-28" placeholder={t.prospect.replyPlaceholder} value={text} onChange={(e) => setText(e.target.value)} aria-label={t.prospect.logReply} />
      <button type="button" className="btn btn-dark btn-sm" disabled={pending || text.trim().length < 2}
        onClick={() => start(async () => { await logReply(eventId, prospectId, text); setText(""); router.refresh(); })}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Inbox className="size-4" />}{t.prospect.logReply}
      </button>
    </div>
  );
}

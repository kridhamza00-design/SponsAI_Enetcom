"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Send, Save, Sparkles, Loader2, ShieldCheck } from "lucide-react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { Alert } from "@/components/ui/bits";
import { saveDraft, approveMessage, sendMessage } from "@/app/actions/outreach";

export type DraftView = { id: string; toEmail: string | null; subject: string | null; body: string; revision: number; approved: boolean; sentByAi?: boolean; escalationReason?: string | null };

/** Edit → approve this exact version → send. Any edit voids approval (server enforces it too). */
export function Composer({ eventId, draft, onRegenerate, regenerateLabel, demoOutbox }: {
  eventId: string; draft: DraftView; onRegenerate?: () => Promise<{ error?: string }>; regenerateLabel?: string; demoOutbox: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [to, setTo] = useState(draft.toEmail ?? "");
  const [subject, setSubject] = useState(draft.subject ?? "");
  const [body, setBody] = useState(draft.body);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const dirty = to !== (draft.toEmail ?? "") || subject !== (draft.subject ?? "") || body !== draft.body;

  const run = (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setErrors([]);
    start(async () => {
      const r = (await fn()) as { error?: string | string[] } | undefined;
      if (r?.error) setErrors(Array.isArray(r.error) ? r.error : [r.error]);
      setBusy(null); router.refresh();
    });
  };
  const fd = () => { const f = new FormData(); f.set("toEmail", to); f.set("subject", subject); f.set("body", body); return f; };
  const spin = (k: string) => (busy === k ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null);

  return (
    <div className="space-y-3">
      <label className="block"><span className="label">{t.prospect.to}</span><input className="input" type="email" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <label className="block"><span className="label">{t.prospect.subject}</span><input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
      <label className="block"><span className="label">{t.prospect.body}</span><textarea className="input min-h-64 font-[inherit] leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} /></label>
      {draft.escalationReason ? <Alert tone="butter">{t.modes.escalated} : {draft.escalationReason}</Alert> : null}
      {errors.length ? <Alert tone="ember">{errors.map((e) => tk(t, e)).join(" ")}</Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        {onRegenerate ? <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run("regen", onRegenerate)}>{spin("regen") ?? <Sparkles className="size-4" />}{regenerateLabel ?? t.common.regenerate}</button> : null}
        <span className="flex-1" />
        {dirty ? (
          <button type="button" className="btn btn-dark btn-sm" disabled={!!busy || !body.trim()} onClick={() => run("save", () => saveDraft(eventId, draft.id, fd()))}>{spin("save") ?? <Save className="size-4" />}{t.common.save}</button>
        ) : draft.approved ? (
          <>
            <span className="chip bg-sage-soft text-sage"><ShieldCheck className="size-3.5" />{t.prospect.approvedVersion} · v{draft.revision}</span>
            <button type="button" className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => run("send", () => sendMessage(eventId, draft.id))}>{spin("send") ?? <Send className="size-4" />}{t.common.send}</button>
          </>
        ) : (
          <button type="button" className="btn btn-dark btn-sm" disabled={!!busy || !to || !body.trim()} onClick={() => run("approve", () => approveMessage(eventId, draft.id))}>{spin("approve") ?? <Check className="size-4" />}{t.common.approve} · v{draft.revision}</button>
        )}
      </div>
      <p className="text-xs text-muted">{dirty ? t.prospect.modified : t.prospect.approveHint}{demoOutbox ? ` ${t.prospect.sendHint}` : ""}</p>
    </div>
  );
}

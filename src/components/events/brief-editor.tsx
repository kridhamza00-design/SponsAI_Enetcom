"use client";
import { useState, useTransition } from "react";
import { Sparkles, Check, Loader2, Pencil } from "lucide-react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { Alert, Chip, Field } from "@/components/ui/bits";
import { generateEventBrief, saveBrief } from "@/app/actions/events";
import type { EventBrief } from "@/db/schema";

const LISTS = ["valueProps", "idealPartners", "negotiationLimits", "openPoints"] as const;

export function BriefEditor({ eventId, brief, version, confirmed }: { eventId: string; brief: EventBrief | null; version: number; confirmed: boolean }) {
  const { t } = useT();
  const [draft, setDraft] = useState<EventBrief | null>(brief);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ember" | "sage"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const label = { valueProps: t.brief.valueProps, idealPartners: t.brief.idealPartners, negotiationLimits: t.brief.limits, openPoints: t.brief.openPoints };

  const gen = () => start(async () => {
    setMsg(null);
    const r = await generateEventBrief(eventId);
    if (r.error) setMsg({ tone: "ember", text: tk(t, r.error) });
    else { if (r.packages) setMsg({ tone: "sage", text: `${r.packages} ${t.brief.packagesCreated}` }); location.reload(); }
  });
  const save = (confirm: boolean) => start(async () => { if (draft) { await saveBrief(eventId, draft, confirm); setEditing(false); } });

  return (
    <section className="card p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="h-display text-2xl">{t.brief.title}</h2>
            {brief ? <Chip tone={confirmed ? "sage" : "butter"}>{confirmed ? t.brief.confirmed : t.common.draft} · {t.brief.version} {version}</Chip> : null}
          </div>
          <p className="mt-1 text-sm text-muted">{t.brief.sub}</p>
        </div>
        <div className="flex gap-2">
          {brief && !editing ? <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}><Pencil className="size-3.5" />{t.common.edit}</button> : null}
          <button className="btn btn-ghost btn-sm" disabled={pending} onClick={gen}>{pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4 text-ember" />}{brief ? t.common.regenerate : t.common.generate}</button>
        </div>
      </div>
      {msg ? <div className="mb-4"><Alert tone={msg.tone}>{msg.text}</Alert></div> : null}
      {!draft ? <p className="rounded-2xl bg-sand px-4 py-6 text-center text-sm text-muted">{t.brief.empty}</p> : editing ? (
        <div className="space-y-4">
          <Field label={t.brief.pitch}><textarea className="input" value={draft.pitch} onChange={(e) => setDraft({ ...draft, pitch: e.target.value })} /></Field>
          <Field label={t.brief.audienceValue}><textarea className="input" value={draft.audienceValue} onChange={(e) => setDraft({ ...draft, audienceValue: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {LISTS.map((k) => (
              <Field key={k} label={label[k]}><textarea className="input" value={draft[k].join("\n")} onChange={(e) => setDraft({ ...draft, [k]: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) })} /></Field>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => { setDraft(brief); setEditing(false); }}>{t.common.cancel}</button>
            <button className="btn btn-dark" disabled={pending} onClick={() => save(false)}>{t.common.save}</button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <p className="h-display text-xl leading-snug">{draft.pitch}</p>
          <p className="text-sm text-ink-soft">{draft.audienceValue}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {LISTS.filter((k) => draft[k].length).map((k) => (
              <div key={k}>
                <p className="eyebrow mb-2">{label[k]}</p>
                <ul className="space-y-1.5 text-sm">{draft[k].map((x) => <li key={x} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-ember" />{x}</li>)}</ul>
              </div>
            ))}
          </div>
          {!confirmed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-butter-soft/60 px-4 py-3">
              <p className="text-sm text-ink-soft">{t.brief.needsConfirm}</p>
              <button className="btn btn-primary btn-sm" disabled={pending} onClick={() => save(true)}><Check className="size-4" />{t.brief.confirm}</button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

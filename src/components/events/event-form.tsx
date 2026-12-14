"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import { Field } from "@/components/ui/bits";
import { Submit } from "@/components/ui/submit";
import type { PastSponsor } from "@/db/schema";
import { cx } from "@/lib/util";

export type EventFormValues = {
  name?: string; type?: string; description?: string | null; startsOn?: string | null; endsOn?: string | null; city?: string | null; venue?: string | null;
  format?: string; website?: string | null; audienceSize?: number | null; audienceDescription?: string | null; audienceTags?: string[];
  budget?: string | null; targetAmount?: string | null; excludedSectors?: string[]; constraints?: string | null; pastSponsors?: PastSponsor[];
};

export function EventForm({ action, initial, submitLabel }: { action: (f: FormData) => Promise<void>; initial: EventFormValues; submitLabel: string }) {
  const { t } = useT();
  const [step, setStep] = useState(0);
  const [past, setPast] = useState<PastSponsor[]>(initial.pastSponsors ?? []);
  const steps = [...t.events.steps, t.dna.pastSponsorsTitle];
  const show = (i: number) => cx("grid gap-4 sm:grid-cols-2", step !== i && "hidden");
  return (
    <form action={action} className="card p-6 sm:p-8" onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && step < steps.length - 1) e.preventDefault(); }}>
      <ol className="mb-8 flex flex-wrap gap-2">
        {steps.map((l, i) => (
          <li key={l}><button type="button" onClick={() => setStep(i)} className={cx("chip px-3 py-1.5 text-xs", i === step ? "bg-ink text-paper" : i < step ? "bg-sage-soft text-sage" : "bg-sand-deep text-muted")}>{i < step ? <Check className="size-3" /> : `${i + 1}.`} {l}</button></li>
        ))}
      </ol>

      <div className={show(0)}>
        <Field label={t.events.name} className="sm:col-span-2"><input className="input" name="name" required minLength={2} defaultValue={initial.name} /></Field>
        <Field label={t.events.type}>
          <select className="input" name="type" defaultValue={initial.type ?? "conference"}>{Object.entries(t.events.types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label={t.events.format}>
          <select className="input" name="format" defaultValue={initial.format ?? "in_person"}>{Object.entries(t.events.formats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label={t.events.startsOn}><input className="input" type="date" name="startsOn" defaultValue={initial.startsOn ?? ""} /></Field>
        <Field label={t.events.endsOn}><input className="input" type="date" name="endsOn" defaultValue={initial.endsOn ?? ""} /></Field>
        <Field label={t.events.city}><input className="input" name="city" defaultValue={initial.city ?? ""} /></Field>
        <Field label={t.events.venue}><input className="input" name="venue" defaultValue={initial.venue ?? ""} /></Field>
        <Field label={t.events.description} className="sm:col-span-2"><textarea className="input" name="description" defaultValue={initial.description ?? ""} /></Field>
        <Field label={t.events.website} className="sm:col-span-2"><input className="input" name="website" placeholder="https://" defaultValue={initial.website ?? ""} /></Field>
      </div>

      <div className={show(1)}>
        <Field label={t.events.audienceSize}><input className="input" name="audienceSize" inputMode="numeric" defaultValue={initial.audienceSize ?? ""} /></Field>
        <Field label={t.events.audienceTags}><input className="input" name="audienceTags" placeholder="étudiants, tech, familles" defaultValue={(initial.audienceTags ?? []).join(", ")} /></Field>
        <Field label={t.events.audienceDescription} className="sm:col-span-2"><textarea className="input" name="audienceDescription" defaultValue={initial.audienceDescription ?? ""} /></Field>
      </div>

      <div className={show(2)}>
        <Field label={`${t.events.budget} (TND)`}><input className="input" name="budget" inputMode="decimal" defaultValue={initial.budget ?? ""} /></Field>
        <Field label={`${t.events.targetAmount} (TND)`}><input className="input" name="targetAmount" inputMode="decimal" defaultValue={initial.targetAmount ?? ""} /></Field>
        <Field label={t.events.excluded} className="sm:col-span-2"><input className="input" name="excludedSectors" placeholder="Tabac, Alcool" defaultValue={(initial.excludedSectors ?? []).join(", ")} /></Field>
        <Field label={t.events.constraints} className="sm:col-span-2"><textarea className="input" name="constraints" defaultValue={initial.constraints ?? ""} /></Field>
      </div>

      <div className={cx("space-y-3", step !== 3 && "hidden")}>
        <p className="text-sm text-muted">{t.dna.pastSponsorsSub}</p>
        <input type="hidden" name="pastSponsors" value={JSON.stringify(past)} />
        {past.map((p, i) => (
          <div key={i} className="grid gap-2 rounded-2xl bg-sand p-3 sm:grid-cols-[1.4fr_.6fr_1.4fr_1fr_auto]">
            <input className="input" aria-label={t.dna.sponsorName} placeholder={t.dna.sponsorName} value={p.name} onChange={(e) => setPast(past.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <input className="input" aria-label={t.dna.sponsorYear} placeholder={t.dna.sponsorYear} value={p.year ?? ""} onChange={(e) => setPast(past.map((x, j) => (j === i ? { ...x, year: Number(e.target.value) || undefined } : x)))} />
            <input className="input" aria-label={t.dna.sponsorSupport} placeholder={t.dna.sponsorSupport} value={p.support ?? ""} onChange={(e) => setPast(past.map((x, j) => (j === i ? { ...x, support: e.target.value } : x)))} />
            <input className="input" aria-label={t.dna.sponsorAmount} placeholder={t.dna.sponsorAmount} value={p.amount ?? ""} onChange={(e) => setPast(past.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
            <button type="button" className="btn btn-ghost btn-sm" aria-label={t.common.delete} onClick={() => setPast(past.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPast([...past, { name: "" }])}><Plus className="size-4" />{t.dna.addSponsor}</button>
      </div>

      <div className="mt-8 flex items-center justify-between border-t border-line pt-5">
        <button type="button" className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft className="size-4" />{t.common.back}</button>
        {step < steps.length - 1
          ? <button type="button" className="btn btn-dark" onClick={() => setStep(step + 1)}>{t.dna.next}<ArrowRight className="size-4" /></button>
          : <Submit>{submitLabel}</Submit>}
      </div>
    </form>
  );
}

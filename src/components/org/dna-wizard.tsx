"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus, Sparkles, Trash2, Loader2, ArrowLeft, ArrowRight } from "lucide-react";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/lookup";
import { Field, Alert, Chip } from "@/components/ui/bits";
import { saveDna, generateDnaSummary, confirmDna } from "@/app/actions/org";
import type { OrgDna, DnaSummary, PastSponsor } from "@/db/schema";
import { cx } from "@/lib/util";

type Props = { orgName: string; dna: OrgDna; summary: DnaSummary | null; status: "draft" | "confirmed"; redirectTo?: string; startStep?: number };

export function DnaWizard({ orgName: initialName, dna: initial, summary: initialSummary, status, redirectTo, startStep = 0 }: Props) {
  const { t } = useT();
  const router = useRouter();
  const [step, setStep] = useState(startStep);
  const [dna, setDna] = useState<OrgDna>({ pastSponsorList: [], partnerTypes: [], excludedSectors: [], ...initial });
  const [orgName, setOrgName] = useState(initialName);
  // Raw text of the comma-separated field, so typing "Tabac, " keeps the comma and space.
  const [excludedText, setExcludedText] = useState((initial.excludedSectors ?? []).join(", "));
  const [summary, setSummary] = useState<DnaSummary | null>(initialSummary);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = useRef(false);

  // Autosave 800 ms after the last edit.
  useEffect(() => {
    if (!dirty.current) return;
    const id = setTimeout(async () => { await saveDna(dna, orgName); setSaved(true); }, 800);
    return () => clearTimeout(id);
  }, [dna, orgName]);

  const set = <K extends keyof OrgDna>(k: K, v: OrgDna[K]) => { dirty.current = true; setSaved(false); setDna((d) => ({ ...d, [k]: v })); };
  const text = (k: keyof OrgDna, label: string, opts: { area?: boolean; placeholder?: string } = {}) => (
    <Field label={label}>
      {opts.area
        ? <textarea className="input" value={(dna[k] as string) ?? ""} placeholder={opts.placeholder} onChange={(e) => set(k, e.target.value as never)} />
        : <input className="input" value={(dna[k] as string) ?? ""} placeholder={opts.placeholder} onChange={(e) => set(k, e.target.value as never)} />}
    </Field>
  );

  const sponsors = dna.pastSponsorList ?? [];
  const setSponsor = (i: number, patch: Partial<PastSponsor>) => set("pastSponsorList", sponsors.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const steps = t.dna.steps;

  const goNext = () => start(async () => {
    await saveDna(dna, orgName);
    if (step === steps.length - 2) {
      setError(null);
      const res = await generateDnaSummary();
      if (res.error) setError(res.error); else if (res.summary) setSummary(res.summary);
    }
    setStep((s) => Math.min(steps.length - 1, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  const confirm = () => start(async () => {
    if (!summary) return;
    await confirmDna(summary);
    router.push(redirectTo ?? "/dashboard");
    router.refresh();
  });

  const list = (k: "strengths" | "tags" | "openQuestions") => summary?.[k].join("\n") ?? "";
  const setList = (k: "strengths" | "tags" | "openQuestions", v: string) => summary && setSummary({ ...summary, [k]: v.split("\n").map((x) => x.trim()).filter(Boolean) });

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <ol className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-1">
        {steps.map((label, i) => (
          <li key={label}>
            <button type="button" onClick={() => setStep(i)} disabled={i === steps.length - 1 && !summary}
              className={cx("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm whitespace-nowrap transition disabled:opacity-40",
                i === step ? "bg-ink text-paper" : "text-ink-soft hover:bg-sand-deep")}>
              <span className={cx("grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold", i < step ? "bg-sage text-white" : i === step ? "bg-ember text-white" : "bg-sand-deep text-muted")}>
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="card p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between">
          <p className="eyebrow">{t.dna.stepOf} {step + 1} / {steps.length} · {steps[step]}</p>
          <span className={cx("text-xs text-muted transition", saved ? "opacity-100" : "opacity-0")}><Check className="mr-1 inline size-3" />{t.dna.saved}</span>
        </div>

        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.auth.orgName} className="sm:col-span-2"><input className="input" value={orgName} onChange={(e) => { dirty.current = true; setOrgName(e.target.value); }} /></Field>
            <Field label={t.dna.orgType}>
              <select className="input" value={dna.orgType ?? ""} onChange={(e) => set("orgType", e.target.value)}>
                <option value="">—</option>
                {Object.entries(t.dna.orgTypes).map(([k, v]) => <option key={k} value={v}>{v}</option>)}
              </select>
            </Field>
            {text("sector", t.dna.sector)}
            {text("city", t.dna.city)}
            {text("territory", t.dna.territory)}
            {text("foundedYear", t.dna.foundedYear)}
            {text("teamSize", t.dna.teamSize)}
            <div className="sm:col-span-2">{text("website", t.dna.website, { placeholder: "https://" })}</div>
          </div>
        )}
        {step === 1 && (
          <div className="grid gap-4">
            {text("mission", t.dna.mission, { area: true })}
            {text("values", t.dna.values, { area: true })}
            <Field label={t.dna.excluded}>
              <input className="input" value={excludedText} onChange={(e) => { setExcludedText(e.target.value); set("excludedSectors", e.target.value.split(",").map((x) => x.trim()).filter(Boolean)); }} />
            </Field>
          </div>
        )}
        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{text("audience", t.dna.audience, { area: true })}</div>
            {text("audienceSize", t.dna.audienceSize)}
            {text("reach", t.dna.reach)}
            <div className="sm:col-span-2">{text("channels", t.dna.channels)}</div>
          </div>
        )}
        {step === 3 && (
          <div className="grid gap-4">
            {text("resources", t.dna.resources, { area: true })}
            {text("experience", t.dna.experience, { area: true })}
            {text("budgetRange", t.dna.budgetRange)}
          </div>
        )}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h3 className="h-display text-xl">{t.dna.pastSponsorsTitle}</h3>
              <p className="mt-1 text-sm text-muted">{t.dna.pastSponsorsSub}</p>
            </div>
            <div className="space-y-3">
              {sponsors.map((p, i) => (
                <div key={i} className="grid gap-2 rounded-2xl bg-sand p-3 sm:grid-cols-[1.3fr_1.3fr_.6fr_1.2fr_.9fr_auto]">
                  <input className="input" aria-label={t.dna.sponsorName} placeholder={t.dna.sponsorName} value={p.name} onChange={(e) => setSponsor(i, { name: e.target.value })} />
                  <input className="input" aria-label={t.dna.sponsorEvent} placeholder={t.dna.sponsorEvent} value={p.event ?? ""} onChange={(e) => setSponsor(i, { event: e.target.value })} />
                  <input className="input" aria-label={t.dna.sponsorYear} placeholder={t.dna.sponsorYear} inputMode="numeric" value={p.year ?? ""} onChange={(e) => setSponsor(i, { year: Number(e.target.value) || undefined })} />
                  <input className="input" aria-label={t.dna.sponsorSupport} placeholder={t.dna.sponsorSupport} value={p.support ?? ""} onChange={(e) => setSponsor(i, { support: e.target.value })} />
                  <input className="input" aria-label={t.dna.sponsorAmount} placeholder={t.dna.sponsorAmount} value={p.amount ?? ""} onChange={(e) => setSponsor(i, { amount: e.target.value })} />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => set("pastSponsorList", sponsors.filter((_, j) => j !== i))} aria-label={t.common.delete}><Trash2 className="size-4" /></button>
                </div>
              ))}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => set("pastSponsorList", [...sponsors, { name: "" }])}><Plus className="size-4" />{t.dna.addSponsor}</button>
            </div>
            <fieldset>
              <legend className="label">{t.dna.partnerTypes}</legend>
              <div className="flex flex-wrap gap-2">
                {Object.entries(t.dna.partnerTypeOptions).map(([k, v]) => {
                  const on = (dna.partnerTypes ?? []).includes(k);
                  return (
                    <button type="button" key={k} aria-pressed={on} onClick={() => set("partnerTypes", on ? (dna.partnerTypes ?? []).filter((x) => x !== k) : [...(dna.partnerTypes ?? []), k])}
                      className={cx("rounded-full border px-3 py-1.5 text-sm transition", on ? "border-ember bg-ember-soft text-ember-deep" : "border-line bg-white text-ink-soft hover:border-ink-soft")}>
                      {on ? <Check className="mr-1 inline size-3.5" /> : null}{v}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            {text("objectives", t.dna.objectives, { area: true })}
          </div>
        )}
        {step === 5 && (
          <div className="space-y-5">
            {error ? <Alert>{tk(t, error)}</Alert> : null}
            {pending && !summary ? <p className="flex items-center gap-2 text-muted"><Loader2 className="size-4 animate-spin" />{t.common.generating}</p> : null}
            {summary ? (
              <>
                <div className="flex items-center gap-3"><Sparkles className="size-5 text-ember" /><h3 className="h-display text-xl">{t.dna.summaryTitle}</h3>
                  <Chip tone={status === "confirmed" ? "sage" : "butter"}>{status === "confirmed" ? t.dna.confirmed : t.dna.draftState}</Chip></div>
                <p className="text-sm text-muted">{t.dna.summaryHint}</p>
                <Field label={t.brief.pitch}><textarea className="input min-h-32" value={summary.summary} onChange={(e) => setSummary({ ...summary, summary: e.target.value })} /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t.dna.strengths}><textarea className="input" value={list("strengths")} onChange={(e) => setList("strengths", e.target.value)} /></Field>
                  <Field label={t.dna.tags}><textarea className="input" value={list("tags")} onChange={(e) => setList("tags", e.target.value)} /></Field>
                </div>
                {summary.openQuestions.length ? (
                  <div className="rounded-2xl bg-butter-soft/60 p-4">
                    <p className="eyebrow mb-2 text-butter">{t.dna.openQuestions}</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">{summary.openQuestions.map((q) => <li key={q}>{q}</li>)}</ul>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        )}

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
          <button type="button" className="btn btn-ghost" disabled={step === 0 || pending} onClick={() => setStep((s) => Math.max(0, s - 1))}><ArrowLeft className="size-4" />{t.common.back}</button>
          {step < steps.length - 1 ? (
            <button type="button" className="btn btn-primary" disabled={pending} onClick={goNext}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : step === steps.length - 2 ? <Sparkles className="size-4" /> : null}
              {step === steps.length - 2 ? t.dna.generateSummary : t.dna.next}{step < steps.length - 2 ? <ArrowRight className="size-4" /> : null}
            </button>
          ) : (
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost" disabled={pending} onClick={() => start(async () => { const r = await generateDnaSummary(); if (r.summary) setSummary(r.summary); })}>{t.common.regenerate}</button>
              <button type="button" className="btn btn-primary" disabled={pending || !summary} onClick={confirm}><Check className="size-4" />{t.dna.confirm}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

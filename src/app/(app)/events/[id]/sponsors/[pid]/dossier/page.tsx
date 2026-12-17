import Link from "next/link";
import { Sparkles, Check, Send, Link2, Lock } from "lucide-react";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { getSponsor } from "@/lib/sponsors";
import { ActionButton } from "@/components/ui/action-button";
import { Submit } from "@/components/ui/submit";
import { Alert, Chip } from "@/components/ui/bits";
import { generateDossierAction, saveDossier, approveDossier, prepareDossierEmail, revokeShareLink } from "@/app/actions/sponsors";
import { cx, formatDate, formatMoney } from "@/lib/util";

export default async function DossierPage({ params, searchParams }: { params: Promise<{ id: string; pid: string }>; searchParams: Promise<{ v?: string }> }) {
  const { id, pid } = await params;
  const { v } = await searchParams;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const sp = await getSponsor(ctx, id, pid);
  const base = `/events/${id}/sponsors/${pid}`;
  const qualOk = sp.quals.some((q) => q.confirmedAt);
  const dv = sp.dossiers.find((d) => String(d.version) === v) ?? sp.dossiers[0];
  const gen = async () => { "use server"; return generateDossierAction(id, pid); };
  const links = dv ? sp.links.filter((l) => l.dossierVersionId === dv.id) : [];
  const now = new Date();
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";

  if (!qualOk) {
    return (
      <div className="card flex flex-wrap items-center gap-4 p-6">
        <Lock className="size-6 text-muted" aria-hidden />
        <p className="flex-1 text-sm text-ink-soft">{t.prospect.dossierLocked}</p>
        <Link href={base} className="btn btn-dark btn-sm">{t.prospect.qualification}</Link>
      </div>
    );
  }
  if (!dv) {
    return (
      <div className="card p-6">
        <p className="mb-3 text-sm text-ink-soft">{t.sponsor.noDossier}</p>
        <ActionButton action={gen} className="btn btn-primary btn-sm" icon={<Sparkles className="size-4" />}>{t.prospect.generateDossier}</ActionButton>
      </div>
    );
  }
  const c = dv.content;
  const draft = dv.status === "draft";
  const prepare = async () => { "use server"; return prepareDossierEmail(id, dv.id); };

  return (
    <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <section className="card p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Chip tone={dv.status === "sent" ? "sage" : dv.status === "approved" ? "sky" : "butter"}>{t.sponsor.dossierStatus[dv.status]}</Chip>
          <span className="text-sm text-muted">v{dv.version} · {formatDate(dv.createdAt, locale)}</span>
        </div>
        {dv.needsReview ? <div className="mb-4"><Alert tone="butter">{t.prospect.needsReview}</Alert></div> : null}
        {draft ? (
          <form action={saveDossier.bind(null, id, dv.id)} className="space-y-3" key={dv.contentHash}>
            <label className="block"><span className="label">{t.sponsor.d.title}</span><input className="input" name="title" defaultValue={c.title} required /></label>
            {(["intro", "whyYou", "audience"] as const).map((k) => <label key={k} className="block"><span className="label">{t.sponsor.d[k]}</span><textarea className="input min-h-24" name={k} defaultValue={c[k]} /></label>)}
            <Options c={c} currency={ev.currency} locale={locale} t={t} />
            {(["mutualBenefits", "activation", "limits", "questions"] as const).map((k) => <label key={k} className="block"><span className="label">{t.sponsor.d[k]} <span className="font-normal text-muted">({t.sponsor.onePerLine})</span></span><textarea className="input min-h-24" name={k} defaultValue={c[k].join("\n")} /></label>)}
            <label className="block"><span className="label">{t.sponsor.d.nextSteps}</span><textarea className="input min-h-20" name="nextSteps" defaultValue={c.nextSteps} /></label>
            <Submit className="btn btn-dark btn-sm">{t.common.save}</Submit>
          </form>
        ) : (
          <article className="max-w-[68ch] space-y-4">
            <h3 className="h-display text-3xl">{c.title}</h3>
            <p className="leading-relaxed">{c.intro}</p>
            <div><h4 className="font-semibold">{t.sponsor.d.whyYou}</h4><p className="text-ink-soft">{c.whyYou}</p></div>
            <div><h4 className="font-semibold">{t.sponsor.d.audience}</h4><p className="text-ink-soft">{c.audience}</p></div>
            <Options c={c} currency={ev.currency} locale={locale} t={t} />
            {(["mutualBenefits", "activation", "limits", "questions"] as const).map((k) => c[k].length ? <div key={k}><h4 className="font-semibold">{t.sponsor.d[k]}</h4><ul className="list-disc pl-5 text-ink-soft">{c[k].map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null)}
            <div><h4 className="font-semibold">{t.sponsor.d.nextSteps}</h4><p className="text-ink-soft">{c.nextSteps}</p></div>
            <p className="text-xs text-muted">{t.prospect.immutable}</p>
          </article>
        )}
      </section>

      <aside className="space-y-6">
        <section className="card space-y-3 p-6">
          {draft ? (
            <>
              <p className="text-sm text-ink-soft">{t.sponsor.approveDossierHint}</p>
              <form action={approveDossier.bind(null, id, dv.id)}><Submit className="btn btn-primary btn-sm"><Check className="size-4" />{t.prospect.approveDossier}</Submit></form>
            </>
          ) : (
            <>
              <p className="text-sm text-ink-soft">{t.sponsor.sendDossierHint}</p>
              <ActionButton action={prepare} className="btn btn-primary btn-sm" icon={<Send className="size-4" />}>{t.sponsor.prepareEmail}</ActionButton>
              <Link href={`${base}/conversation`} className="link block text-sm">{t.sponsor.openConversation}</Link>
            </>
          )}
          <div className="border-t border-line pt-3"><ActionButton action={gen} className="btn btn-ghost btn-sm" icon={<Sparkles className="size-4" />}>{t.prospect.newVersion}</ActionButton></div>
        </section>

        {links.length ? (
          <section className="card p-6">
            <h3 className="h-display mb-3 text-xl">{t.sponsor.linkActive}</h3>
            <ul className="space-y-2 text-sm">
              {links.map((l) => {
                const live = !l.revokedAt && l.expiresAt > now;
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-2">
                    <Link2 className="size-4 text-muted" aria-hidden />
                    {live ? <a className="link min-w-0 flex-1 truncate" href={`${appUrl}/share/${l.token}`} target="_blank" rel="noreferrer">/share/{l.token.slice(0, 8)}…</a> : <span className="flex-1 text-muted line-through">/share/{l.token.slice(0, 8)}…</span>}
                    <span className="text-xs text-muted">{t.sponsor.expires} {formatDate(l.expiresAt, locale)}</span>
                    {live ? <form action={revokeShareLink.bind(null, id, l.id)}><button className="text-xs text-muted hover:text-ember">{t.prospect.revoke}</button></form> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {sp.dossiers.length > 1 ? (
          <section className="card p-6">
            <h3 className="h-display mb-3 text-xl">{t.sponsor.versions}</h3>
            <ul className="space-y-1 text-sm">
              {sp.dossiers.map((d) => (
                <li key={d.id}><Link href={`${base}/dossier?v=${d.version}`} className={cx("flex justify-between rounded-xl px-3 py-2", d.id === dv.id ? "bg-ink text-paper" : "hover:bg-sand")}><span>v{d.version} · {t.sponsor.dossierStatus[d.status]}</span><span className="opacity-70">{formatDate(d.createdAt, locale)}</span></Link></li>
              ))}
            </ul>
          </section>
        ) : null}
      </aside>
    </div>
  );
}

function Options({ c, currency, locale, t }: { c: import("@/db/schema").DossierContent; currency: string; locale: string; t: import("@/i18n").Dict }) {
  if (!c.options.length) return null;
  return (
    <div>
      <h4 className="mb-2 font-semibold">{t.sponsor.d.options}</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        {c.options.map((o, i) => (
          <div key={i} className="rounded-2xl bg-sand p-4">
            <div className="flex items-baseline justify-between gap-2"><p className="font-semibold">{o.name}</p><p className="font-semibold tabular-nums">{formatMoney(o.price, currency, locale)}</p></div>
            <ul className="mt-2 list-disc pl-5 text-sm text-ink-soft">{o.includes.map((x, j) => <li key={j}>{x}</li>)}</ul>
            <p className="mt-2 text-xs text-muted">{o.rationale}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

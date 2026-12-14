import type { Metadata } from "next";
import { Check, CalendarDays, MapPin, Users } from "lucide-react";
import { getDict } from "@/i18n/server";
import { getPublicDossier } from "@/lib/share";
import { Logo } from "@/components/logo";
import { PrintButton } from "@/components/share/print-button";
import { formatDate, formatMoney } from "@/lib/util";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await getPublicDossier((await params).token);
  return { title: d ? d.content.title : "SponsAi", robots: { index: false, follow: false } };
}

function List({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-ember">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="avoid-break border-t border-line pt-6">
      <h2 className="h-display mb-3 text-2xl">{title}</h2>
      <div className="max-w-[68ch] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

export default async function SharedDossier({ params }: Props) {
  const { token } = await params;
  const { t, locale } = await getDict();
  const d = await getPublicDossier(token);

  if (!d) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center">
        <Logo />
        <div className="card max-w-md p-8">
          <h1 className="h-display text-3xl">{t.share.expired}</h1>
          <p className="mt-3 text-muted">{t.share.expiredSub}</p>
        </div>
      </main>
    );
  }

  const c = d.content;
  const money = (n: number) => formatMoney(n, d.currency, locale);
  const until = locale === "fr" ? " au " : " to ";
  const dates = d.startsOn ? formatDate(d.startsOn, locale) + (d.endsOn && d.endsOn !== d.startsOn ? until + formatDate(d.endsOn, locale) : "") : null;
  const place = [d.venue, d.city].filter(Boolean).join(", ");

  return (
    <div className="min-h-screen pb-16">
      <header className="no-print mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
        <Logo />
        <PrintButton label={t.share.print} />
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-6">
        <article className="card print-flat space-y-8 p-6 sm:p-12">
          <header className="space-y-5">
            <h1 className="h-display text-4xl sm:text-5xl">{c.title}</h1>
            <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
              <span className="font-semibold text-ink">{d.eventName}</span>
              {dates ? <span className="inline-flex items-center gap-1"><CalendarDays className="size-4" aria-hidden />{dates}</span> : null}
              {place ? <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{place}</span> : null}
              {d.audienceSize ? <span className="inline-flex items-center gap-1 tabular-nums"><Users className="size-4" aria-hidden />{d.audienceSize.toLocaleString(locale)} {t.share.participants}</span> : null}
            </p>
            <dl className="grid gap-4 rounded-2xl bg-sand p-4 text-sm sm:grid-cols-2 print:border print:border-line print:bg-transparent">
              <div><dt className="text-muted">{t.share.preparedFor}</dt><dd className="text-base font-semibold">{d.companyName}</dd></div>
              <div><dt className="text-muted">{t.share.from}</dt><dd className="text-base font-semibold">{d.orgName}</dd></div>
            </dl>
            {c.intro ? <p className="max-w-[68ch] text-lg leading-relaxed">{c.intro}</p> : null}
          </header>

          {c.whyYou ? <Block title={t.share.whyYou.replace("{company}", d.companyName)}><p>{c.whyYou}</p></Block> : null}
          {c.audience ? <Block title={t.share.audience}><p>{c.audience}</p></Block> : null}
          {c.mutualBenefits?.length ? <Block title={t.share.benefits}><List items={c.mutualBenefits} /></Block> : null}

          {c.options?.length ? (
            <section className="border-t border-line pt-6">
              <h2 className="h-display mb-4 text-2xl">{t.share.options}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {c.options.map((o, i) => (
                  <div key={i} className="avoid-break flex flex-col rounded-2xl border border-line bg-white p-5">
                    <h3 className="text-lg font-semibold">{o.name}</h3>
                    <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{money(o.price)}</p>
                    {o.includes?.length ? (
                      <ul className="mt-4 space-y-2 text-sm">
                        {o.includes.map((x, j) => <li key={j} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-sage" aria-hidden />{x}</li>)}
                      </ul>
                    ) : null}
                    {o.rationale ? <p className="mt-4 border-t border-line pt-3 text-sm text-muted">{o.rationale}</p> : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {c.activation?.length ? <Block title={t.share.activation}><List items={c.activation} /></Block> : null}
          {c.limits?.length ? <Block title={t.share.conditions}><List items={c.limits} /></Block> : null}
          {c.questions?.length ? <Block title={t.share.questions}><List items={c.questions} /></Block> : null}

          {c.nextSteps ? (
            <section className="avoid-break rounded-2xl bg-ink p-6 text-paper print:border print:border-ink print:bg-transparent print:text-ink">
              <h2 className="h-display mb-2 text-2xl">{t.share.nextSteps}</h2>
              <p className="max-w-[68ch] leading-relaxed">{c.nextSteps}</p>
            </section>
          ) : null}

          <footer className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-t border-line pt-5 text-xs text-muted">
            <span>{t.share.confidential} {d.companyName}. {t.share.version} {d.version}.</span>
            <span className="tabular-nums">{t.share.validUntil} {formatDate(d.expiresAt, locale)}{d.orgWebsite ? ` · ${d.orgWebsite.replace(/^https?:\/\//, "")}` : ""}</span>
          </footer>
        </article>
        <p className="mt-6 text-center text-xs text-muted">{t.share.poweredBy}</p>
      </main>
    </div>
  );
}

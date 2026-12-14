import Link from "next/link";
import { Sparkles, RefreshCw, ArrowRight, MessagesSquare, FileText, Handshake, Phone, Clock, XCircle, Mail } from "lucide-react";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { getSponsor } from "@/lib/sponsors";
import { ActionButton } from "@/components/ui/action-button";
import { Submit } from "@/components/ui/submit";
import { Alert, Chip } from "@/components/ui/bits";
import { refreshInsight, extractQualificationAction, saveQualification, saveMandate } from "@/app/actions/sponsors";
import { daysBetween, formatDate, formatMoney, toNumber } from "@/lib/util";

const ACTION_ICON = { reply: MessagesSquare, dossier: FileText, deal: Handshake, call: Phone, wait: Clock, close: XCircle } as const;
const ACTION_HREF = { reply: "/conversation", dossier: "/dossier", deal: "/deal", call: "", wait: "", close: "" } as const;

export default async function SponsorSummary({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const sp = await getSponsor(ctx, id, pid);
  const { p, deal, quals, insight } = { ...sp, insight: sp.p.insight };
  const base = `/events/${id}/sponsors/${pid}`;
  const qual = quals[0];
  const confirmedQual = quals.find((q) => q.confirmedAt);
  const mode = p.modeOverride ?? ev.negotiationMode;
  const contracted = deal && (deal.status === "agreed" || deal.status === "signed") ? toNumber(deal.contractedAmount) : 0;
  const money = (n: number) => formatMoney(n, ev.currency, locale);
  const now = new Date();
  const firstContact = p.firstContactAt;
  const stale = p.insightAt && sp.lastAt && sp.lastAt > p.insightAt;
  const regenInsight = async () => { "use server"; return refreshInsight(id, pid); };
  const extract = async () => { "use server"; return extractQualificationAction(id, pid); };
  const qf = qual?.data;
  const qFields = ["objectives", "audienceSought", "budgetRange", "timeline", "requirements", "decisionProcess"] as const;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <div className="space-y-6">
        <section className="card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="h-display text-2xl">{t.sponsor.aiSummary}</h3>
            {insight ? <ActionButton action={regenInsight} className="btn btn-ghost btn-sm" icon={<RefreshCw className="size-4" />}>{t.sponsor.refresh}</ActionButton> : null}
          </div>
          {!insight ? (
            <div className="rounded-2xl bg-sand p-5">
              <p className="text-sm text-ink-soft">{t.sponsor.noInsight}</p>
              <div className="mt-3"><ActionButton action={regenInsight} className="btn btn-primary btn-sm" icon={<Sparkles className="size-4" />}>{t.sponsor.generateInsight}</ActionButton></div>
            </div>
          ) : (
            <div className="space-y-5">
              {stale ? <Alert tone="butter">{t.sponsor.staleInsight}</Alert> : null}
              <p className="max-w-[68ch] leading-relaxed">{insight.summary}</p>
              <div className="rounded-2xl bg-ink p-4 text-paper">
                <p className="text-xs font-semibold text-paper/60">{t.sponsor.whereWeAre}</p>
                <p className="mt-1">{insight.whereWeAre}</p>
              </div>
              {insight.recommendations.length ? (
                <div>
                  <h4 className="mb-2 text-sm font-semibold">{t.sponsor.recos}</h4>
                  <ul className="space-y-2">
                    {insight.recommendations.map((r, i) => {
                      const Icon = ACTION_ICON[r.action] ?? Sparkles;
                      const href = ACTION_HREF[r.action];
                      return (
                        <li key={i} className="flex items-start gap-3 rounded-2xl bg-sand p-3">
                          <Icon className="mt-0.5 size-5 shrink-0 text-ember" aria-hidden />
                          <div className="min-w-0 flex-1"><p className="font-semibold">{r.title}</p><p className="text-sm text-ink-soft">{r.why}</p></div>
                          {href ? <Link href={base + href} className="btn btn-dark btn-sm shrink-0">{t.sponsor.actions[r.action]}<ArrowRight className="size-3.5" /></Link> : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <div><h4 className="mb-1 text-sm font-semibold">{t.sponsor.wants}</h4>{insight.sponsorWants.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">{insight.sponsorWants.map((w, i) => <li key={i}>{w}</li>)}</ul> : <p className="text-sm text-muted">{t.sponsor.none}</p>}</div>
                <div><h4 className="mb-1 text-sm font-semibold">{t.sponsor.risks}</h4>{insight.risks.length ? <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">{insight.risks.map((w, i) => <li key={i}>{w}</li>)}</ul> : <p className="text-sm text-muted">{t.sponsor.none}</p>}</div>
              </div>
              <p className="text-xs text-muted">{t.sponsor.updated} {formatDate(p.insightAt, locale)}</p>
            </div>
          )}
        </section>

        <section className="card p-6">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
            <h3 className="h-display text-2xl">{t.prospect.qualification}</h3>
            {confirmedQual ? <Chip tone="sage">{t.sponsor.confirmedV} {confirmedQual.version}</Chip> : null}
          </div>
          <p className="mb-4 text-sm text-muted">{t.prospect.qualificationSub}</p>
          <div className="mb-4"><ActionButton action={extract} className="btn btn-ghost btn-sm" icon={<Sparkles className="size-4" />}>{t.prospect.extract}</ActionButton></div>
          {!qf ? <p className="text-sm text-muted">{t.sponsor.qualifyFirst}</p> : (
            <form action={saveQualification.bind(null, id, pid)} className="grid gap-3 sm:grid-cols-2" key={qual.id}>
              {qFields.map((k) => (
                <label key={k} className="block"><span className="label">{t.prospect.q[k]}</span><textarea className="input min-h-20" name={k} defaultValue={qf[k]} /></label>
              ))}
              <label className="block"><span className="label">{t.prospect.q.contributionTypes}</span><input className="input" name="contributionTypes" defaultValue={qf.contributionTypes.join(", ")} /></label>
              <label className="block"><span className="label">{t.prospect.q.unknowns}</span><textarea className="input min-h-20" name="unknowns" defaultValue={qf.unknowns.join("\n")} /></label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Submit className="btn btn-ghost btn-sm" name="intent" value="save">{t.common.save}</Submit>
                <Submit className="btn btn-primary btn-sm" name="intent" value="confirm">{t.prospect.confirmQualification}</Submit>
              </div>
            </form>
          )}
        </section>
      </div>

      <aside className="space-y-6">
        <section className="card p-6">
          <h3 className="h-display mb-4 text-xl">{t.sponsor.keyFacts}</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div><dt className="text-muted">{t.sponsor.proposed}</dt><dd className="font-semibold tabular-nums">{deal ? money(toNumber(deal.proposedAmount)) : t.sponsor.none}</dd></div>
            <div><dt className="text-muted">{t.sponsor.contracted}</dt><dd className="font-semibold tabular-nums">{contracted ? money(contracted) : t.sponsor.none}</dd></div>
            <div><dt className="text-muted">{t.sponsor.received}</dt><dd className="font-semibold tabular-nums">{sp.received ? money(sp.received) : t.sponsor.none}</dd></div>
            <div><dt className="text-muted">{t.sponsor.outstanding}</dt><dd className="font-semibold tabular-nums">{contracted ? money(Math.max(0, contracted - sp.received)) : t.sponsor.none}</dd></div>
            <div><dt className="text-muted">{t.sponsor.firstContact}</dt><dd>{firstContact ? `${formatDate(firstContact, locale)} (${daysBetween(firstContact, now)} ${t.common.days})` : t.sponsor.none}</dd></div>
            <div><dt className="text-muted">{t.sponsor.lastExchange}</dt><dd>{sp.lastAt ? formatDate(sp.lastAt, locale) : t.sponsor.none}</dd></div>
            <div className="col-span-2"><dt className="text-muted">{t.prospect.contact}</dt><dd className="flex items-center gap-1.5">{p.contactEmail ? <><Mail className="size-3.5" />{[p.contactName, p.contactEmail].filter(Boolean).join(" · ")}</> : t.prospection.contactMissing}</dd></div>
          </dl>
          <Link href={`${base}/conversation`} className="btn btn-dark btn-sm mt-5 w-full justify-center"><MessagesSquare className="size-4" />{t.sponsor.openConversation}</Link>
        </section>

        {mode === "autopilot" ? (
          <section className="card p-6">
            <h3 className="h-display mb-1 text-xl">{t.modes.mandate}</h3>
            <p className="mb-4 text-sm text-muted">{p.mandate ? t.modes.neverSigns : t.sponsor.mandateMissing}</p>
            <form action={saveMandate.bind(null, id, pid)} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block"><span className="label">{t.modes.minPrice}</span><input className="input tabular-nums" type="number" min={0} name="minPrice" required defaultValue={p.mandate?.minPrice ?? ""} /></label>
                <label className="block"><span className="label">{t.modes.maxDealValue}</span><input className="input tabular-nums" type="number" min={1} name="maxDealValue" required defaultValue={p.mandate?.maxDealValue ?? ""} /></label>
              </div>
              <label className="block"><span className="label">{t.modes.allowed}</span><textarea className="input min-h-20" name="allowed" defaultValue={p.mandate?.allowedConcessions.join("\n") ?? ""} /></label>
              <label className="block"><span className="label">{t.modes.forbidden}</span><textarea className="input min-h-20" name="forbidden" defaultValue={p.mandate?.forbidden.join("\n") ?? ""} /></label>
              <Submit className="btn btn-dark btn-sm">{t.common.save}</Submit>
            </form>
          </section>
        ) : null}

        <section className="card p-6">
          <h3 className="h-display mb-3 text-xl">{t.sponsors.facts}</h3>
          {sp.facts.filter((f) => f.verification === "verified").length === 0 ? <p className="text-sm text-muted">{t.sponsors.noFacts}</p> : (
            <ul className="space-y-2 text-sm">{sp.facts.filter((f) => f.verification === "verified").map((f) => <li key={f.id} className="text-ink-soft">{f.statement}{f.year ? ` (${f.year})` : ""}</li>)}</ul>
          )}
        </section>
      </aside>
    </div>
  );
}

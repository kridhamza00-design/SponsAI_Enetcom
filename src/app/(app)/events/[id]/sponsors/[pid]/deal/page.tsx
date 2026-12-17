import { FileCheck2, Handshake, Plus } from "lucide-react";
import { eq } from "drizzle-orm";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { getSponsor } from "@/lib/sponsors";
import { heldByBenefit } from "@/lib/capacity";
import { ResultForm } from "@/components/ui/result-form";
import { Submit } from "@/components/ui/submit";
import { Alert, Chip, Progress } from "@/components/ui/bits";
import { createDeal, updateDeal, markAgreed, signDeal, addPayment, cancelDeal } from "@/app/actions/sponsors";
import { formatDate, formatMoney, toNumber } from "@/lib/util";

const TONE = { proposed: "sky", negotiating: "butter", agreed: "lilac", signed: "sage", cancelled: "muted" } as const;

export default async function DealPage({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const sp = await getSponsor(ctx, id, pid);
  const deal = sp.deal;
  const { packages, benefits, held } = await withOrg(ctx, async (tx) => {
    const benefits = await tx.select().from(s.benefits).where(eq(s.benefits.eventId, id));
    return { packages: await tx.select().from(s.packages).where(eq(s.packages.eventId, id)), benefits, held: await heldByBenefit(tx, benefits.map((b) => b.id), deal?.id) };
  });
  const money = (n: number | string) => formatMoney(toNumber(n), ev.currency, locale);
  const today = new Date().toISOString().slice(0, 10);

  if (!deal) {
    return (
      <section className="card max-w-2xl p-6">
        <h3 className="h-display mb-1 text-2xl">{t.prospect.createDeal}</h3>
        <p className="mb-4 text-sm text-muted">{t.sponsor.noDeal}</p>
        <ResultForm action={createDeal.bind(null, id, pid)} className="space-y-3">
          <fieldset className="space-y-2">
            <legend className="label">{t.prospect.fromPackage}</legend>
            {packages.map((pk, i) => (
              <label key={pk.id} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-white p-3 has-[:checked]:border-ember has-[:checked]:bg-ember-soft/40">
                <input type="radio" name="packageId" value={pk.id} defaultChecked={i === 0} className="accent-ember" />
                <span className="flex-1 font-semibold">{pk.name}</span><span className="tabular-nums">{money(pk.price)}</span>
              </label>
            ))}
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-white p-3 has-[:checked]:border-ember">
              <input type="radio" name="packageId" value="" defaultChecked={!packages.length} className="accent-ember" /><span className="flex-1">{t.sponsor.blankPack}</span>
            </label>
          </fieldset>
          <Submit className="btn btn-primary btn-sm"><Handshake className="size-4" />{t.prospect.createDeal}</Submit>
        </ResultForm>
      </section>
    );
  }

  const editable = deal.status !== "signed" && deal.status !== "cancelled";
  const contracted = toNumber(deal.contractedAmount);
  const qty = (bid: string) => deal.lines.find((l) => l.benefitId === bid)?.quantity ?? 0;

  return (
    <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <section className="card p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2"><h3 className="h-display text-2xl">{deal.title}</h3><Chip tone={TONE[deal.status]}>{t.deals.status[deal.status]}</Chip></div>
        {editable ? (
          <ResultForm action={updateDeal.bind(null, id, deal.id)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2"><span className="label">{t.prospect.dealTitle}</span><input className="input" name="title" defaultValue={deal.title} required /></label>
              <label className="block"><span className="label">{t.prospect.proposedAmount} ({ev.currency})</span><input className="input tabular-nums" type="number" min={0} step="0.001" name="proposedAmount" defaultValue={toNumber(deal.proposedAmount)} /></label>
              <label className="block"><span className="label">{t.prospect.inKindValue} ({ev.currency})</span><input className="input tabular-nums" type="number" min={0} step="0.001" name="inKindValue" defaultValue={toNumber(deal.inKindValue)} /></label>
              <label className="block sm:col-span-2"><span className="label">{t.prospect.inKindDescription}</span><input className="input" name="inKindDescription" defaultValue={deal.inKindDescription ?? ""} /></label>
              <label className="block"><span className="label">{t.prospect.exclusivity}</span><input className="input" name="exclusivity" defaultValue={deal.exclusivity ?? ""} /></label>
              <label className="block"><span className="label">{t.prospect.dueOn}</span><input className="input" type="date" name="dueOn" defaultValue={deal.dueOn ?? ""} /></label>
              <label className="block sm:col-span-2"><span className="label">{t.prospect.unresolved}</span><textarea className="input min-h-20" name="unresolved" defaultValue={deal.unresolved ?? ""} /></label>
            </div>
            <fieldset>
              <legend className="label">{t.prospect.lines}</legend>
              <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
                <table className="w-full text-sm">
                  <thead className="bg-sand text-left text-xs text-muted"><tr><th className="p-2.5 font-medium">{t.offer.benefits}</th><th className="p-2.5 font-medium">{t.sponsor.available}</th><th className="w-28 p-2.5 font-medium">{t.sponsor.quantity}</th></tr></thead>
                  <tbody>
                    {benefits.map((b) => (
                      <tr key={b.id} className="border-t border-line">
                        <td className="p-2.5">{b.name}{b.exclusive ? <Chip tone="lilac" className="ml-2">{t.prospect.exclusivity}</Chip> : null}</td>
                        <td className="p-2.5 tabular-nums text-ink-soft">{Math.max(0, b.quantityTotal - (held.get(b.id) ?? 0))} / {b.quantityTotal}</td>
                        <td className="p-2.5"><input className="input py-1.5 tabular-nums" type="number" min={0} name={`q_${b.id}`} defaultValue={qty(b.id) || ""} aria-label={`${t.sponsor.quantity} ${b.name}`} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </fieldset>
            <Submit className="btn btn-dark btn-sm">{t.common.save}</Submit>
          </ResultForm>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted">{t.prospect.contractedAmount}</dt><dd className="font-semibold tabular-nums">{money(deal.contractedAmount)}</dd></div>
            <div><dt className="text-muted">{t.prospect.inKindValue}</dt><dd className="tabular-nums">{money(deal.inKindValue)}{deal.inKindDescription ? ` · ${deal.inKindDescription}` : ""}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted">{t.prospect.lines}</dt><dd>{deal.lines.map((l) => `${l.quantity} × ${benefits.find((b) => b.id === l.benefitId)?.name ?? ""}`).join(", ") || t.sponsor.none}</dd></div>
            {deal.contractFileName ? <div className="sm:col-span-2"><dt className="text-muted">{t.sponsor.contractOnFile}</dt><dd className="inline-flex items-center gap-1"><FileCheck2 className="size-4 text-sage" />{deal.contractFileName.replace(/^[0-9a-f-]{37}/, "")} · {formatDate(deal.signedAt, locale)}</dd></div> : null}
          </dl>
        )}
      </section>

      <aside className="space-y-6">
        {editable && deal.status !== "agreed" ? (
          <section className="card p-6">
            <h3 className="h-display mb-1 text-xl">{t.prospect.markAgreed}</h3>
            <p className="mb-3 text-sm text-muted">{t.sponsor.agreedHint}</p>
            <ResultForm action={markAgreed.bind(null, id, deal.id)} className="space-y-3">
              <label className="block"><span className="label">{t.prospect.contractedAmount} ({ev.currency})</span><input className="input tabular-nums" type="number" min={0} step="0.001" name="contractedAmount" required defaultValue={toNumber(deal.proposedAmount)} /></label>
              <Submit className="btn btn-dark btn-sm">{t.prospect.markAgreed}</Submit>
            </ResultForm>
          </section>
        ) : null}

        {deal.status === "agreed" ? (
          <section className="card p-6">
            <h3 className="h-display mb-1 text-xl">{t.prospect.sign}</h3>
            <p className="mb-3 text-sm text-muted">{t.modes.neverSigns}</p>
            <ResultForm action={signDeal.bind(null, id, deal.id)} className="space-y-3">
              <label className="block"><span className="label">{t.prospect.contractFile}</span><input className="input" type="file" name="contract" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" required /></label>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" className="mt-1 accent-ember" required />{t.prospect.signConfirm}</label>
              <Submit className="btn btn-primary btn-sm"><FileCheck2 className="size-4" />{t.prospect.sign}</Submit>
            </ResultForm>
          </section>
        ) : null}

        {deal.status === "signed" ? (
          <section className="card p-6">
            <h3 className="h-display mb-3 text-xl">{t.prospect.payments}</h3>
            <div className="mb-1 flex justify-between text-sm"><span className="tabular-nums">{money(sp.received)}</span><span className="text-muted tabular-nums">/ {money(contracted)}</span></div>
            <Progress tone="sage" value={contracted ? sp.received / contracted : 0} label={t.sponsor.received} />
            <ul className="mt-4 space-y-2 text-sm">
              {sp.payments.map((pay) => <li key={pay.id} className="flex justify-between gap-2"><span>{formatDate(pay.receivedOn, locale)}{pay.reference ? ` · ${pay.reference}` : ""}</span><span className="font-semibold tabular-nums">{money(pay.amount)}</span></li>)}
            </ul>
            <ResultForm action={addPayment.bind(null, id, deal.id)} className="mt-4 space-y-2 border-t border-line pt-4">
              <div className="grid grid-cols-2 gap-2">
                <label className="block"><span className="label">{t.sponsor.amount}</span><input className="input tabular-nums" type="number" min={0.001} step="0.001" name="amount" required /></label>
                <label className="block"><span className="label">{t.prospect.receivedOn}</span><input className="input" type="date" name="receivedOn" defaultValue={today} required /></label>
              </div>
              <label className="block"><span className="label">{t.prospect.reference}</span><input className="input" name="reference" /></label>
              <input type="hidden" name="kind" value="cash" />
              <Submit className="btn btn-dark btn-sm"><Plus className="size-4" />{t.prospect.addPayment}</Submit>
            </ResultForm>
          </section>
        ) : null}

        {editable ? (
          <details className="card p-6">
            <summary className="cursor-pointer text-sm font-semibold text-ink-soft">{t.sponsor.cancel}</summary>
            <p className="mt-2 text-sm text-muted">{t.sponsor.cancelHint}</p>
            <form action={cancelDeal.bind(null, id, deal.id)} className="mt-3"><Submit className="btn btn-ghost btn-sm">{t.sponsor.cancel}</Submit></form>
          </details>
        ) : null}
        {deal.status === "cancelled" ? <Alert tone="muted">{t.sponsor.cancelledNote}</Alert> : null}
      </aside>
    </div>
  );
}

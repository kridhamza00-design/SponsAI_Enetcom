import { eq } from "drizzle-orm";
import { Trash2, Plus, Lock } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { heldByBenefit } from "@/lib/capacity";
import { aiBudgetStatus, aiProvider } from "@/ai/client";
import { BriefEditor } from "@/components/events/brief-editor";
import { ModePicker } from "@/components/events/mode-picker";
import { Chip, Progress } from "@/components/ui/bits";
import { Submit } from "@/components/ui/submit";
import { addNeed, deleteNeed, addBenefit, deleteBenefit, addPackage, deletePackage } from "@/app/actions/events";
import { formatMoney, toNumber } from "@/lib/util";

export default async function EventOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const { needs, benefits, packages, held } = await withOrg(ctx, async (tx) => {
    const benefits = await tx.select().from(s.benefits).where(eq(s.benefits.eventId, id)).orderBy(s.benefits.createdAt);
    return {
      needs: await tx.select().from(s.eventNeeds).where(eq(s.eventNeeds.eventId, id)).orderBy(s.eventNeeds.priority),
      benefits, packages: await tx.select().from(s.packages).where(eq(s.packages.eventId, id)).orderBy(s.packages.createdAt),
      held: await heldByBenefit(tx, benefits.map((b) => b.id)),
    };
  });
  const budget = await aiBudgetStatus(ctx, id);
  const money = (v: string | number | null) => formatMoney(v, ev.currency, locale);
  const bName = (bid: string) => benefits.find((b) => b.id === bid)?.name ?? "—";

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <BriefEditor eventId={id} brief={ev.brief} version={ev.briefVersion} confirmed={!!ev.briefConfirmedAt} />

        {/* Needs */}
        <section className="card p-6">
          <h2 className="h-display text-2xl">{t.offer.needs}</h2>
          <p className="mb-4 text-sm text-muted">{t.offer.needsSub}</p>
          {needs.length === 0 ? <p className="mb-4 text-sm text-muted">{t.offer.noNeeds}</p> : (
            <ul className="mb-4 divide-y divide-line">
              {needs.map((n) => (
                <li key={n.id} className="flex items-center gap-3 py-2.5">
                  <Chip tone={n.kind === "cash" ? "ember" : n.kind === "in_kind" ? "sky" : "lilac"}>{t.offer.kind[n.kind]}</Chip>
                  <span className="flex-1 text-sm">{n.label}</span>
                  <span className="text-sm font-semibold">{n.amount ? money(n.amount) : n.quantity ? `× ${n.quantity}` : ""}</span>
                  <span className="text-xs text-muted">P{n.priority}</span>
                  <form action={deleteNeed.bind(null, id, n.id)}><button className="text-muted hover:text-ember" aria-label={t.common.delete}><Trash2 className="size-4" /></button></form>
                </li>
              ))}
            </ul>
          )}
          <form action={addNeed.bind(null, id)} className="grid grid-cols-2 gap-2 rounded-2xl bg-sand p-3 md:grid-cols-6">
            <select className="input col-span-2 md:col-span-1 md:order-first" name="kind" aria-label={t.offer.kind.cash}>{Object.entries(t.offer.kind).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <input className="input col-span-2 md:col-span-3" name="label" placeholder={t.offer.label} required aria-label={t.offer.label} />
            <input className="input" name="amount" placeholder={t.offer.amount} inputMode="decimal" aria-label={t.offer.amount} />
            <input className="input" name="quantity" placeholder={t.offer.quantity} inputMode="numeric" aria-label={t.offer.quantity} />
            <select className="input" name="priority" defaultValue="2" aria-label={t.offer.priority}><option value="1">P1</option><option value="2">P2</option><option value="3">P3</option></select>
            <Submit className="btn btn-dark col-span-2 md:col-span-2"><Plus className="size-4" />{t.common.add}</Submit>
          </form>
        </section>

        {/* Counterparts */}
        <section className="card p-6">
          <h2 className="h-display text-2xl">{t.offer.benefits}</h2>
          <p className="mb-4 text-sm text-muted">{t.offer.benefitsSub}</p>
          {benefits.length === 0 ? <p className="mb-4 text-sm text-muted">{t.offer.noBenefits}</p> : (
            <div className="mb-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted"><th className="py-2 font-medium">{t.offer.benefitName}</th><th className="font-medium">{t.offer.capacity}</th><th className="font-medium">{t.offer.unitCost}</th><th className="font-medium">{t.offer.unitValue}</th><th /></tr></thead>
                <tbody className="divide-y divide-line">
                  {benefits.map((b) => {
                    const h = held.get(b.id) ?? 0;
                    return (
                      <tr key={b.id}>
                        <td className="py-2.5"><span className="font-medium">{b.name}</span> <span className="text-xs text-muted">· {t.offer.categories[b.category as keyof typeof t.offer.categories] ?? b.category}</span>{b.exclusive ? <Chip tone="blush" className="ml-2"><Lock className="size-3" />{t.offer.exclusive}</Chip> : null}</td>
                        <td className="w-40"><div className="text-xs">{b.quantityTotal - h} / {b.quantityTotal} {t.offer.available}</div><Progress className="mt-1 h-1.5" tone="sage" value={(b.quantityTotal - h) / b.quantityTotal} /></td>
                        <td>{money(b.unitCost)}</td>
                        <td className="font-semibold">{money(b.unitValue)}</td>
                        <td className="text-right"><form action={deleteBenefit.bind(null, id, b.id)}><button className="text-muted hover:text-ember" aria-label={t.common.delete}><Trash2 className="size-4" /></button></form></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <form action={addBenefit.bind(null, id)} className="grid grid-cols-2 gap-2 rounded-2xl bg-sand p-3 md:grid-cols-6">
            <input className="input col-span-2 md:col-span-4" name="name" placeholder={t.offer.benefitName} required aria-label={t.offer.benefitName} />
            <select className="input col-span-2" name="category" aria-label={t.offer.category}>{Object.entries(t.offer.categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <input className="input" name="quantityTotal" placeholder={t.offer.capacity} defaultValue="1" inputMode="numeric" aria-label={t.offer.capacity} />
            <input className="input" name="unitCost" placeholder={t.offer.unitCost} inputMode="decimal" aria-label={t.offer.unitCost} />
            <input className="input" name="unitValue" placeholder={t.offer.unitValue} inputMode="decimal" aria-label={t.offer.unitValue} />
            <label className="flex items-center gap-1.5 px-1 text-xs"><input type="checkbox" name="exclusive" className="accent-ember" />{t.offer.exclusive}</label>
            <Submit className="btn btn-dark col-span-2 md:col-span-2"><Plus className="size-4" />{t.common.add}</Submit>
          </form>
        </section>

        {/* Packs */}
        <section className="card p-6">
          <h2 className="h-display text-2xl">{t.offer.packages}</h2>
          <p className="mb-4 text-sm text-muted">{t.offer.packagesSub}</p>
          {packages.length === 0 ? <p className="mb-4 text-sm text-muted">{t.offer.noPackages}</p> : (
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {packages.map((p, i) => {
                const cost = p.lines.reduce((a, l) => a + toNumber(benefits.find((b) => b.id === l.benefitId)?.unitCost) * l.quantity, 0);
                const tones = ["bg-butter-soft", "bg-sky-soft", "bg-peach-soft", "bg-lilac-soft", "bg-sage-soft"];
                return (
                  <div key={p.id} className={`rounded-2xl p-4 ${tones[i % tones.length]}`}>
                    <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{p.name}</h3>
                      <form action={deletePackage.bind(null, id, p.id)}><button className="text-ink/40 hover:text-ember" aria-label={t.common.delete}><Trash2 className="size-4" /></button></form></div>
                    <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{money(p.price)}</p>
                    {p.description ? <p className="mt-1 text-xs text-ink-soft">{p.description}</p> : null}
                    <ul className="mt-3 space-y-1 text-sm">{p.lines.map((l) => <li key={l.benefitId}>· {l.quantity > 1 ? `${l.quantity} × ` : ""}{bName(l.benefitId)}</li>)}</ul>
                    <p className="mt-3 text-xs text-ink-soft">{t.offer.margin} : {money(toNumber(p.price) - cost)}</p>
                  </div>
                );
              })}
            </div>
          )}
          {benefits.length ? (
            <details className="rounded-2xl bg-sand p-3">
              <summary className="cursor-pointer text-sm font-semibold">{t.offer.addPackage}</summary>
              <form action={addPackage.bind(null, id)} className="mt-3 space-y-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
                  <input className="input" name="name" placeholder={t.offer.packageName} required aria-label={t.offer.packageName} />
                  <input className="input" name="price" placeholder={t.offer.price} inputMode="decimal" required aria-label={t.offer.price} />
                </div>
                <input className="input" name="description" placeholder={t.events.description} aria-label={t.events.description} />
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {benefits.map((b) => (
                    <label key={b.id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm">
                      <input type="checkbox" name="benefit" value={b.id} className="accent-ember" /><span className="flex-1">{b.name}</span>
                      <input name={`qty_${b.id}`} defaultValue="1" className="w-12 rounded-lg border border-line px-2 py-1 text-xs" aria-label={t.offer.quantity} />
                    </label>
                  ))}
                </div>
                <Submit className="btn btn-dark btn-sm">{t.offer.addPackage}</Submit>
              </form>
            </details>
          ) : null}
        </section>
      </div>

      <aside className="space-y-6">
        <section className="card p-5">
          <h2 className="h-display text-xl">{t.modes.title}</h2>
          <p className="mb-3 text-xs text-muted">{t.modes.sub}</p>
          <ModePicker eventId={id} mode={ev.negotiationMode} />
        </section>
        <section className="card p-5">
          <h2 className="h-display mb-3 text-xl">{t.workspace.facts}</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">{t.events.budget}</dt><dd className="font-semibold">{money(ev.budget)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">{t.events.targetAmount}</dt><dd className="font-semibold">{money(ev.targetAmount)}</dd></div>
            {ev.audienceDescription ? <div><dt className="text-muted">{t.workspace.audience}</dt><dd>{ev.audienceDescription}</dd></div> : null}
            {ev.audienceTags.length ? <dd className="flex flex-wrap gap-1">{ev.audienceTags.map((x) => <Chip key={x}>{x}</Chip>)}</dd> : null}
            {ev.excludedSectors.length ? <div><dt className="text-muted">{t.events.excluded}</dt><dd>{ev.excludedSectors.join(", ")}</dd></div> : null}
          </dl>
        </section>
        <section className="card p-5">
          <h2 className="h-display mb-3 text-xl">{t.dna.pastSponsorsTitle}</h2>
          {ev.pastSponsors.length === 0 ? <p className="text-sm text-muted">{t.workspace.noPastSponsors}</p> : (
            <ul className="space-y-2 text-sm">{ev.pastSponsors.map((p, i) => <li key={i}><span className="font-semibold">{p.name}</span>{p.year ? ` · ${p.year}` : ""}<div className="text-xs text-muted">{[p.support, p.amount].filter(Boolean).join(" · ")}</div></li>)}</ul>
          )}
        </section>
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="h-display text-xl">{t.brief.budget}</h2><Chip tone={aiProvider() === "mock" ? "muted" : "sage"}>{aiProvider() === "mock" ? t.common.aiMock : t.common.aiLive}</Chip></div>
          <p className="mt-2 text-sm"><span className="font-semibold">{budget.spent.toFixed(2)}</span> / {budget.budget} TND</p>
          <Progress className="mt-2" value={budget.ratio} tone={budget.warn ? "ember" : "sage"} />
          {budget.warn ? <p className="mt-2 text-xs text-ember-deep">{budget.blocked ? t.ai.budgetBlocked : t.ai.budgetWarn}</p> : null}
        </section>
      </aside>
    </div>
  );
}

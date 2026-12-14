import Link from "next/link";
import { and, eq, isNull, or, desc } from "drizzle-orm";
import { ExternalLink, Mail, ArrowRight, Check, X, UserSearch } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { scoreMatch } from "@/domain/matching";
import { searchProvider } from "@/sourcing/search";
import { SourcePanel } from "@/components/prospection/sources";
import { RecoList, type Reco } from "@/components/prospection/reco-list";
import { ScoreDots } from "@/components/prospection/score";
import { Chip } from "@/components/ui/bits";
import { Submit } from "@/components/ui/submit";
import { reviewFact, updateCompanyCard, enrichContact, removeProspect } from "@/app/actions/prospection";
import { daysBetween } from "@/lib/util";

export default async function ProspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ctx, t } = await appContext();
  const ev = await getEvent(ctx, id);
  const data = await withOrg(ctx, async (tx) => {
    const visible = or(isNull(s.companies.organizationId), eq(s.companies.organizationId, ctx.orgId));
    return {
      org: (await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId)))[0],
      companies: await tx.select().from(s.companies).where(visible),
      facts: await tx.select().from(s.companyFacts).where(eq(s.companyFacts.dismissed, false)),
      prospects: await tx.select().from(s.prospects).where(eq(s.prospects.eventId, id)).orderBy(desc(s.prospects.stageChangedAt)),
    };
  });
  const inPipeline = new Set(data.prospects.map((p) => p.companyId));
  const evM = { type: ev.type, city: ev.city, audienceTags: ev.audienceTags, excludedSectors: ev.excludedSectors };
  const recos: Reco[] = data.companies.filter((c) => !inPipeline.has(c.id)).map((c) => {
    const facts = data.facts.filter((f) => f.companyId === c.id);
    return { id: c.id, name: c.name, sector: c.sector, city: c.city, description: c.description, source: c.source, facts: facts.map((f) => f.statement), match: scoreMatch(evM, c, facts, data.org.dna.excludedSectors ?? []) };
  }).sort((a, b) => (a.match.blocked ? 1 : 0) - (b.match.blocked ? 1 : 0) || (b.match.total ?? -1) - (a.match.total ?? -1) || a.name.localeCompare(b.name));

  const review = data.companies.filter((c) => c.organizationId === ctx.orgId).map((c) => ({
    c, facts: data.facts.filter((f) => f.companyId === c.id && f.verification === "unverified"),
  })).filter((r) => r.facts.length > 0 || (r.c.sector === "—" && !r.c.reviewedAt));

  const company = (cid: string) => data.companies.find((c) => c.id === cid)!;
  const groups = {
    toContact: data.prospects.filter((p) => p.stage === "selected" || p.stage === "identified"),
    waiting: data.prospects.filter((p) => p.stage === "handshake_sent"),
    replied: data.prospects.filter((p) => p.stage === "reply_to_qualify"),
    declined: data.prospects.filter((p) => p.stage === "lost" && !p.insight),
  };
  const now = new Date();

  return (
    <div className="space-y-6">
      <SourcePanel eventId={id} demoSearch={searchProvider() === "mock"} defaultQuery={`sponsors ${t.events.types[ev.type as keyof typeof t.events.types] ?? ev.type} ${ev.city ?? ""} ${ev.audienceTags.slice(0, 2).join(" ")}`.trim()} />

      {review.length ? (
        <section className="card border-butter/40 p-6">
          <div className="mb-4 flex items-center gap-2"><h2 className="h-display text-2xl">{t.prospection.reviewTitle}</h2><Chip tone="butter">{review.length}</Chip></div>
          <p className="-mt-3 mb-4 text-sm text-muted">{t.prospection.reviewSub}</p>
          <ul className="space-y-3">
            {review.map(({ c, facts }) => (
              <li key={c.id} className="rounded-2xl bg-sand p-4">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.name}</span><Chip tone="sky">{t.prospection.sources[c.source]}</Chip>{c.website ? <a className="link inline-flex items-center gap-1 text-xs" href={c.website} target="_blank" rel="noreferrer">{c.domain}<ExternalLink className="size-3" /></a> : null}</div>
                {c.sector === "—" ? (
                  <form action={updateCompanyCard.bind(null, id, c.id)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1.5fr_auto]">
                    <input className="input" name="sector" placeholder={t.sponsors.sector} aria-label={t.sponsors.sector} />
                    <input className="input" name="city" placeholder={t.sponsors.city} defaultValue={c.city ?? ""} aria-label={t.sponsors.city} />
                    <input className="input" name="audienceTags" placeholder={t.events.audienceTags} defaultValue={c.audienceTags.join(", ")} aria-label={t.events.audienceTags} />
                    <Submit className="btn btn-dark btn-sm">{t.prospection.completeCard}</Submit>
                  </form>
                ) : null}
                {facts.map((f) => (
                  <div key={f.id} className="mt-3 flex flex-wrap items-start justify-between gap-3 border-t border-line pt-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{f.statement}{f.year ? ` (${f.year})` : ""}</p>
                      {f.excerpt ? <p className="mt-0.5 text-xs text-muted italic">« {f.excerpt} »</p> : null}
                      {f.sourceUrl ? <a className="link mt-0.5 inline-flex items-center gap-1 text-xs" href={f.sourceUrl} target="_blank" rel="noreferrer">{t.sponsors.source}<ExternalLink className="size-3" /></a> : null}
                    </div>
                    <div className="flex gap-2">
                      <form action={reviewFact.bind(null, id, f.id, "verify")}><Submit className="btn btn-ghost btn-sm"><Check className="size-4 text-sage" />{t.prospection.verify}</Submit></form>
                      <form action={reviewFact.bind(null, id, f.id, "dismiss")}><Submit className="btn btn-ghost btn-sm"><X className="size-4" />{t.prospection.dismiss}</Submit></form>
                    </div>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <section className="card p-6">
          <h2 className="h-display text-2xl">{t.prospection.recoTitle}</h2>
          <p className="mb-4 text-sm text-muted">{t.prospection.recoSub}</p>
          <RecoList eventId={id} items={recos} />
        </section>

        <section className="card p-6">
          <h2 className="h-display mb-4 text-2xl">{t.prospection.outreachTitle}</h2>
          <div className="space-y-6">
            {(Object.keys(groups) as (keyof typeof groups)[]).map((g) => (
              <div key={g}>
                <p className="eyebrow mb-2 flex items-center gap-2">{t.prospection.groups[g]} <span className="rounded-full bg-sand-deep px-2 text-ink-soft">{groups[g].length}</span></p>
                {groups[g].length === 0 ? <p className="text-xs text-muted">{t.prospection.empty}</p> : (
                  <ul className="space-y-2">
                    {groups[g].map((p) => {
                      const c = company(p.companyId);
                      return (
                        <li key={p.id} className={`flex flex-wrap items-center gap-3 rounded-2xl p-3 ${g === "replied" ? "bg-lilac-soft" : g === "declined" ? "bg-sand opacity-70" : "bg-sand"}`}>
                          <ScoreDots match={p.match} t={t} compact />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{c.name}</div>
                            <div className="truncate text-xs text-muted">
                              {g === "declined" ? p.lostReason ?? "—" : p.contactEmail ? <span className="inline-flex items-center gap-1"><Mail className="size-3" />{p.contactEmail}</span> : t.prospection.contactMissing}
                              {g === "waiting" && p.firstContactAt ? ` · ${daysBetween(p.firstContactAt, now)} ${t.common.days}` : ""}
                            </div>
                          </div>
                          {g === "toContact" && !p.contactEmail && c.domain ? <form action={async () => { "use server"; await enrichContact(id, p.id); }}><Submit className="btn btn-ghost btn-sm"><UserSearch className="size-3.5" />{t.prospection.findContact}</Submit></form> : null}
                          {g === "toContact" ? <form action={removeProspect.bind(null, id, p.id)}><button className="text-xs text-muted hover:text-ember">{t.prospection.remove}</button></form> : null}
                          {g !== "declined" ? <Link href={`/events/${id}/prospection/${p.id}`} className={g === "replied" ? "btn btn-primary btn-sm" : "btn btn-dark btn-sm"}>{g === "toContact" ? t.prospect.draftHandshake : t.prospection.open}<ArrowRight className="size-3.5" /></Link> : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft, ExternalLink, Globe, UserSearch, Sparkles } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { ScoreDots } from "@/components/prospection/score";
import { Chip, Alert } from "@/components/ui/bits";
import { Submit } from "@/components/ui/submit";
import { Composer } from "@/components/outreach/composer";
import { Thread } from "@/components/outreach/thread";
import { ReplyLogger } from "@/components/outreach/reply-logger";
import { ReplyConfirm } from "@/components/outreach/reply-confirm";
import { draftHandshakeAction, updateContact } from "@/app/actions/outreach";
import { enrichContact, markLost, reviewFact } from "@/app/actions/prospection";
import { formatDate } from "@/lib/util";
import { isSponsorStage } from "@/domain/pipeline";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ProspectPage({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  if (!UUID.test(pid)) notFound();
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const data = await withOrg(ctx, async (tx) => {
    const [p] = await tx.select().from(s.prospects).where(and(eq(s.prospects.id, pid), eq(s.prospects.eventId, id)));
    if (!p) return null;
    const [co] = await tx.select().from(s.companies).where(eq(s.companies.id, p.companyId));
    return {
      p, co,
      facts: await tx.select().from(s.companyFacts).where(and(eq(s.companyFacts.companyId, co.id), eq(s.companyFacts.dismissed, false))),
      messages: await tx.select().from(s.messages).where(eq(s.messages.prospectId, p.id)).orderBy(asc(s.messages.createdAt)),
      gmail: (await tx.select().from(s.integrations).where(and(eq(s.integrations.provider, "gmail"), eq(s.integrations.status, "active")))).length > 0,
    };
  });
  if (!data) notFound();
  const { p, co, facts, messages, gmail } = data;
  if (isSponsorStage(p.stage)) redirect(`/events/${id}/sponsors/${p.id}`);

  const draft = [...messages].reverse().find((m) => m.direction === "outbound" && !["sent", "uncertain"].includes(m.status));
  const sentCount = messages.filter((m) => m.direction === "outbound" && m.status === "sent").length;
  const pendingReplies = messages.filter((m) => m.direction === "inbound" && !m.classificationConfirmed);
  const regen = async () => { "use server"; return draftHandshakeAction(pid); };
  const crit = [["audience", p.match.audience], ["territory", p.match.territory], ["fit", p.match.fit]] as const;

  return (
    <div className="space-y-6">
      <Link href={`/events/${id}/prospection`} className="link inline-flex items-center gap-1 text-sm"><ArrowLeft className="size-4" />{t.outreach.back}</Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="h-display text-4xl">{co.name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Chip>{co.sector}</Chip>{co.city ? <span>{co.city}</span> : null}
            <Chip tone="sky">{t.prospection.sources[p.source]}</Chip>
            {co.website ? <a href={co.website} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1"><Globe className="size-3.5" />{co.domain}</a> : null}
          </div>
        </div>
        <ScoreDots match={p.match} t={t} />
      </header>

      {p.stage === "lost" ? <Alert tone="blush">{t.outreach.lost}{p.lostReason ? ` : ${p.lostReason}` : ""}</Alert> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="space-y-6">
          {pendingReplies.length || sentCount ? (
            <section className="card p-6">
              <h3 className="h-display mb-4 text-2xl">{t.prospect.timeline}</h3>
              <Thread messages={messages} t={t} locale={locale} companyName={co.name}>
                {(m) => m.direction === "inbound" && !m.classificationConfirmed && p.stage !== "lost"
                  ? <ReplyConfirm eventId={id} messageId={m.id} suggested={m.classification as never} confidence={(m.classificationConfidence as "low" | "medium" | "high" | null) ?? null} redirectTo={m.classification === "redirect" ? m.escalationReason : null} />
                  : null}
              </Thread>
            </section>
          ) : null}

          {p.stage !== "lost" && (draft || sentCount === 0) ? (
            <section className="card p-6">
              <div className="mb-4 flex items-center gap-2"><h3 className="h-display text-2xl">{sentCount ? t.outreach.whereNext : t.prospect.handshake}</h3>{draft ? <Chip tone={draft.approvedHash === draft.contentHash ? "sage" : "butter"}>{draft.approvedHash === draft.contentHash ? t.common.approved : t.common.draft}</Chip> : null}</div>
              {draft ? (
                <Composer key={`${draft.id}:${draft.revision}`} eventId={id} demoOutbox={!gmail} onRegenerate={draft.kind === "handshake" ? regen : undefined}
                  draft={{ id: draft.id, toEmail: draft.toEmail, subject: draft.subject, body: draft.body, revision: draft.revision, approved: draft.approvedHash === draft.contentHash, escalationReason: draft.escalationReason }} />
              ) : (
                <div className="rounded-2xl bg-sand p-5">
                  <p className="text-sm text-ink-soft">{t.outreach.noDraftYet}</p>
                  <form action={async () => { "use server"; await draftHandshakeAction(pid); }} className="mt-3"><Submit className="btn btn-primary btn-sm"><Sparkles className="size-4" />{t.prospect.draftHandshake}</Submit></form>
                </div>
              )}
            </section>
          ) : null}

          {sentCount > 0 && p.stage !== "lost" ? (
            <section className="card p-6">
              <h3 className="h-display mb-1 text-2xl">{t.prospect.logReply}</h3>
              <p className="mb-4 text-sm text-muted">{gmail ? t.outreach.gmailSync : t.outreach.manualHint}</p>
              <ReplyLogger eventId={id} prospectId={p.id} demo={!gmail} />
            </section>
          ) : null}
        </div>

        <aside className="space-y-6">
          <section className="card p-6">
            <h3 className="h-display mb-3 text-xl">{t.prospect.contact}</h3>
            <form action={updateContact.bind(null, id, p.id)} className="space-y-2">
              <input className="input" name="contactName" defaultValue={p.contactName ?? ""} placeholder={t.prospect.contactName} aria-label={t.prospect.contactName} />
              <input className="input" name="contactRole" defaultValue={p.contactRole ?? ""} placeholder={t.prospect.contactRole} aria-label={t.prospect.contactRole} />
              <input className="input" type="email" name="contactEmail" defaultValue={p.contactEmail ?? ""} placeholder={t.prospect.contactEmail} aria-label={t.prospect.contactEmail} />
              <div className="flex flex-wrap gap-2 pt-1">
                <Submit className="btn btn-dark btn-sm">{t.common.save}</Submit>
              </div>
            </form>
            {co.domain ? <form action={async () => { "use server"; await enrichContact(id, pid); }} className="mt-2"><Submit className="btn btn-ghost btn-sm"><UserSearch className="size-4" />{t.prospection.findContact}</Submit></form> : null}
            {p.notes ? <p className="mt-3 text-xs whitespace-pre-wrap text-muted">{p.notes}</p> : null}
          </section>

          <section className="card p-6">
            <h3 className="h-display mb-3 text-xl">{t.prospect.whyMatch}</h3>
            {p.match.blocked ? <Alert tone="blush">{p.match.blocked}</Alert> : null}
            <ul className="space-y-2 text-sm">
              {crit.map(([k, c]) => (
                <li key={k} className="flex gap-3"><span className="w-20 shrink-0 font-semibold">{t.sponsors.criteria[k]}</span><span className="text-ink-soft"><b>{c.score === null ? "?" : `${c.score}/2`}</b> · {c.reason}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">{t.prospection.recoSub}</p>
          </section>

          <section className="card p-6">
            <h3 className="h-display mb-3 text-xl">{t.sponsors.facts}</h3>
            {co.description ? <p className="mb-3 text-sm text-ink-soft">{co.description}</p> : null}
            {facts.length === 0 ? <p className="text-sm text-muted">{t.sponsors.noFacts}</p> : (
              <ul className="space-y-3">
                {facts.map((f) => (
                  <li key={f.id} className="text-sm">
                    <div className="flex items-start gap-2">
                      <Chip tone={f.verification === "verified" ? "sage" : "butter"}>{f.verification === "verified" ? t.sponsors.verified : t.sponsors.unverified}</Chip>
                      <span className="flex-1">{f.statement}{f.year ? ` (${f.year})` : ""}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 pl-1 text-xs text-muted">
                      {f.sourceUrl ? <a className="link inline-flex items-center gap-1" href={f.sourceUrl} target="_blank" rel="noreferrer">{t.sponsors.source}<ExternalLink className="size-3" /></a> : null}
                      {f.observedOn ? <span>{t.sponsors.observed} {formatDate(f.observedOn, locale)}</span> : null}
                      {f.verification !== "verified" && f.organizationId ? <form action={reviewFact.bind(null, id, f.id, "verify")}><button className="link">{t.prospection.verify}</button></form> : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {p.stage !== "lost" ? (
            <details className="card p-6">
              <summary className="cursor-pointer text-sm font-semibold text-ink-soft">{t.outreach.closeTitle}</summary>
              <form action={markLost.bind(null, id, p.id)} className="mt-3 space-y-2">
                <input className="input" name="reason" placeholder={t.outreach.closeReason} aria-label={t.outreach.closeReason} />
                <Submit className="btn btn-ghost btn-sm">{t.outreach.close}</Submit>
              </form>
            </details>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

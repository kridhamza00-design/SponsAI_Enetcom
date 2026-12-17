import { Sparkles, Bot, PenLine } from "lucide-react";
import { and, eq } from "drizzle-orm";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { getEvent } from "@/lib/events";
import { getSponsor } from "@/lib/sponsors";
import { Thread } from "@/components/outreach/thread";
import { Composer } from "@/components/outreach/composer";
import { ReplyConfirm } from "@/components/outreach/reply-confirm";
import { ReplyLogger } from "@/components/outreach/reply-logger";
import { Copilot } from "@/components/sponsors/copilot";
import { ActionButton } from "@/components/ui/action-button";
import { Alert } from "@/components/ui/bits";
import { tk } from "@/i18n/lookup";
import { draftReplyAction, newBlankDraft } from "@/app/actions/sponsors";

export default async function ConversationPage({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const { ctx, t, locale } = await appContext();
  const ev = await getEvent(ctx, id);
  const sp = await getSponsor(ctx, id, pid);
  const gmail = await withOrg(ctx, async (tx) => (await tx.select({ id: s.integrations.id }).from(s.integrations).where(and(eq(s.integrations.provider, "gmail"), eq(s.integrations.status, "active")))).length > 0);
  const mode = sp.p.modeOverride ?? ev.negotiationMode;
  const draft = sp.draft;
  const aiDraft = async () => { "use server"; return draftReplyAction(id, pid); };
  const blank = async () => { "use server"; await newBlankDraft(id, pid); };
  const closed = sp.p.stage === "lost";

  return (
    <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <div className="space-y-6">
        <section className="card p-6">
          <h3 className="h-display mb-4 text-2xl">{t.prospect.timeline}</h3>
          <Thread messages={sp.messages} t={t} locale={locale} companyName={sp.co.name}>
            {(m) => m.direction === "inbound" && !m.classificationConfirmed && !closed
              ? <ReplyConfirm eventId={id} messageId={m.id} suggested={m.classification as never} confidence={(m.classificationConfidence as "low" | "medium" | "high" | null) ?? null} redirectTo={m.classification === "redirect" ? m.escalationReason : null} />
              : null}
          </Thread>
        </section>

        {!closed ? (
          <section className="card p-6">
            <h3 className="h-display mb-4 text-2xl">{t.sponsor.yourReply}</h3>
            {draft ? (
              <>
                {draft.escalationReason ? <div className="mb-3"><Alert tone="butter">{t.sponsor.escalatedBanner} : {tk(t, draft.escalationReason)}</Alert></div> : null}
                <Composer key={`${draft.id}:${draft.revision}`} eventId={id} demoOutbox={!gmail} onRegenerate={mode !== "manual" ? aiDraft : undefined} regenerateLabel={mode === "autopilot" ? t.sponsor.aiReplyAuto : undefined}
                  draft={{ id: draft.id, toEmail: draft.toEmail, subject: draft.subject, body: draft.body.trim() ? draft.body : "", revision: draft.revision, approved: draft.approvedHash === draft.contentHash }} />
              </>
            ) : (
              <div className="flex flex-wrap gap-2">
                {mode !== "manual" ? <ActionButton action={aiDraft} okText className="btn btn-primary btn-sm" icon={mode === "autopilot" ? <Bot className="size-4" /> : <Sparkles className="size-4" />}>{mode === "autopilot" ? t.sponsor.aiReplyAuto : t.sponsor.aiReply}</ActionButton> : null}
                <ActionButton action={blank} className="btn btn-ghost btn-sm" icon={<PenLine className="size-4" />}>{t.sponsor.writeMyself}</ActionButton>
              </div>
            )}
          </section>
        ) : null}

        {!closed ? (
          <section className="card p-6">
            <h3 className="h-display mb-1 text-2xl">{t.prospect.logReply}</h3>
            <p className="mb-4 text-sm text-muted">{gmail ? t.outreach.gmailSync : t.outreach.manualHint}</p>
            <ReplyLogger eventId={id} prospectId={pid} demo={!gmail} />
          </section>
        ) : null}
      </div>
      <aside className="space-y-6">
        <section className="card p-6">
          <h3 className="h-display mb-2 text-xl">{t.prospect.copilot}</h3>
          <Copilot eventId={id} prospectId={pid} />
        </section>
        <section className="card p-6 text-sm">
          <h3 className="h-display mb-2 text-xl">{t.modes.title}</h3>
          <p className="font-semibold">{t.modes[mode]}</p>
          <p className="text-muted">{t.modes[`${mode}Sub`]}</p>
          {mode === "autopilot" ? <p className="mt-2 text-muted">{sp.p.mandate ? t.modes.neverSigns : t.sponsor.mandateMissing}</p> : null}
        </section>
      </aside>
    </div>
  );
}

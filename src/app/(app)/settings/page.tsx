import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { Mail, RefreshCw, Unplug, UserMinus, Link2, X, Plus } from "lucide-react";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { aiProvider, AI_MODEL, AI_BUDGET_TND } from "@/ai/client";
import { gmailConfigured, gmailRedirectUri } from "@/email/gmail";
import { createInvite, revokeInvite } from "@/app/actions/org";
import { disconnectGmail, syncGmailNow, setDigest, sendDigestNow, addSuppression, removeSuppression, removeMember } from "@/app/actions/settings";
import { ActionButton } from "@/components/ui/action-button";
import { Submit } from "@/components/ui/submit";
import { Alert, Chip, Field, Progress } from "@/components/ui/bits";
import { CopyButton, DigestToggle, ActionForm } from "@/components/settings/client";
import { formatDate, sumMoney, toNumber, cx } from "@/lib/util";
import type { Dict } from "@/i18n";

export const metadata = { title: "Paramètres" };

const FLASH = ["connected", "denied", "state", "scope", "failed", "not_configured"] as const;
type Flash = (typeof FLASH)[number];

function Section({ id, title, sub, children, aside }: { id: string; title: string; sub?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="card scroll-mt-6 p-6 sm:p-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id={`${id}-title`} className="h-display text-2xl">{title}</h2>
          {sub ? <p className="mt-1 text-sm text-muted">{sub}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ gmail?: string }> }) {
  const { ctx, t, locale } = await appContext();
  const { gmail: flashKey } = await searchParams;
  const flash = FLASH.includes(flashKey as Flash) ? (flashKey as Flash) : null;
  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

  const data = await withOrg(ctx, async (tx) => {
    const [org] = await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId));
    const [gmail] = await tx.select().from(s.integrations).where(eq(s.integrations.provider, "gmail"));
    const members = await tx.select({ id: s.memberships.id, userId: s.memberships.userId, role: s.memberships.role, since: s.memberships.createdAt, name: s.users.name, email: s.users.email })
      .from(s.memberships).innerJoin(s.users, eq(s.users.id, s.memberships.userId)).where(eq(s.memberships.organizationId, ctx.orgId)).orderBy(asc(s.memberships.createdAt));
    const invites = await tx.select().from(s.invitations).where(and(isNull(s.invitations.acceptedAt), gt(s.invitations.expiresAt, new Date()))).orderBy(desc(s.invitations.createdAt));
    const usage = await tx.select({ eventId: s.usageEvents.eventId, ops: sql<number>`count(*)::int`, cost: sql<string>`coalesce(sum(${s.usageEvents.costTnd}), 0)::text`, last: sql<Date>`max(${s.usageEvents.createdAt})` })
      .from(s.usageEvents).groupBy(s.usageEvents.eventId);
    const events = await tx.select({ id: s.events.id, name: s.events.name }).from(s.events);
    const suppressions = await tx.select().from(s.suppressions).orderBy(desc(s.suppressions.createdAt));
    const [digest] = await tx.select().from(s.autopilotDigests).orderBy(desc(s.autopilotDigests.day)).limit(1);
    const autopilot = (await tx.execute<{ n: number }>(sql`select count(*)::int as n from events e left join prospects p on p.event_id = e.id where e.negotiation_mode = 'autopilot' or p.mode_override = 'autopilot'`))[0]?.n ?? 0;
    return { org, gmail, members, invites, usage, events, suppressions, digest, autopilot };
  });

  const gm = data.gmail;
  const gmMeta = (gm?.meta ?? {}) as { error?: string | null };
  const gmActive = gm?.status === "active";
  const configured = gmailConfigured();
  const nameOf = (id: string | null) => (id ? data.events.find((e) => e.id === id)?.name ?? "?" : t.settings.usageTable.outside);
  const usageRows = [...data.usage].sort((a, b) => toNumber(b.cost) - toNumber(a.cost));
  const usageTotal = sumMoney(usageRows.map((u) => u.cost));
  const opsTotal = usageRows.reduce((n, u) => n + u.ops, 0);
  const tnd = (v: number) => new Intl.NumberFormat(locale === "fr" ? "fr-TN" : "en-GB", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(v) + " TND";
  const dt = (d: Date | null) => d ? new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: data.org.timezone }).format(d) : t.settings.gmail.never;
  const nav: [string, string][] = [["mailbox", t.settings.sections.mailbox], ["team", t.settings.sections.team], ["autopilot", t.settings.sections.autopilot], ["ai", t.settings.sections.ai], ["opt-out", t.settings.sections.optOut]];

  return (
    <div>
      <h1 className="h-display mb-6 text-4xl sm:text-5xl">{t.settings.title}</h1>
      <nav aria-label={t.settings.title} className="mb-6 flex flex-wrap gap-2">
        {nav.map(([id, label]) => <a key={id} href={`#${id}`} className="rounded-full bg-paper px-4 py-1.5 text-sm text-ink-soft transition hover:bg-sand-deep">{label}</a>)}
      </nav>

      <div className="space-y-6">
        {/* ───── Mailbox ───── */}
        <Section id="mailbox" title={t.settings.gmail.title} sub={t.settings.gmail.sub}
          aside={<Chip tone={!gm ? "butter" : gmActive ? "sage" : "blush"}>{!gm ? t.settings.gmail.chip.demo : gmActive ? t.settings.gmail.chip.active : t.settings.gmail.chip.error}</Chip>}>
          {flash && flash !== "not_configured" ? <div className="mb-4"><Alert tone={flash === "connected" ? "sage" : "ember"}>{t.settings.gmail.flash[flash]}</Alert></div> : null}
          {gm ? (
            <div className="space-y-4">
              {!gmActive || gmMeta.error === "auth" ? <Alert tone="blush">{t.settings.gmail.authLost}</Alert> : gmMeta.error === "sync" ? <Alert tone="butter">{t.settings.gmail.syncFailed}</Alert> : null}
              <dl className="grid gap-4 text-sm sm:grid-cols-3">
                <div><dt className="text-muted">{t.settings.gmail.connectedAs}</dt><dd className="mt-0.5 flex items-center gap-2 font-semibold"><Mail className="size-4 text-muted" aria-hidden />{gm.account}</dd></div>
                <div><dt className="text-muted">{t.settings.gmail.lastSync}</dt><dd className="mt-0.5 font-semibold tabular-nums">{dt(gm.lastSyncAt)}</dd></div>
                <div><dt className="text-muted">{t.settings.sending}</dt><dd className="mt-0.5">{t.settings.gmail.every}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-2">
                {gmActive ? <ActionButton action={syncGmailNow} okText className="btn btn-dark btn-sm" icon={<RefreshCw className="size-4" aria-hidden />}>{t.settings.gmail.syncNow}</ActionButton> : null}
                {configured ? <a href="/api/integrations/gmail/connect" className="btn btn-ghost btn-sm">{t.settings.gmail.reconnect}</a> : null}
                <ActionButton action={disconnectGmail} className="btn btn-ghost btn-sm" icon={<Unplug className="size-4" aria-hidden />}>{t.settings.gmail.disconnect}</ActionButton>
              </div>
              <p className="text-xs text-muted">{t.settings.limits}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <Alert tone="butter">{t.settings.gmail.demo}</Alert>
              {configured ? (
                <div className="flex flex-wrap items-center gap-3">
                  <a href="/api/integrations/gmail/connect" className="btn btn-primary"><Mail className="size-4" aria-hidden />{t.settings.gmail.connect}</a>
                  <p className="text-xs text-muted">{t.settings.gmail.scopes}</p>
                </div>
              ) : (
                <div className="rounded-2xl border border-line bg-sand/60 p-5 text-sm">
                  <p className="font-semibold">{t.settings.gmail.notConfigured}</p>
                  <p className="mt-3 font-medium text-ink-soft">{t.settings.gmail.setupTitle}</p>
                  <ol className="mt-1 list-decimal space-y-1.5 pl-5 text-ink-soft">
                    <li>{t.settings.gmail.setup1}</li>
                    <li>{t.settings.gmail.setup2} <code className="rounded bg-paper px-1.5 py-0.5 text-xs break-all">{gmailRedirectUri()}</code></li>
                    <li>{t.settings.gmail.setup3}</li>
                  </ol>
                </div>
              )}
              <p className="text-xs text-muted">{t.settings.limits}</p>
            </div>
          )}
        </Section>

        {/* ───── Team ───── */}
        <Section id="team" title={t.team.title} sub={t.team.sub}>
          <h3 className="label">{t.team.members}</h3>
          <ul className="mb-6 divide-y divide-line border-y border-line">
            {data.members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                <span aria-hidden className="grid size-9 place-items-center rounded-full bg-sand-deep text-sm font-semibold text-ink-soft">{m.name.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{m.name}{m.userId === ctx.userId ? <span className="ml-1 font-normal text-muted">({t.settings.team.you})</span> : null}</div>
                  <div className="truncate text-xs text-muted">{m.email} · {t.settings.team.joined} {formatDate(m.since, locale)}</div>
                </div>
                <Chip tone={m.role === "owner" ? "ink" : "muted"}>{t.team.role[m.role]}</Chip>
                {m.userId !== ctx.userId ? (
                  <ActionForm action={removeMember}>
                    <input type="hidden" name="id" value={m.id} />
                    <Submit className="btn btn-ghost btn-sm"><UserMinus className="size-4" aria-hidden />{t.settings.team.remove}</Submit>
                  </ActionForm>
                ) : null}
              </li>
            ))}
          </ul>

          {data.invites.length ? (
            <>
              <h3 className="label">{t.team.pending}</h3>
              <ul className="mb-6 space-y-3">
                {data.invites.map((inv) => {
                  const link = `${appUrl}/invite/${inv.token}`;
                  return (
                    <li key={inv.id} className="rounded-2xl border border-line p-4">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-semibold">{inv.email ?? t.settings.team.anyone}</span>
                        <span className="text-xs text-muted">{t.settings.team.expires} {formatDate(inv.expiresAt, locale)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input readOnly value={link} aria-label={t.team.link} className="input min-w-0 flex-1 font-mono text-xs" />
                        <CopyButton value={link} />
                        <form action={revokeInvite}>
                          <input type="hidden" name="id" value={inv.id} />
                          <Submit className="btn btn-ghost btn-sm"><X className="size-4" aria-hidden />{t.settings.team.revoke}</Submit>
                        </form>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}

          <ActionForm action={createInvite} className="flex flex-wrap items-end gap-3">
            <Field label={t.team.inviteEmail} className="min-w-[16rem] flex-1">
              <input type="email" name="email" className="input" autoComplete="off" placeholder="nom@organisation.tn" />
            </Field>
            <Submit className="btn btn-dark"><Link2 className="size-4" aria-hidden />{t.team.invite}</Submit>
          </ActionForm>
        </Section>

        {/* ───── Autopilot ───── */}
        <Section id="autopilot" title={t.settings.digest.title} sub={t.settings.digest.sub}>
          <div className="space-y-4">
            <DigestToggle on={data.org.autopilotDigest} action={setDigest} />
            {!gmActive ? <p className="text-xs text-muted">{t.settings.digest.needsMailbox}</p> : null}
            <p className="text-sm text-ink-soft">{t.settings.digest.rules}</p>
            <div className="rounded-2xl border border-line p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{t.settings.digest.last}{data.digest ? <span className="ml-2 font-normal text-muted tabular-nums">{formatDate(data.digest.day, locale)}</span> : null}</h3>
                {data.autopilot > 0 ? <ActionButton action={sendDigestNow} okText className="btn btn-ghost btn-sm">{t.settings.digest.runNow}</ActionButton> : null}
              </div>
              {data.digest ? <DigestView d={data.digest} t={t} /> : <p className="text-sm text-muted">{t.settings.digest.none}</p>}
            </div>
          </div>
        </Section>

        {/* ───── AI ───── */}
        <Section id="ai" title={t.settings.usage} aside={<Chip tone={aiProvider() === "mock" ? "butter" : "sage"}>{aiProvider() === "mock" ? t.common.aiMock : `${t.common.aiLive} · ${AI_MODEL}`}</Chip>}>
          {aiProvider() === "mock" ? <div className="mb-4"><Alert tone="butter">{t.settings.mockExplain}</Alert></div> : null}
          {usageRows.length === 0 ? <p className="text-sm text-muted">{t.settings.usageTable.empty}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th scope="col" className="py-2 pr-3 font-medium">{t.settings.usageTable.event}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">{t.settings.usageTable.ops}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-medium">{t.settings.usageTable.cost}</th>
                    <th scope="col" className="w-48 py-2 font-medium">{t.settings.usageTable.budget}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {usageRows.map((u) => {
                    const cost = toNumber(u.cost);
                    return (
                      <tr key={u.eventId ?? "none"}>
                        <th scope="row" className="py-3 pr-3 text-left font-medium">{nameOf(u.eventId)}</th>
                        <td className="py-3 pr-3 text-right tabular-nums">{u.ops.toLocaleString(locale)}</td>
                        <td className="py-3 pr-3 text-right tabular-nums">{tnd(cost)}</td>
                        <td className="py-3">
                          {u.eventId ? (
                            <div className="flex items-center gap-2">
                              <Progress value={cost / AI_BUDGET_TND} tone={cost >= AI_BUDGET_TND * 0.8 ? "ember" : "ink"} label={`${nameOf(u.eventId)} ${t.settings.usageTable.budget}`} />
                              <span className="shrink-0 text-xs text-muted tabular-nums">{Math.round((cost / AI_BUDGET_TND) * 100)} %</span>
                            </div>
                          ) : <span className="text-xs text-muted">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-line font-semibold">
                    <th scope="row" className="py-3 pr-3 text-left">{t.settings.usageTable.total}</th>
                    <td className="py-3 pr-3 text-right tabular-nums">{opsTotal.toLocaleString(locale)}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{tnd(usageTotal)}</td>
                    <td className="py-3 text-xs font-normal text-muted tabular-nums">{t.settings.usageTable.perEvent} {tnd(AI_BUDGET_TND)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Section>

        {/* ───── Opt-out ───── */}
        <Section id="opt-out" title={t.settings.suppressions} sub={t.settings.optOut.sub}>
          <ActionForm action={addSuppression} className="mb-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label={t.settings.optOut.email}><input type="email" name="email" required className="input" autoComplete="off" /></Field>
            <Field label={t.settings.optOut.reason}><input name="reason" className="input" maxLength={200} /></Field>
            <Submit className="btn btn-dark"><Plus className="size-4" aria-hidden />{t.settings.optOut.add}</Submit>
          </ActionForm>
          {data.suppressions.length === 0 ? <p className="text-sm text-muted">{t.settings.noSuppressions}</p> : (
            <ul className="divide-y divide-line border-y border-line">
              {data.suppressions.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{x.email}</span>
                  <span className="text-muted">{x.reason}</span>
                  <span className="text-xs text-muted tabular-nums">{formatDate(x.createdAt, locale)}</span>
                  <form action={removeSuppression}>
                    <input type="hidden" name="id" value={x.id} />
                    <Submit className="btn btn-ghost btn-sm">{t.settings.optOut.remove}</Submit>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

function DigestView({ d, t }: { d: typeof s.autopilotDigests.$inferSelect; t: Dict }) {
  const c = d.content;
  const cols: [string, number][] = [[t.settings.digest.sent, c.sent.length], [t.settings.digest.escalated, c.escalated.length], [t.settings.digest.waiting, c.waiting.length]];
  const link = (e: string, p: string) => `/events/${e}/sponsors/${p}/conversation`;
  const empty = !c.sent.length && !c.escalated.length && !c.waiting.length;
  return (
    <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-3 gap-3">
        {cols.map(([label, n]) => (
          <div key={label} className="rounded-xl bg-sand/60 px-3 py-2.5">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      {empty ? <p className="text-muted">{t.settings.digest.nothing}</p> : (
        <ul className="space-y-1.5">
          {c.sent.map((m, i) => <li key={`s${i}`}><a className="link" href={link(m.eventId, m.prospectId)}>{m.company}</a> <span className="text-muted">{m.subject}</span></li>)}
          {c.escalated.map((m, i) => <li key={`e${i}`}><a className="link" href={link(m.eventId, m.prospectId)}>{m.company}</a> <span className="text-muted">{m.reason}</span></li>)}
          {c.waiting.map((m, i) => <li key={`w${i}`}><a className="link" href={link(m.eventId, m.prospectId)}>{m.company}</a> <span className="text-muted">{t.settings.digest.waiting}</span></li>)}
        </ul>
      )}
      <p className={cx("text-xs", d.emailedAt ? "text-sage" : "text-muted")}>{d.emailedAt ? `${t.settings.digest.emailedTo} ${d.emailedTo.join(", ")}` : t.settings.digest.notEmailed}</p>
    </div>
  );
}

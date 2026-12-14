import "server-only";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { cache } from "react";
import { notFound } from "next/navigation";
import { withOrg, schema as s, type OrgContext } from "@/db";
import { SPONSOR_STAGES, isSponsorStage } from "@/domain/pipeline";
import { sumMoney } from "@/lib/util";

const UUID = /^[0-9a-f-]{36}$/i;

/** Everything the sponsor pages show, loaded once per request. */
export const getSponsor = cache(async (ctx: OrgContext, eventId: string, prospectId: string) => {
  if (!UUID.test(prospectId)) notFound();
  const data = await withOrg(ctx, async (tx) => {
    const [p] = await tx.select().from(s.prospects).where(and(eq(s.prospects.id, prospectId), eq(s.prospects.eventId, eventId)));
    if (!p) return null;
    const [co] = await tx.select().from(s.companies).where(eq(s.companies.id, p.companyId));
    const messages = await tx.select().from(s.messages).where(eq(s.messages.prospectId, p.id)).orderBy(asc(s.messages.createdAt));
    const quals = await tx.select().from(s.qualifications).where(eq(s.qualifications.prospectId, p.id)).orderBy(desc(s.qualifications.version));
    const dossiers = await tx.select().from(s.dossierVersions).where(eq(s.dossierVersions.prospectId, p.id)).orderBy(desc(s.dossierVersions.version));
    const links = dossiers.length ? await tx.select().from(s.shareLinks).where(inArray(s.shareLinks.dossierVersionId, dossiers.map((d) => d.id))).orderBy(desc(s.shareLinks.createdAt)) : [];
    const [deal] = await tx.select().from(s.deals).where(and(eq(s.deals.prospectId, p.id), ne(s.deals.status, "cancelled"))).orderBy(desc(s.deals.createdAt)).limit(1);
    const payments = deal ? await tx.select().from(s.payments).where(eq(s.payments.dealId, deal.id)).orderBy(desc(s.payments.receivedOn)) : [];
    const facts = await tx.select().from(s.companyFacts).where(and(eq(s.companyFacts.companyId, co.id), eq(s.companyFacts.dismissed, false)));
    return { p, co, messages, quals, dossiers, links, deal: deal ?? null, payments, facts };
  });
  if (!data) notFound();
  const sent = data.messages.filter((m) => m.direction === "inbound" || m.status === "sent");
  const draft = [...data.messages].reverse().find((m) => m.direction === "outbound" && !["sent", "uncertain"].includes(m.status)) ?? null;
  return {
    ...data, sent, draft,
    received: sumMoney(data.payments.map((x) => x.amount)),
    lastAt: sent.length ? (sent[sent.length - 1].sentAt ?? sent[sent.length - 1].createdAt) : null,
    isSponsor: isSponsorStage(data.p.stage),
  };
});

export async function listSponsors(ctx: OrgContext, eventId: string) {
  return withOrg(ctx, async (tx) => {
    const ps = await tx.select().from(s.prospects).where(and(eq(s.prospects.eventId, eventId), inArray(s.prospects.stage, [...SPONSOR_STAGES])));
    if (!ps.length) return [];
    const ids = ps.map((p) => p.id);
    const cos = await tx.select().from(s.companies).where(inArray(s.companies.id, ps.map((p) => p.companyId)));
    const deals = await tx.select().from(s.deals).where(and(inArray(s.deals.prospectId, ids), ne(s.deals.status, "cancelled")));
    const pays = deals.length ? await tx.select().from(s.payments).where(inArray(s.payments.dealId, deals.map((d) => d.id))) : [];
    const msgs = await tx.select({ prospectId: s.messages.prospectId, direction: s.messages.direction, status: s.messages.status, createdAt: s.messages.createdAt, sentAt: s.messages.sentAt, escalationReason: s.messages.escalationReason, confirmed: s.messages.classificationConfirmed })
      .from(s.messages).where(inArray(s.messages.prospectId, ids));
    return ps.map((p) => {
      const deal = deals.find((d) => d.prospectId === p.id) ?? null;
      const mine = msgs.filter((m) => m.prospectId === p.id);
      const real = mine.filter((m) => m.direction === "inbound" || m.status === "sent");
      const last = real.sort((a, b) => +(b.sentAt ?? b.createdAt) - +(a.sentAt ?? a.createdAt))[0];
      const draft = mine.find((m) => m.direction === "outbound" && ["draft", "approved"].includes(m.status));
      return {
        p, co: cos.find((c) => c.id === p.companyId)!, deal,
        received: deal ? sumMoney(pays.filter((x) => x.dealId === deal.id).map((x) => x.amount)) : 0,
        lastAt: last ? (last.sentAt ?? last.createdAt) : null,
        awaitingUs: last?.direction === "inbound", draft: !!draft, escalated: !!draft?.escalationReason,
      };
    });
  });
}

import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { withOrg, schema as s, type OrgContext } from "@/db";
import { computeDashboard } from "@/domain/dashboard";
import { toNumber } from "@/lib/util";

/** Scope: "current" (events not closed), "all", or one event id. */
export async function loadDashboard(ctx: OrgContext, scope: string) {
  return withOrg(ctx, async (tx) => {
    const allEvents = await tx.select({
      id: s.events.id, name: s.events.name, status: s.events.status, startsOn: s.events.startsOn,
      targetAmount: s.events.targetAmount, briefConfirmedAt: s.events.briefConfirmedAt, currency: s.events.currency,
    }).from(s.events).orderBy(desc(s.events.startsOn));
    const inScope = scope === "all" ? allEvents
      : scope === "current" ? allEvents.filter((e) => e.status !== "closed")
      : allEvents.filter((e) => e.id === scope);
    const eventIds = inScope.map((e) => e.id);
    const prospects = eventIds.length ? await tx.select({
      id: s.prospects.id, eventId: s.prospects.eventId, company: s.companies.name, stage: s.prospects.stage,
      firstContactAt: s.prospects.firstContactAt, stageChangedAt: s.prospects.stageChangedAt,
    }).from(s.prospects).innerJoin(s.companies, eq(s.companies.id, s.prospects.companyId)).where(inArray(s.prospects.eventId, eventIds)) : [];
    const pIds = prospects.map((p) => p.id);
    const deals = pIds.length ? await tx.select().from(s.deals).where(inArray(s.deals.prospectId, pIds)) : [];
    const dIds = deals.map((d) => d.id);
    const payments = dIds.length ? await tx.select({ dealId: s.payments.dealId, amount: s.payments.amount, receivedOn: s.payments.receivedOn }).from(s.payments).where(inArray(s.payments.dealId, dIds)) : [];
    const messages = pIds.length ? await tx.select({
      id: s.messages.id, prospectId: s.messages.prospectId, direction: s.messages.direction, status: s.messages.status,
      classification: s.messages.classification, classificationConfirmed: s.messages.classificationConfirmed, sentAt: s.messages.sentAt, createdAt: s.messages.createdAt,
    }).from(s.messages).where(inArray(s.messages.prospectId, pIds)) : [];
    const dossiers = pIds.length ? await tx.select({ prospectId: s.dossierVersions.prospectId, status: s.dossierVersions.status, sentAt: s.dossierVersions.sentAt })
      .from(s.dossierVersions).where(inArray(s.dossierVersions.prospectId, pIds)) : [];

    const data = computeDashboard({
      now: new Date(),
      events: inScope.map((e) => ({ id: e.id, name: e.name, status: e.status, startsOn: e.startsOn, targetAmount: toNumber(e.targetAmount), briefConfirmed: !!e.briefConfirmedAt })),
      prospects,
      deals: deals.map((d) => ({
        id: d.id, prospectId: d.prospectId, status: d.status, proposed: toNumber(d.proposedAmount), contracted: toNumber(d.contractedAmount),
        inKind: toNumber(d.inKindValue), createdAt: d.createdAt, signedAt: d.signedAt, dueOn: d.dueOn,
      })),
      payments: payments.map((p) => ({ dealId: p.dealId, amount: toNumber(p.amount), receivedOn: p.receivedOn })),
      messages, dossiers,
    });
    const currency = inScope[0]?.currency ?? allEvents[0]?.currency ?? "TND";
    return { data, events: allEvents.map((e) => ({ id: e.id, name: e.name, status: e.status })), scopeCount: inScope.length, currency };
  });
}

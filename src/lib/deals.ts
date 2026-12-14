import "server-only";
import { and, desc, eq, inArray, or, gt, isNull } from "drizzle-orm";
import { withOrg, schema as s, type OrgContext } from "@/db";
import { sumMoney, toNumber } from "@/lib/util";

export type DealStatus = (typeof s.dealStatusEnum.enumValues)[number];
export const DEAL_ORDER: DealStatus[] = ["negotiating", "proposed", "agreed", "signed", "cancelled"];

export type DealRow = {
  id: string; title: string; status: DealStatus; currency: string; dueOn: string | null; signedAt: Date | null; createdAt: Date;
  proposed: number; contracted: number; received: number; outstanding: number; inKind: number; overdue: boolean;
  prospectId: string; eventId: string; eventName: string; companyName: string; paymentsCount: number;
};

export type PaymentRow = { id: string; amount: number; currency: string; kind: string; receivedOn: string; reference: string | null; companyName: string; eventId: string; prospectId: string };

/** Deals with their three money figures kept apart: proposed (offer), contracted (signed), received (payments). */
export async function listDeals(ctx: OrgContext, opts: { eventId?: string } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  return withOrg(ctx, async (tx) => {
    const rows = await tx.select({ d: s.deals, eventId: s.prospects.eventId, eventName: s.events.name, companyName: s.companies.name })
      .from(s.deals)
      .innerJoin(s.prospects, eq(s.prospects.id, s.deals.prospectId))
      .innerJoin(s.events, eq(s.events.id, s.prospects.eventId))
      .innerJoin(s.companies, eq(s.companies.id, s.prospects.companyId))
      .where(opts.eventId ? eq(s.prospects.eventId, opts.eventId) : undefined)
      .orderBy(desc(s.deals.createdAt));
    const ids = rows.map((r) => r.d.id);
    const pays = ids.length ? await tx.select().from(s.payments).where(inArray(s.payments.dealId, ids)).orderBy(desc(s.payments.receivedOn), desc(s.payments.createdAt)) : [];
    const deals: DealRow[] = rows.map(({ d, eventId, eventName, companyName }) => {
      const mine = pays.filter((p) => p.dealId === d.id);
      const received = sumMoney(mine.map((p) => p.amount));
      const contracted = d.status === "signed" ? toNumber(d.contractedAmount) : 0;
      const outstanding = Math.max(0, sumMoney([contracted, -received]));
      return {
        id: d.id, title: d.title, status: d.status, currency: d.currency, dueOn: d.dueOn, signedAt: d.signedAt, createdAt: d.createdAt,
        // An agreed deal carries its agreed amount as the offer until the contract is signed.
        proposed: d.status === "agreed" ? toNumber(d.contractedAmount) : toNumber(d.proposedAmount),
        contracted, received, outstanding, inKind: toNumber(d.inKindValue),
        overdue: d.status === "signed" && outstanding > 0 && !!d.dueOn && d.dueOn < today,
        prospectId: d.prospectId, eventId, eventName, companyName, paymentsCount: mine.length,
      };
    });
    deals.sort((a, b) => DEAL_ORDER.indexOf(a.status) - DEAL_ORDER.indexOf(b.status) || b.proposed - a.proposed);
    const payments: PaymentRow[] = pays.slice(0, 8).map((p) => {
      const d = deals.find((x) => x.id === p.dealId)!;
      return { id: p.id, amount: toNumber(p.amount), currency: p.currency, kind: p.kind, receivedOn: p.receivedOn, reference: p.reference, companyName: d.companyName, eventId: d.eventId, prospectId: d.prospectId };
    });
    return { deals, payments, paymentsTotal: pays.length };
  });
}

export function dealTotals(deals: DealRow[], allPaymentsCount: number) {
  const open = deals.filter((d) => d.status === "proposed" || d.status === "negotiating" || d.status === "agreed");
  const signed = deals.filter((d) => d.status === "signed");
  const live = deals.filter((d) => d.status !== "cancelled");
  return {
    proposed: sumMoney(open.map((d) => d.proposed)), openCount: open.length,
    contracted: sumMoney(signed.map((d) => d.contracted)), signedCount: signed.length,
    received: sumMoney(deals.map((d) => d.received)), paymentsCount: allPaymentsCount,
    outstanding: sumMoney(signed.map((d) => d.outstanding)), overdueCount: signed.filter((d) => d.overdue).length,
    inKind: sumMoney(live.map((d) => d.inKind)),
  };
}

/** Counterpart inventory for one event: committed, reserved (unexpired) and still available. */
export async function counterpartStock(ctx: OrgContext, eventId: string) {
  return withOrg(ctx, async (tx) => {
    const benefits = await tx.select().from(s.benefits).where(eq(s.benefits.eventId, eventId)).orderBy(s.benefits.createdAt);
    if (!benefits.length) return [];
    const res = await tx.select().from(s.reservations).where(and(
      inArray(s.reservations.benefitId, benefits.map((b) => b.id)),
      or(eq(s.reservations.status, "committed"), and(eq(s.reservations.status, "reserved"), or(isNull(s.reservations.expiresAt), gt(s.reservations.expiresAt, new Date())))),
    ));
    return benefits.map((b) => {
      const committed = res.filter((r) => r.benefitId === b.id && r.status === "committed").reduce((a, r) => a + r.quantity, 0);
      const reserved = res.filter((r) => r.benefitId === b.id && r.status === "reserved").reduce((a, r) => a + r.quantity, 0);
      return { id: b.id, name: b.name, total: b.quantityTotal, exclusive: b.exclusive, committed, reserved, left: Math.max(0, b.quantityTotal - committed - reserved) };
    });
  });
}

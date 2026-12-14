import "server-only";
import { and, eq, inArray, or, gt, isNull } from "drizzle-orm";
import { schema as s, type Tx } from "@/db";

/** Units held per counterpart (committed, or reserved and not expired), optionally excluding one deal. */
export async function heldByBenefit(tx: Tx, benefitIds: string[], excludeDealId?: string) {
  if (!benefitIds.length) return new Map<string, number>();
  const rows = await tx.select().from(s.reservations).where(and(
    inArray(s.reservations.benefitId, benefitIds),
    or(eq(s.reservations.status, "committed"), and(eq(s.reservations.status, "reserved"), or(isNull(s.reservations.expiresAt), gt(s.reservations.expiresAt, new Date())))),
  ));
  const m = new Map<string, number>();
  for (const r of rows) if (r.dealId !== excludeDealId) m.set(r.benefitId, (m.get(r.benefitId) ?? 0) + r.quantity);
  return m;
}

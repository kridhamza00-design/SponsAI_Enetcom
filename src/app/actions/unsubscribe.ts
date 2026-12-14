"use server";
import { eq } from "drizzle-orm";
import { withOrg, schema as s } from "@/db";
import { readUnsubscribeToken } from "@/lib/unsubscribe";

/** Public: the signed token names the organisation and the address, so no session is needed. */
export async function confirmUnsubscribe(token: string): Promise<{ ok: boolean }> {
  const v = readUnsubscribeToken(token);
  if (!v) return { ok: false };
  await withOrg({ orgId: v.orgId, userId: "" }, async (tx) => {
    const [org] = await tx.select({ id: s.organizations.id }).from(s.organizations).where(eq(s.organizations.id, v.orgId));
    if (!org) return;
    await tx.insert(s.suppressions).values({ organizationId: v.orgId, email: v.email, reason: "Lien de désinscription" }).onConflictDoNothing();
    await tx.insert(s.activities).values({ organizationId: v.orgId, type: "unsubscribe", summary: `${v.email} s'est désinscrit via le lien de l'email` });
  });
  return { ok: true };
}

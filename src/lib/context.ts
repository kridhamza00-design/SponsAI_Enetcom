import "server-only";
import { cache } from "react";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requireSession } from "./session";
import { getDict } from "@/i18n/server";
import { withOrg, schema as s } from "@/db";

/** A removed member's session stops working at the next request, not when the cookie expires. */
const isMember = cache(async (orgId: string, userId: string) =>
  withOrg({ orgId, userId }, async (tx) => (await tx.select({ id: s.memberships.id }).from(s.memberships)
    .where(and(eq(s.memberships.organizationId, orgId), eq(s.memberships.userId, userId))).limit(1)).length > 0));

/** Session + organization scope + dictionary for a server page or action. */
export async function appContext() {
  const session = await requireSession();
  if (!(await isMember(session.orgId, session.userId))) redirect("/login");
  const { t, locale } = await getDict();
  return { session, ctx: { orgId: session.orgId, userId: session.userId }, t, locale };
}

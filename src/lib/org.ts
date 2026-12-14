import "server-only";
import { eq } from "drizzle-orm";
import { withOrg, schema as s, type OrgContext } from "@/db";
export async function getOrg(ctx: OrgContext) {
  const [org] = await withOrg(ctx, (tx) => tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId)));
  return org;
}

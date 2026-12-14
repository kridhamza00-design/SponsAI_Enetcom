import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { withOrg, schema as s, type OrgContext } from "@/db";

export const getEvent = cache(async (ctx: OrgContext, id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [ev] = await withOrg(ctx, (tx) => tx.select().from(s.events).where(eq(s.events.id, id)));
  if (!ev) notFound();
  return ev;
});

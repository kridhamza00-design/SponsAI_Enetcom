import "server-only";
import { requireSession } from "./session";
import { getDict } from "@/i18n/server";

/** Session + organization scope + dictionary for a server page or action. */
export async function appContext() {
  const session = await requireSession();
  const { t, locale } = await getDict();
  return { session, ctx: { orgId: session.orgId, userId: session.userId }, t, locale };
}

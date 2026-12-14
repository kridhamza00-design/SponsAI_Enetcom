import { cookies } from "next/headers";
import { withOrg, schema as s } from "@/db";
import { getSession } from "@/lib/session";
import { encryptSecret } from "@/lib/crypto";
import { exchangeCode, GmailAuthError, type GmailSecret } from "@/email/gmail";

const back = (q: string) => new Response(null, { status: 303, headers: { location: `/settings?gmail=${q}#mailbox` } });

/** Google redirects here. Stores the refresh token encrypted, one mailbox per organisation. */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return new Response(null, { status: 303, headers: { location: "/login" } });
  const url = new URL(req.url);
  const jar = await cookies();
  const [state, orgId] = (jar.get("gmail_oauth")?.value ?? "").split(".");
  jar.delete({ name: "gmail_oauth", path: "/api/integrations/gmail" });
  if (url.searchParams.get("error")) return back("denied");
  const code = url.searchParams.get("code");
  if (!code || !state || state !== url.searchParams.get("state") || orgId !== session.orgId) return back("state");
  try {
    const { refreshToken, email, historyId } = await exchangeCode(code);
    const secret: GmailSecret = { refreshToken };
    const ctx = { orgId: session.orgId, userId: session.userId };
    await withOrg(ctx, async (tx) => {
      const values = { account: email, secretEnc: encryptSecret(JSON.stringify(secret)), status: "active", meta: { historyId, connectedBy: session.userId }, lastSyncAt: null };
      await tx.insert(s.integrations).values({ organizationId: ctx.orgId, provider: "gmail", ...values })
        .onConflictDoUpdate({ target: [s.integrations.organizationId, s.integrations.provider], set: values });
      await tx.insert(s.activities).values({ organizationId: ctx.orgId, actorId: ctx.userId, type: "integration", summary: `${session.name} a connecté la boîte Gmail ${email}` });
    });
    return back("connected");
  } catch (e) {
    return back(e instanceof GmailAuthError && e.message === "missing_scope" ? "scope" : "failed");
  }
}

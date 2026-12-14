import { cookies } from "next/headers";
import { getSession } from "@/lib/session";
import { gmailAuthUrl, gmailConfigured } from "@/email/gmail";
import { randomToken } from "@/lib/util";

const back = (q: string) => new Response(null, { status: 303, headers: { location: `/settings?gmail=${q}#mailbox` } });

/** Starts Google's consent screen. The state value ties the callback to this browser and organisation. */
export async function GET() {
  const session = await getSession();
  if (!session) return new Response(null, { status: 303, headers: { location: "/login" } });
  if (!gmailConfigured()) return back("not_configured");
  const state = randomToken(24);
  (await cookies()).set("gmail_oauth", `${state}.${session.orgId}`, {
    httpOnly: true, secure: (process.env.APP_URL ?? "").startsWith("https://"), sameSite: "lax", path: "/api/integrations/gmail", maxAge: 600,
  });
  return new Response(null, { status: 303, headers: { location: gmailAuthUrl(state) } });
}

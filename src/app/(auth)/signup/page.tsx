import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getDict } from "@/i18n/server";
import { Providers } from "@/components/providers";
import { SignupForm } from "@/components/auth/forms";

export const metadata = { title: "Inscription" };
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  const { t } = await getDict();
  const { invite } = await searchParams;
  let orgName: string | undefined;
  if (invite) {
    const rows = await db.execute<{ org_name: string }>(sql`select org_name from invitation_by_token(${invite}) where accepted_at is null and expires_at > now()`);
    orgName = rows[0]?.org_name;
  }
  return (
    <Providers>
      <h1 className="h-display text-4xl">{t.auth.signupTitle}</h1>
      <p className="mt-2 mb-8 text-muted">{t.auth.signupSub}</p>
      <SignupForm invite={orgName ? invite : undefined} orgName={orgName} />
    </Providers>
  );
}

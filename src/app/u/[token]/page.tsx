import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { withOrg, schema as s } from "@/db";
import { getDict } from "@/i18n/server";
import { readUnsubscribeToken } from "@/lib/unsubscribe";
import { confirmUnsubscribe } from "@/app/actions/unsubscribe";
import { Logo } from "@/components/logo";
import { Submit } from "@/components/ui/submit";

export const metadata = { title: "Désinscription", robots: { index: false } };

/**
 * Public opt-out page linked from every outgoing email. Opening the link changes nothing: the recipient confirms
 * with a button, so mail scanners that follow links cannot unsubscribe anyone.
 */
export default async function UnsubscribePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const { done } = await searchParams;
  const { t } = await getDict();
  const v = readUnsubscribeToken(token);
  const org = v ? (await withOrg({ orgId: v.orgId, userId: "" }, (tx) => tx.select({ name: s.organizations.name }).from(s.organizations).where(eq(s.organizations.id, v.orgId))))[0] : null;
  const action = async () => {
    "use server";
    await confirmUnsubscribe(token);
    redirect(`/u/${encodeURIComponent(token)}?done=1`);
  };
  return (
    <main className="grid min-h-screen place-items-center px-6 py-12">
      <div className="card w-full max-w-md p-8">
        <Logo />
        <h1 className="h-display mt-8 text-3xl">{t.unsubscribe.title}</h1>
        {!v || !org ? <p className="mt-3 text-ink-soft">{t.unsubscribe.invalid}</p>
          : done ? <p role="status" className="mt-3 text-ink-soft">{t.unsubscribe.done.replace("{org}", org.name)}</p>
          : (
            <form action={action} className="mt-4 space-y-5">
              <p className="text-ink-soft">{t.unsubscribe.confirm.replace("{org}", org.name)} : <span className="font-semibold text-ink">{v.email}</span></p>
              <Submit className="btn btn-dark">{t.unsubscribe.button}</Submit>
            </form>
          )}
      </div>
    </main>
  );
}

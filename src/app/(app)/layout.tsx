import { desc, eq } from "drizzle-orm";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { Providers } from "@/components/providers";
import { Sidebar } from "@/components/shell/sidebar";
import { Assistant } from "@/components/assistant/assistant";
import { redirect } from "next/navigation";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, ctx } = await appContext();
  const { org, events } = await withOrg(ctx, async (tx) => ({
    org: (await tx.select({ name: s.organizations.name }).from(s.organizations).where(eq(s.organizations.id, ctx.orgId)))[0],
    events: await tx.select({ id: s.events.id, name: s.events.name, status: s.events.status }).from(s.events).orderBy(desc(s.events.createdAt)),
  }));
  if (!org) redirect("/login");
  return (
    <Providers>
      <Sidebar orgName={org.name} userName={session.name} events={events.filter((e) => e.status !== "closed")} />
      <div className="lg:pl-[17.5rem]">
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <Assistant />
    </Providers>
  );
}

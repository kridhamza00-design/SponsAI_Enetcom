"use server";
import { z } from "zod";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { decryptSecret } from "@/lib/crypto";
import { revokeToken, type GmailSecret } from "@/email/gmail";
import { syncGmail, runDigest } from "@/server/jobs";

type R = { error?: string; ok?: string };

export async function disconnectGmail(): Promise<R> {
  const { ctx, session } = await appContext();
  const row = await withOrg(ctx, async (tx) => {
    const [g] = await tx.select().from(s.integrations).where(eq(s.integrations.provider, "gmail"));
    if (!g) return null;
    await tx.delete(s.integrations).where(eq(s.integrations.id, g.id));
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, actorId: ctx.userId, type: "integration", summary: `${session.name} a déconnecté la boîte Gmail ${g.account ?? ""}`.trim() });
    return g;
  });
  if (row?.secretEnc) {
    try { await revokeToken((JSON.parse(decryptSecret(row.secretEnc)) as GmailSecret).refreshToken); } catch { /* already unusable */ }
  }
  revalidatePath("/", "layout");
  return { ok: "settings.gmail.disconnected" };
}

export async function syncGmailNow(): Promise<R> {
  const { ctx } = await appContext();
  const r = await syncGmail(ctx.orgId);
  revalidatePath("/", "layout");
  if (r.error === "auth") return { error: "settings.gmail.authLost" };
  if (r.error) return { error: "settings.gmail.syncFailed" };
  return { ok: r.imported ? "settings.gmail.syncedSome" : "settings.gmail.syncedNone" };
}

export async function setDigest(on: boolean) {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.update(s.organizations).set({ autopilotDigest: !!on }).where(eq(s.organizations.id, ctx.orgId)));
  revalidatePath("/settings");
}

/** Rebuilds yesterday's digest now and emails it when a mailbox is connected and the digest is on. */
export async function sendDigestNow(): Promise<R> {
  const { ctx } = await appContext();
  const row = await runDigest(ctx.orgId, { force: true });
  revalidatePath("/settings");
  if (!row) return { error: "common.error" };
  return { ok: row.emailedAt ? "settings.digest.emailed" : "settings.digest.built" };
}

export async function addSuppression(form: FormData): Promise<R> {
  const { ctx, session } = await appContext();
  const d = z.object({ email: z.email(), reason: z.string().trim().max(200) }).safeParse({ email: String(form.get("email") ?? "").trim().toLowerCase(), reason: String(form.get("reason") ?? "") });
  if (!d.success) return { error: "settings.optOut.invalid" };
  await withOrg(ctx, async (tx) => {
    await tx.insert(s.suppressions).values({ organizationId: ctx.orgId, email: d.data.email, reason: d.data.reason || `Ajouté par ${session.name}` }).onConflictDoNothing();
  });
  revalidatePath("/settings");
  return {};
}

export async function removeSuppression(form: FormData) {
  const { ctx } = await appContext();
  const id = z.uuid().parse(form.get("id"));
  await withOrg(ctx, (tx) => tx.delete(s.suppressions).where(eq(s.suppressions.id, id)));
  revalidatePath("/settings");
}

/** Removes a member. Nobody removes themselves here, and the workspace always keeps one owner. */
export async function removeMember(form: FormData): Promise<R> {
  const { ctx, session } = await appContext();
  const id = z.uuid().parse(form.get("id"));
  const res = await withOrg(ctx, async (tx) => {
    const [m] = await tx.select().from(s.memberships).where(and(eq(s.memberships.id, id), eq(s.memberships.organizationId, ctx.orgId)));
    if (!m) return { error: "common.error" };
    if (m.userId === ctx.userId) return { error: "settings.team.notSelf" };
    if (m.role === "owner") {
      const others = await tx.select({ id: s.memberships.id }).from(s.memberships).where(and(eq(s.memberships.organizationId, ctx.orgId), eq(s.memberships.role, "owner"), ne(s.memberships.id, id)));
      if (!others.length) return { error: "settings.team.lastOwner" };
    }
    const [u] = await tx.select({ name: s.users.name }).from(s.users).where(eq(s.users.id, m.userId));
    await tx.delete(s.memberships).where(eq(s.memberships.id, id));
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, actorId: ctx.userId, type: "member_removed", summary: `${session.name} a retiré ${u?.name ?? "un membre"} de l'équipe` });
    return {};
  });
  revalidatePath("/settings");
  return res;
}

"use server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { db, withOrg, withUser, schema as s } from "@/db";
import { createSession, destroySession, getSession } from "@/lib/session";

export type FormState = { error?: string; fields?: Record<string, string> } | undefined;

const SignupSchema = z.object({
  name: z.string().trim().min(2),
  email: z.email().trim().toLowerCase(),
  password: z.string().min(8),
  orgName: z.string().trim().min(2),
  invite: z.string().optional(),
});

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const raw = Object.fromEntries(form) as Record<string, string>;
  const invite = raw.invite || undefined;
  const parsed = SignupSchema.safeParse({ ...raw, orgName: invite ? "invited" : raw.orgName, invite });
  if (!parsed.success) return { error: "auth.passwordRule", fields: raw };
  const { name, email, password, orgName } = parsed.data;

  const existing = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, email));
  if (existing.length) return { error: "auth.exists", fields: raw };

  const [user] = await db.insert(s.users).values({ name, email, passwordHash: await bcrypt.hash(password, 10) }).returning();

  if (invite) {
    const orgId = await acceptInvitation(invite, user.id, email);
    if (!orgId) return { error: "invite.invalid", fields: raw };
    const [org] = await withOrg({ orgId, userId: user.id }, (tx) => tx.select().from(s.organizations).where(eq(s.organizations.id, orgId)));
    await createSession({ userId: user.id, orgId, name, email });
    redirect(org?.dnaStatus === "confirmed" ? "/dashboard" : "/onboarding");
  }

  const orgId = crypto.randomUUID();
  await withOrg({ orgId, userId: user.id }, async (tx) => {
    await tx.insert(s.organizations).values({ id: orgId, name: orgName });
    await tx.insert(s.memberships).values({ organizationId: orgId, userId: user.id, role: "owner" });
    await tx.insert(s.activities).values({ organizationId: orgId, actorId: user.id, type: "org_created", summary: `${name} a créé l'espace ${orgName}` });
  });
  await createSession({ userId: user.id, orgId, name, email });
  redirect("/onboarding");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const invite = String(form.get("invite") ?? "") || null;
  const [user] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return { error: "auth.invalid", fields: { email } };

  let orgId: string | null = null;
  if (invite) orgId = await acceptInvitation(invite, user.id, email);
  if (!orgId) {
    const [m] = await withUser(user.id, (tx) => tx.select().from(s.memberships).where(eq(s.memberships.userId, user.id)).limit(1));
    orgId = m?.organizationId ?? null;
  }
  if (!orgId) return { error: "auth.invalid", fields: { email } };
  await createSession({ userId: user.id, orgId, name: user.name, email: user.email });
  if (user.locale) (await cookies()).set("locale", user.locale, { path: "/", maxAge: 31536000 });
  redirect("/dashboard");
}

async function acceptInvitation(token: string, userId: string, email: string): Promise<string | null> {
  const rows = await db.execute<{ id: string; organization_id: string; email: string | null; expires_at: Date; accepted_at: Date | null }>(sql`select * from invitation_by_token(${token})`);
  const inv = rows[0];
  if (!inv || inv.accepted_at || new Date(inv.expires_at) < new Date()) return null;
  if (inv.email && inv.email.toLowerCase() !== email.toLowerCase()) return null;
  await withOrg({ orgId: inv.organization_id, userId }, async (tx) => {
    await tx.insert(s.memberships).values({ organizationId: inv.organization_id, userId, role: "member" }).onConflictDoNothing();
    await tx.update(s.invitations).set({ acceptedAt: new Date() }).where(eq(s.invitations.id, inv.id));
    await tx.insert(s.activities).values({ organizationId: inv.organization_id, actorId: userId, type: "member_joined", summary: `${email} a rejoint le comité` });
  });
  return inv.organization_id;
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function setLocale(locale: "fr" | "en") {
  (await cookies()).set("locale", locale, { path: "/", maxAge: 31536000 });
  const session = await getSession();
  if (session) await db.update(s.users).set({ locale }).where(eq(s.users.id, session.userId));
}

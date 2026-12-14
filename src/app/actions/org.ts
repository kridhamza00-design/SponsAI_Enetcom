"use server";
import { z } from "zod";
import { eq, and, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { synthesizeDna } from "@/ai/tasks";
import { AIBudgetError, AIOutputError } from "@/ai/client";
import { randomToken } from "@/lib/util";
import type { OrgDna, DnaSummary } from "@/db/schema";

const PastSponsor = z.object({ name: z.string().trim().min(1), event: z.string().optional(), year: z.coerce.number().int().optional().catch(undefined), support: z.string().optional(), amount: z.string().optional() });
const DnaSchema = z.object({
  orgType: z.string(), sector: z.string(), city: z.string(), territory: z.string(), website: z.string(), foundedYear: z.string(), teamSize: z.string(),
  mission: z.string(), values: z.string(), excludedSectors: z.array(z.string()),
  audience: z.string(), audienceSize: z.string(), reach: z.string(), channels: z.string(),
  resources: z.string(), experience: z.string(), budgetRange: z.string(),
  pastSponsorList: z.array(PastSponsor), partnerTypes: z.array(z.string()), objectives: z.string(),
}).partial();

/** Autosave: merges a partial profile. A change after confirmation returns the profile to draft for review. */
export async function saveDna(partial: OrgDna, orgName?: string) {
  const { ctx } = await appContext();
  const data = DnaSchema.parse(partial);
  if (data.pastSponsorList) data.pastSponsorList = data.pastSponsorList.filter((p) => p.name.trim());
  await withOrg(ctx, async (tx) => {
    const [org] = await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId));
    const dna = { ...org.dna, ...data, pastSponsors: (data.pastSponsorList ?? org.dna.pastSponsorList ?? []).map((p) => `${p.name}${p.event ? ` (${p.event}${p.year ? " " + p.year : ""})` : ""}${p.support ? ` : ${p.support}` : ""}`).join("; ") };
    await tx.update(s.organizations).set({ dna, ...(orgName?.trim() ? { name: orgName.trim() } : {}) }).where(eq(s.organizations.id, ctx.orgId));
  });
  return { ok: true };
}

export async function generateDnaSummary(): Promise<{ summary?: DnaSummary; error?: string }> {
  const { ctx, locale } = await appContext();
  const [org] = await withOrg(ctx, (tx) => tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId)));
  try {
    const { data } = await synthesizeDna(ctx, org.name, org.dna, locale);
    await withOrg(ctx, (tx) => tx.update(s.organizations).set({ dnaSummary: data }).where(eq(s.organizations.id, ctx.orgId)));
    return { summary: data };
  } catch (e) {
    return { error: e instanceof AIBudgetError ? "ai.budgetBlocked" : e instanceof AIOutputError ? "ai.failed" : "common.error" };
  }
}

const SummarySchema = z.object({ summary: z.string().min(1), strengths: z.array(z.string()), tags: z.array(z.string()), openQuestions: z.array(z.string()) });
export async function confirmDna(summary: DnaSummary) {
  const { ctx, session } = await appContext();
  const data = SummarySchema.parse(summary);
  await withOrg(ctx, async (tx) => {
    await tx.update(s.organizations).set({ dnaSummary: data, dnaStatus: "confirmed", dnaConfirmedAt: new Date() }).where(eq(s.organizations.id, ctx.orgId));
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, actorId: ctx.userId, type: "dna_confirmed", summary: `${session.name} a confirmé l'ADN de l'organisation` });
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createInvite(form: FormData) {
  const { ctx, session } = await appContext();
  const email = String(form.get("email") ?? "").trim().toLowerCase() || null;
  await withOrg(ctx, async (tx) => {
    await tx.insert(s.invitations).values({ organizationId: ctx.orgId, email, token: randomToken(18), invitedBy: ctx.userId, expiresAt: new Date(Date.now() + 7 * 86_400_000) });
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, actorId: ctx.userId, type: "invite", summary: `${session.name} a créé une invitation${email ? " pour " + email : ""}` });
  });
  revalidatePath("/settings");
}

export async function revokeInvite(form: FormData) {
  const { ctx } = await appContext();
  const id = z.uuid().parse(form.get("id"));
  await withOrg(ctx, (tx) => tx.delete(s.invitations).where(and(eq(s.invitations.id, id), isNull(s.invitations.acceptedAt))));
  revalidatePath("/settings");
}

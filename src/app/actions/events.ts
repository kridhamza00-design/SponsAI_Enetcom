"use server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { withOrg, schema as s } from "@/db";
import { appContext } from "@/lib/context";
import { generateBrief } from "@/ai/tasks";
import { AIBudgetError, AIOutputError } from "@/ai/client";
import { toNumber } from "@/lib/util";

const str = z.string().trim();
const optStr = str.optional().transform((v) => (v ? v : null));
const optNum = z.string().optional().transform((v) => (v && v.trim() !== "" && Number.isFinite(Number(v)) ? v.trim() : null));
const tags = z.string().optional().transform((v) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean));

const EventSchema = z.object({
  name: str.min(2), type: str.default("conference"), description: optStr, startsOn: optStr, endsOn: optStr, city: optStr, venue: optStr,
  format: str.default("in_person"), website: optStr, audienceSize: optNum, audienceDescription: optStr, audienceTags: tags,
  budget: optNum, targetAmount: optNum, excludedSectors: tags, constraints: optStr, pastSponsors: z.string().optional(),
});

function parseEvent(form: FormData) {
  const d = EventSchema.parse(Object.fromEntries(form));
  const pastSponsors = d.pastSponsors ? (JSON.parse(d.pastSponsors) as s.PastSponsor[]).filter((p) => p.name?.trim()) : [];
  return { ...d, audienceSize: d.audienceSize ? Math.round(Number(d.audienceSize)) : null, pastSponsors };
}

export async function createEvent(form: FormData) {
  const { ctx, session } = await appContext();
  const d = parseEvent(form);
  const [ev] = await withOrg(ctx, async (tx) => {
    const row = await tx.insert(s.events).values({ organizationId: ctx.orgId, ...d, status: "draft" }).returning({ id: s.events.id });
    await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId: row[0].id, actorId: ctx.userId, type: "event_created", summary: `${session.name} a créé l'événement ${d.name}` });
    return row;
  });
  redirect(`/events/${ev.id}`);
}

export async function updateEvent(id: string, form: FormData) {
  const { ctx } = await appContext();
  const d = parseEvent(form);
  await withOrg(ctx, (tx) => tx.update(s.events).set(d).where(eq(s.events.id, id)));
  revalidatePath(`/events/${id}`, "layout");
}

export async function setEventStatus(id: string, status: "draft" | "active" | "negotiation" | "closed") {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.update(s.events).set({ status }).where(eq(s.events.id, id)));
  revalidatePath("/", "layout");
}

export async function setNegotiationMode(id: string, mode: "manual" | "hybrid" | "autopilot") {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.update(s.events).set({ negotiationMode: mode }).where(eq(s.events.id, id)));
  revalidatePath(`/events/${id}`, "layout");
}

/* ── Offer: needs, counterparts, packs ── */
export async function addNeed(eventId: string, form: FormData) {
  const { ctx } = await appContext();
  const d = z.object({ kind: z.enum(["cash", "in_kind", "service"]), label: str.min(1), amount: optNum, quantity: optNum, priority: z.coerce.number().int().min(1).max(3).default(2) }).parse(Object.fromEntries(form));
  await withOrg(ctx, (tx) => tx.insert(s.eventNeeds).values({ organizationId: ctx.orgId, eventId, ...d, quantity: d.quantity ? Math.round(Number(d.quantity)) : null }));
  revalidatePath(`/events/${eventId}`);
}
export async function deleteNeed(eventId: string, id: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.delete(s.eventNeeds).where(eq(s.eventNeeds.id, id)));
  revalidatePath(`/events/${eventId}`);
}
export async function addBenefit(eventId: string, form: FormData) {
  const { ctx } = await appContext();
  const d = z.object({ name: str.min(1), category: str.default("visibility"), quantityTotal: z.coerce.number().int().min(1), unitCost: z.string().default("0"), unitValue: z.string().default("0"), exclusive: z.string().optional() }).parse(Object.fromEntries(form));
  await withOrg(ctx, (tx) => tx.insert(s.benefits).values({ organizationId: ctx.orgId, eventId, name: d.name, category: d.category, quantityTotal: d.quantityTotal, unitCost: String(toNumber(d.unitCost)), unitValue: String(toNumber(d.unitValue)), exclusive: d.exclusive === "on" }));
  revalidatePath(`/events/${eventId}`);
}
export async function deleteBenefit(eventId: string, id: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.delete(s.benefits).where(eq(s.benefits.id, id)));
  revalidatePath(`/events/${eventId}`);
}
export async function addPackage(eventId: string, form: FormData) {
  const { ctx } = await appContext();
  const name = str.min(1).parse(form.get("name"));
  const price = String(toNumber(String(form.get("price") ?? "0")));
  const lines = form.getAll("benefit").map(String).map((benefitId) => ({ benefitId, quantity: Math.max(1, Math.round(toNumber(String(form.get(`qty_${benefitId}`) ?? "1")))) }));
  await withOrg(ctx, (tx) => tx.insert(s.packages).values({ organizationId: ctx.orgId, eventId, name, price, description: String(form.get("description") ?? "") || null, lines }));
  revalidatePath(`/events/${eventId}`);
}
export async function deletePackage(eventId: string, id: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.delete(s.packages).where(eq(s.packages.id, id)));
  revalidatePath(`/events/${eventId}`);
}

/* ── Brief ── */
export async function generateEventBrief(eventId: string): Promise<{ error?: string; packages?: number }> {
  const { ctx, locale } = await appContext();
  const data = await withOrg(ctx, async (tx) => ({
    org: (await tx.select().from(s.organizations).where(eq(s.organizations.id, ctx.orgId)))[0],
    ev: (await tx.select().from(s.events).where(eq(s.events.id, eventId)))[0],
    needs: await tx.select().from(s.eventNeeds).where(eq(s.eventNeeds.eventId, eventId)),
    benefits: await tx.select().from(s.benefits).where(eq(s.benefits.eventId, eventId)),
    packages: await tx.select({ id: s.packages.id }).from(s.packages).where(eq(s.packages.eventId, eventId)),
  }));
  if (!data.ev) return { error: "common.error" };
  const { ev, org } = data;
  try {
    const { data: brief } = await generateBrief(ctx, eventId, {
      orgName: org.name, dnaSummary: org.dnaSummary?.summary ?? "",
      event: { name: ev.name, type: ev.type, description: ev.description, startsOn: ev.startsOn, endsOn: ev.endsOn, city: ev.city, venue: ev.venue, audienceSize: ev.audienceSize, audienceDescription: ev.audienceDescription, constraints: ev.constraints, excludedSectors: ev.excludedSectors, pastSponsors: ev.pastSponsors },
      needs: data.needs.map((n) => ({ kind: n.kind, label: n.label, amount: n.amount ? toNumber(n.amount) : null, quantity: n.quantity })),
      benefits: data.benefits.map((b) => ({ name: b.name, category: b.category, quantityTotal: b.quantityTotal, unitValue: toNumber(b.unitValue), unitCost: toNumber(b.unitCost), exclusive: b.exclusive })),
      targetAmount: toNumber(ev.targetAmount), currency: ev.currency,
    }, locale);
    const { packages, ...rest } = brief;
    let created = 0;
    await withOrg(ctx, async (tx) => {
      await tx.update(s.events).set({ brief: rest, briefVersion: ev.briefVersion + 1, briefConfirmedAt: null }).where(eq(s.events.id, eventId));
      if (data.packages.length === 0 && data.benefits.length > 0) {
        for (const p of packages) {
          const lines = p.benefits.map((pb) => ({ benefitId: data.benefits.find((b) => b.name.toLowerCase() === pb.name.toLowerCase())?.id, quantity: pb.quantity })).filter((l): l is { benefitId: string; quantity: number } => !!l.benefitId);
          await tx.insert(s.packages).values({ organizationId: ctx.orgId, eventId, name: p.name, price: String(p.price), description: p.description, lines });
          created++;
        }
      }
    });
    revalidatePath(`/events/${eventId}`, "layout");
    return { packages: created };
  } catch (e) {
    return { error: e instanceof AIBudgetError ? "ai.budgetBlocked" : e instanceof AIOutputError ? "ai.failed" : "common.error" };
  }
}

export async function saveBrief(eventId: string, brief: s.EventBrief, confirm: boolean) {
  const { ctx, session } = await appContext();
  const B = z.object({ pitch: z.string(), audienceValue: z.string(), valueProps: z.array(z.string()), idealPartners: z.array(z.string()), negotiationLimits: z.array(z.string()), openPoints: z.array(z.string()) }).parse(brief);
  await withOrg(ctx, async (tx) => {
    const [ev] = await tx.select().from(s.events).where(eq(s.events.id, eventId));
    const changed = JSON.stringify(ev.brief) !== JSON.stringify(B);
    await tx.update(s.events).set({
      brief: B, briefVersion: changed ? ev.briefVersion + 1 : ev.briefVersion,
      briefConfirmedAt: confirm ? new Date() : changed ? null : ev.briefConfirmedAt,
      status: confirm && ev.status === "draft" ? "active" : ev.status,
    }).where(eq(s.events.id, eventId));
    if (confirm) await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId, actorId: ctx.userId, type: "brief_confirmed", summary: `${session.name} a confirmé le brief de ${ev.name}` });
  });
  revalidatePath(`/events/${eventId}`, "layout");
}

export async function deleteEvent(eventId: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.delete(s.events).where(and(eq(s.events.id, eventId), eq(s.events.status, "draft"))));
  redirect("/events");
}

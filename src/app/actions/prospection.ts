"use server";
import { z } from "zod";
import { and, eq, isNull, or, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { withOrg, schema as s, type Tx } from "@/db";
import { appContext } from "@/lib/context";
import { scoreMatch } from "@/domain/matching";
import { upsertPrivateCompany, domainOf } from "@/lib/companies";
import { fetchPublicPage } from "@/sourcing/fetch";
import { webSearch, searchProvider, DEMO_WEB, DEMO_PAST_EVENTS } from "@/sourcing/search";
import { parseCsv } from "@/sourcing/csv";
import { findContacts } from "@/sourcing/enrich";
import { extractCompany, extractPartners } from "@/ai/tasks";
import { AIBudgetError } from "@/ai/client";

export type SourceResult = { ok?: string; error?: string; count?: number };
type Ctx = { orgId: string; userId: string };

async function computeMatch(tx: Tx, orgId: string, eventId: string, companyId: string) {
  const [ev] = await tx.select().from(s.events).where(eq(s.events.id, eventId));
  const [org] = await tx.select().from(s.organizations).where(eq(s.organizations.id, orgId));
  const [co] = await tx.select().from(s.companies).where(eq(s.companies.id, companyId));
  const facts = await tx.select().from(s.companyFacts).where(and(eq(s.companyFacts.companyId, companyId), eq(s.companyFacts.dismissed, false)));
  return scoreMatch({ type: ev.type, city: ev.city, audienceTags: ev.audienceTags, excludedSectors: ev.excludedSectors }, co, facts, org.dna.excludedSectors ?? []);
}

async function addProspect(tx: Tx, ctx: Ctx, eventId: string, companyId: string, source: (typeof s.companySourceEnum.enumValues)[number], contact?: { email?: string; name?: string; role?: string }) {
  const match = await computeMatch(tx, ctx.orgId, eventId, companyId);
  const [co] = await tx.select().from(s.companies).where(eq(s.companies.id, companyId));
  const rows = await tx.insert(s.prospects).values({
    organizationId: ctx.orgId, eventId, companyId, stage: "selected", match, score: match.total, source,
    contactEmail: contact?.email || co.genericEmail || null, contactName: contact?.name || null, contactRole: contact?.role || null,
  }).onConflictDoNothing().returning({ id: s.prospects.id });
  if (rows[0]) await tx.insert(s.activities).values({ organizationId: ctx.orgId, eventId, prospectId: rows[0].id, actorId: ctx.userId, type: "prospect_added", summary: `${co.name} ajouté à la prospection` });
  return rows[0]?.id ?? null;
}

const done = (eventId: string) => revalidatePath(`/events/${eventId}`, "layout");

export async function addToProspection(eventId: string, companyIds: string[]) {
  const { ctx } = await appContext();
  const ids = z.array(z.uuid()).parse(companyIds);
  await withOrg(ctx, async (tx) => { for (const id of ids) await addProspect(tx, ctx, eventId, id, "base"); });
  done(eventId);
}

/* Source 1: similar past events (web search + page extraction, or demo data). */
export async function sourcePastEvents(eventId: string): Promise<SourceResult> {
  const { ctx, locale } = await appContext();
  const [ev] = await withOrg(ctx, (tx) => tx.select().from(s.events).where(eq(s.events.id, eventId)));
  let count = 0;
  try {
    if (searchProvider() === "mock") {
      await withOrg(ctx, async (tx) => {
        for (const pe of DEMO_PAST_EVENTS) for (const [name, role] of pe.partners) {
          const demo = DEMO_WEB.find((d) => d.name === name);
          const { id } = await upsertPrivateCompany(tx, ctx.orgId, { name, domain: demo?.domain, sector: demo?.sector, city: demo?.city, audienceTags: demo ? [...demo.tags] : [], source: "past_event" });
          await tx.insert(s.companyFacts).values({ organizationId: ctx.orgId, companyId: id, kind: "sponsorship", statement: `${role === "media" ? "Partenaire média" : role === "supplier" ? "Fournisseur" : "Sponsor"} de ${pe.event}`, year: pe.year, sourceUrl: pe.url, excerpt: `${name} : ${role}`, observedOn: new Date().toISOString().slice(0, 10) });
          count++;
        }
      });
    } else {
      const hits = await webSearch(`${ev.type} ${ev.city ?? "Tunisie"} sponsors partenaires ${new Date().getFullYear() - 1}`, 6);
      for (const hit of hits.slice(0, 3)) {
        const page = await fetchPublicPage(hit.url);
        if ("error" in page) continue;
        const { data } = await extractPartners(ctx, eventId, page.url, page.text, locale);
        await withOrg(ctx, async (tx) => {
          for (const p of data.partners.filter((x) => x.role !== "institution")) {
            const { id } = await upsertPrivateCompany(tx, ctx.orgId, { name: p.name, source: "past_event" });
            await tx.insert(s.companyFacts).values({ organizationId: ctx.orgId, companyId: id, kind: "sponsorship", statement: `${p.role === "sponsor" ? "Sponsor" : p.role === "media" ? "Partenaire média" : p.role === "supplier" ? "Fournisseur" : "Partenaire"} de ${data.eventName || hit.title}`, year: data.year, sourceUrl: page.url, excerpt: p.excerpt, observedOn: new Date().toISOString().slice(0, 10) });
            count++;
          }
        });
      }
    }
  } catch (e) { return { error: e instanceof AIBudgetError ? "ai.budgetBlocked" : "source.failed" }; }
  done(eventId);
  return { count };
}

/* Source 2: web search by API. */
export async function sourceWebSearch(eventId: string, query: string): Promise<SourceResult> {
  const { ctx } = await appContext();
  const q = z.string().trim().min(2).parse(query);
  let count = 0;
  try {
    const hits = await webSearch(q, 10);
    await withOrg(ctx, async (tx) => {
      for (const h of hits) {
        const domain = domainOf(h.url);
        if (!domain || /facebook|instagram|linkedin|wikipedia|youtube/.test(domain)) continue;
        const demo = DEMO_WEB.find((d) => d.domain === domain);
        const r = await upsertPrivateCompany(tx, ctx.orgId, { name: demo?.name ?? h.title.split(/[|\-–]/)[0].trim(), domain, description: h.snippet, sector: demo?.sector, city: demo?.city, audienceTags: demo ? [...demo.tags] : [], source: "web_search" });
        if (r.created) count++;
      }
    });
  } catch { return { error: "source.failed" }; }
  done(eventId);
  return { count };
}

/* Source 3: official company website. */
export async function sourceWebsite(eventId: string, url: string): Promise<SourceResult> {
  const { ctx, locale } = await appContext();
  const page = await fetchPublicPage(url);
  if ("error" in page) return { error: page.error };
  try {
    const { data } = await extractCompany(ctx, eventId, page.url, page.text, locale);
    await withOrg(ctx, async (tx) => {
      const { id } = await upsertPrivateCompany(tx, ctx.orgId, { name: data.name || domainOf(page.url)!, website: page.url, sector: data.sector, city: data.city, description: data.description, audienceTags: data.audienceTags, territories: data.territories, genericEmail: data.contactEmail, source: "website" });
      for (const f of data.facts) await tx.insert(s.companyFacts).values({ organizationId: ctx.orgId, companyId: id, kind: f.kind, statement: f.statement, excerpt: f.excerpt, sourceUrl: page.url, observedOn: new Date().toISOString().slice(0, 10) });
      await addProspect(tx, ctx, eventId, id, "website", { email: data.contactEmail ?? undefined });
    });
  } catch (e) { return { error: e instanceof AIBudgetError ? "ai.budgetBlocked" : "source.failed" }; }
  done(eventId);
  return { count: 1 };
}

/* Source 4: CSV / Excel (CSV export) import. Imported contacts stay private and consume no credit. */
export async function importCsv(eventId: string, form: FormData): Promise<SourceResult> {
  const { ctx } = await appContext();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "source.noFile" };
  if (file.size > 2_000_000) return { error: "source.tooBig" };
  const rows = parseCsv(await file.text()).filter((r) => r.name);
  if (!rows.length) return { error: "source.emptyCsv" };
  await withOrg(ctx, async (tx) => {
    for (const r of rows.slice(0, 500)) {
      const { id } = await upsertPrivateCompany(tx, ctx.orgId, { name: r.name, website: r.website || null, sector: r.sector, city: r.city, socialLinks: r.social ? [r.social] : [], genericEmail: null, source: "import" });
      await addProspect(tx, ctx, eventId, id, "import", { email: r.email, name: r.contact, role: r.role });
    }
  });
  done(eventId);
  return { count: rows.length };
}

/* Source 5: a social link given by the user (stored as a reference; never scraped). */
export async function addSocialCompany(eventId: string, form: FormData): Promise<SourceResult> {
  const { ctx } = await appContext();
  const d = z.object({ name: z.string().trim().min(1), url: z.url(), sector: z.string().optional(), city: z.string().optional() }).safeParse(Object.fromEntries(form));
  if (!d.success) return { error: "source.badUrl" };
  await withOrg(ctx, async (tx) => {
    const { id } = await upsertPrivateCompany(tx, ctx.orgId, { name: d.data.name, sector: d.data.sector, city: d.data.city, socialLinks: [d.data.url], source: "social" });
    await addProspect(tx, ctx, eventId, id, "social");
  });
  done(eventId);
  return { count: 1 };
}

/* Source 6: contact enrichment for a selected prospect. */
export async function enrichContact(eventId: string, prospectId: string): Promise<SourceResult> {
  const { ctx } = await appContext();
  const res = await withOrg(ctx, async (tx) => {
    const [p] = await tx.select().from(s.prospects).where(eq(s.prospects.id, prospectId));
    const [co] = await tx.select().from(s.companies).where(eq(s.companies.id, p.companyId));
    return { p, co };
  });
  if (!res.co.domain) return { error: "source.noDomain" };
  const found = await findContacts(res.co.domain);
  if (!found.length) return { error: "source.noContact" };
  const best = found.sort((a, b) => b.confidence - a.confidence)[0];
  await withOrg(ctx, (tx) => tx.update(s.prospects).set({ contactEmail: best.email, contactName: best.name ?? res.p.contactName, contactRole: best.role ?? res.p.contactRole, notes: `${res.p.notes ?? ""}\n[${new Date().toISOString().slice(0, 10)}] Contact trouvé par enrichissement (${best.status === "verified" ? "vérifié" : "statut inconnu"}).`.trim() }).where(eq(s.prospects.id, prospectId)));
  done(eventId);
  return { ok: best.email, count: 1 };
}

/* Review queue */
export async function reviewFact(eventId: string, factId: string, verdict: "verify" | "dismiss") {
  const { ctx } = await appContext();
  await withOrg(ctx, async (tx) => {
    await tx.update(s.companyFacts).set(verdict === "verify" ? { verification: "verified", verifiedBy: ctx.userId, verifiedAt: new Date() } : { dismissed: true }).where(eq(s.companyFacts.id, factId));
    const [f] = await tx.select().from(s.companyFacts).where(eq(s.companyFacts.id, factId));
    await refreshMatches(tx, ctx.orgId, eventId, [f.companyId]);
  });
  done(eventId);
}

export async function updateCompanyCard(eventId: string, companyId: string, form: FormData) {
  const { ctx } = await appContext();
  const d = z.object({ sector: z.string().trim(), city: z.string().trim(), audienceTags: z.string() }).parse(Object.fromEntries(form));
  await withOrg(ctx, async (tx) => {
    await tx.update(s.companies).set({ sector: d.sector || "—", city: d.city || null, territories: d.city ? [d.city] : [], audienceTags: d.audienceTags.split(",").map((x) => x.trim()).filter(Boolean), reviewedAt: new Date() }).where(and(eq(s.companies.id, companyId), eq(s.companies.organizationId, ctx.orgId)));
    await refreshMatches(tx, ctx.orgId, eventId, [companyId]);
  });
  done(eventId);
}

async function refreshMatches(tx: Tx, orgId: string, eventId: string, companyIds: string[]) {
  const ps = await tx.select().from(s.prospects).where(and(eq(s.prospects.eventId, eventId), inArray(s.prospects.companyId, companyIds)));
  for (const p of ps) {
    const match = await computeMatch(tx, orgId, eventId, p.companyId);
    await tx.update(s.prospects).set({ match, score: match.total }).where(eq(s.prospects.id, p.id));
  }
}

export async function markLost(eventId: string, prospectId: string, form: FormData) {
  const { ctx } = await appContext();
  const reason = String(form.get("reason") ?? "").trim() || null;
  await withOrg(ctx, async (tx) => {
    const [p] = await tx.select().from(s.prospects).where(eq(s.prospects.id, prospectId));
    if (p.stage === "signed") return;
    await tx.update(s.prospects).set({ stage: "lost", lostReason: reason, stageChangedAt: new Date() }).where(eq(s.prospects.id, prospectId));
  });
  done(eventId);
}

export async function removeProspect(eventId: string, prospectId: string) {
  const { ctx } = await appContext();
  await withOrg(ctx, (tx) => tx.delete(s.prospects).where(and(eq(s.prospects.id, prospectId), or(eq(s.prospects.stage, "selected"), eq(s.prospects.stage, "identified")), isNull(s.prospects.firstContactAt))));
  done(eventId);
}

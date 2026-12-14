import "server-only";
import { and, eq, or, isNull, sql } from "drizzle-orm";
import { schema as s, type Tx } from "@/db";

export const normName = (n: string) => n.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const domainOf = (u: string | null | undefined) => {
  if (!u) return null;
  try { return new URL(u.startsWith("http") ? u : `https://${u}`).hostname.replace(/^www\./, "").toLowerCase(); } catch { return null; }
};

/** Finds a visible company (shared or own) by domain or normalized name, or creates a private one. */
export async function upsertPrivateCompany(tx: Tx, orgId: string, c: {
  name: string; domain?: string | null; website?: string | null; sector?: string | null; city?: string | null; description?: string | null;
  audienceTags?: string[]; territories?: string[]; socialLinks?: string[]; genericEmail?: string | null; source: (typeof s.companySourceEnum.enumValues)[number];
}): Promise<{ id: string; created: boolean }> {
  const domain = c.domain ?? domainOf(c.website);
  const visible = or(isNull(s.companies.organizationId), eq(s.companies.organizationId, orgId));
  if (domain) {
    const [hit] = await tx.select({ id: s.companies.id }).from(s.companies).where(and(visible, eq(s.companies.domain, domain))).limit(1);
    if (hit) return { id: hit.id, created: false };
  }
  const n = normName(c.name);
  const [byName] = await tx.select({ id: s.companies.id }).from(s.companies)
    .where(and(visible, sql`lower(regexp_replace(unaccent_name(${s.companies.name}), '[^a-z0-9]+', ' ', 'g')) = ${n}`)).limit(1);
  if (byName) return { id: byName.id, created: false };
  const [row] = await tx.insert(s.companies).values({
    organizationId: orgId, source: c.source, name: c.name.trim(), domain, website: c.website ?? (domain ? `https://${domain}` : null),
    sector: c.sector?.trim() || "—", city: c.city?.trim() || null, description: c.description ?? null,
    audienceTags: c.audienceTags ?? [], territories: c.territories ?? (c.city ? [c.city] : []), socialLinks: c.socialLinks ?? [], genericEmail: c.genericEmail ?? null,
  }).returning({ id: s.companies.id });
  return { id: row.id, created: true };
}

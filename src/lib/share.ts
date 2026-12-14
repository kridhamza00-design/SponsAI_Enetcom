import "server-only";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { DossierContent } from "@/db/schema";

export type PublicDossier = {
  content: DossierContent; version: number; orgName: string; eventName: string; companyName: string; expiresAt: Date;
  currency: string; startsOn: string | null; endsOn: string | null; city: string | null; venue: string | null; audienceSize: number | null; orgWebsite: string | null;
};

const TOKEN = /^[A-Za-z0-9_-]{8,64}$/;

/** Reads one approved dossier through its share token. Returns null for an unknown, expired or revoked link. */
export const getPublicDossier = cache(async (token: string): Promise<PublicDossier | null> => {
  if (!TOKEN.test(token)) return null;
  const rows = await db.execute<Record<string, unknown>>(sql`select * from public_dossier_by_token(${token})`);
  const r = rows[0];
  if (!r) return null;
  const date = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : (v as string | null) ?? null);
  return {
    content: r.content as DossierContent, version: Number(r.version), orgName: String(r.org_name), eventName: String(r.event_name),
    companyName: String(r.company_name), expiresAt: new Date(r.expires_at as string), currency: String(r.currency ?? "TND"),
    startsOn: date(r.starts_on), endsOn: date(r.ends_on), city: (r.city as string) ?? null, venue: (r.venue as string) ?? null,
    audienceSize: r.audience_size === null ? null : Number(r.audience_size), orgWebsite: (r.org_website as string) ?? null,
  };
});

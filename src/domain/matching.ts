import type { MatchCriterion, MatchResult } from "@/db/schema";

export const MATCHING_VERSION = "v1-3x2";

export type MatchEvent = {
  type: string; city: string | null; audienceTags: string[]; excludedSectors: string[];
};
export type MatchCompany = { sector: string; territories: string[]; audienceTags: string[] };
export type MatchFact = { kind: string; statement: string; verification: "verified" | "unverified"; year: number | null; sourceUrl: string | null };

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const NATIONAL = ["tunisie", "tunisia", "national"];

/**
 * Explainable matching (spec 2.2.5): blocking constraints first, then three equally weighted criteria scored 0–2.
 * An undocumented criterion is null, and a candidate with any null criterion has no total ("to qualify").
 * The score is a ranking aid, never a probability of response or signature.
 */
export function scoreMatch(event: MatchEvent, company: MatchCompany, facts: MatchFact[], orgExcluded: string[] = []): MatchResult {
  const excluded = [...event.excludedSectors, ...orgExcluded].map(norm);
  const blocked = excluded.includes(norm(company.sector)) ? `Secteur exclu : ${company.sector}` : null;
  const verified = facts.filter((f) => f.verification === "verified");

  // 1. Audience and activity
  let audience: MatchCriterion;
  const evTags = event.audienceTags.map(norm);
  const coTags = company.audienceTags.map(norm);
  if (coTags.length === 0 || evTags.length === 0) {
    audience = { score: null, reason: "Audience non documentée", evidence: [] };
  } else {
    const overlap = company.audienceTags.filter((t) => evTags.includes(norm(t)));
    audience = overlap.length >= 2
      ? { score: 2, reason: `Correspondance directe : ${overlap.join(", ")}`, evidence: overlap }
      : overlap.length === 1
        ? { score: 1, reason: `Recoupement partiel : ${overlap[0]}`, evidence: overlap }
        : { score: 0, reason: "Aucun recoupement d'audience documenté", evidence: [] };
  }

  // 2. Territory
  let territory: MatchCriterion;
  const terr = company.territories.map(norm);
  if (terr.length === 0) territory = { score: null, reason: "Présence territoriale non documentée", evidence: [] };
  else if (event.city && terr.includes(norm(event.city))) territory = { score: 2, reason: `Présence à ${event.city}`, evidence: [event.city] };
  else if (terr.some((t) => NATIONAL.includes(t))) territory = { score: 1, reason: "Présence nationale", evidence: ["Tunisie"] };
  else territory = { score: 0, reason: "Pas de présence établie dans la zone", evidence: [] };

  // 3. Partnership fit (verified facts only)
  let fit: MatchCriterion;
  const typeWord = norm(event.type);
  const sponsorFacts = verified.filter((f) => f.kind === "sponsorship");
  const comparable = sponsorFacts.filter((f) => norm(f.statement).includes(typeWord) || evTags.some((t) => norm(f.statement).includes(t)));
  if (comparable.length > 0) fit = { score: 2, reason: "Partenariat comparable documenté", evidence: comparable.map((f) => f.statement) };
  else if (sponsorFacts.length > 0 || verified.some((f) => ["csr", "marketing", "objective"].includes(f.kind)))
    fit = { score: 1, reason: "Apport plausible au vu de l'activité vérifiée", evidence: verified.slice(0, 2).map((f) => f.statement) };
  else fit = { score: null, reason: "Aucun fait vérifié sur l'historique de partenariat", evidence: [] };

  const parts = [audience.score, territory.score, fit.score];
  const total = blocked || parts.some((p) => p === null) ? null : (parts as number[]).reduce((a, b) => a + b, 0);
  return { blocked, audience, territory, fit, total, version: MATCHING_VERSION };
}

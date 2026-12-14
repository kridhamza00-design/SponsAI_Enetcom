import "server-only";
export function enrichmentProvider(): "hunter" | "mock" { return process.env.HUNTER_API_KEY ? "hunter" : "mock"; }

export type ContactCandidate = { email: string; name: string | null; role: string | null; confidence: number; status: "verified" | "unknown" };

/** Contact discovery for a selected company. Unknown or catch-all results are never presented as validated. */
export async function findContacts(domain: string): Promise<ContactCandidate[]> {
  if (enrichmentProvider() === "mock") return [{ email: `partenariats@${domain}`, name: null, role: "Partenariats (adresse générique)", confidence: 50, status: "unknown" }];
  const u = new URL("https://api.hunter.io/v2/domain-search");
  u.searchParams.set("domain", domain); u.searchParams.set("limit", "5"); u.searchParams.set("api_key", process.env.HUNTER_API_KEY!);
  const res = await fetch(u, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) return [];
  const data = (await res.json()) as { data?: { emails?: { value: string; first_name?: string; last_name?: string; position?: string; confidence: number; verification?: { status?: string } }[] } };
  return (data.data?.emails ?? []).map((e) => ({
    email: e.value, name: [e.first_name, e.last_name].filter(Boolean).join(" ") || null, role: e.position ?? null,
    confidence: e.confidence, status: e.verification?.status === "valid" ? "verified" : "unknown",
  }));
}

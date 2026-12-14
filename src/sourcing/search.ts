import "server-only";

export type SearchHit = { title: string; url: string; snippet: string };
export function searchProvider(): "brave" | "mock" { return process.env.BRAVE_API_KEY ? "brave" : "mock"; }

/** Web search through the Brave Search API. Results are discovery hints; facts are verified on the source. */
export async function webSearch(query: string, count = 10): Promise<SearchHit[]> {
  if (searchProvider() === "mock") return mockSearch(query);
  const u = new URL("https://api.search.brave.com/res/v1/web/search");
  u.searchParams.set("q", query); u.searchParams.set("count", String(count)); u.searchParams.set("country", "TN");
  const res = await fetch(u, { headers: { Accept: "application/json", "X-Subscription-Token": process.env.BRAVE_API_KEY! }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`search ${res.status}`);
  const data = (await res.json()) as { web?: { results?: { title: string; url: string; description: string }[] } };
  return (data.web?.results ?? []).map((r) => ({ title: r.title, url: r.url, snippet: r.description.replace(/<[^>]+>/g, "") }));
}

/* Demo search: fictional companies and past events so the flow works without an API key. */
export const DEMO_WEB = [
  { name: "Ksar Digital Agency", domain: "ksardigital.example", sector: "Technologie", city: "Tunis", tags: ["tech", "jeunes actifs", "numérique"], snippet: "Agence digitale fictive, partenaire de meetups tech à Tunis." },
  { name: "Nour Microfinance", domain: "nourmicro.example", sector: "Banque", city: "Sfax", tags: ["entrepreneurs", "jeunes actifs"], snippet: "Institution de microfinance fictive soutenant les jeunes entrepreneurs." },
  { name: "Lumen Coworking", domain: "lumencowork.example", sector: "Immobilier", city: "Tunis", tags: ["entrepreneurs", "tech", "étudiants"], snippet: "Espace de coworking fictif qui accueille des hackathons." },
  { name: "Sidi Bou Snacks", domain: "sidibousnacks.example", sector: "Agroalimentaire", city: "Tunis", tags: ["étudiants", "grand public"], snippet: "Marque fictive de snacks distribuée dans les universités." },
  { name: "Orbit Cloud TN", domain: "orbitcloud.example", sector: "Technologie", city: "Tunis", tags: ["tech", "développeurs"], snippet: "Hébergeur cloud fictif, crédits offerts aux développeurs." },
];
export const DEMO_PAST_EVENTS = [
  { event: "DevFest Carthage 2025 (fictif)", year: 2025, url: "https://devfest-carthage.example/partenaires", partners: [["Orbit Cloud TN", "sponsor"], ["Ksar Digital Agency", "sponsor"], ["Zitouna Média", "media"]] },
  { event: "Startup Week Sfax 2024 (fictif)", year: 2024, url: "https://startupweek-sfax.example/sponsors", partners: [["Nour Microfinance", "sponsor"], ["Lumen Coworking", "supplier"]] },
] as const;

function mockSearch(query: string): SearchHit[] {
  const q = query.toLowerCase();
  const hits = DEMO_WEB.filter((c) => c.tags.some((t) => q.includes(t)) || q.includes(c.city.toLowerCase()) || q.includes(c.sector.toLowerCase()));
  return (hits.length ? hits : DEMO_WEB).map((c) => ({ title: c.name, url: `https://${c.domain}`, snippet: c.snippet }));
}

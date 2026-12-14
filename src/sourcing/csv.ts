/** Minimal CSV parser (quotes, commas or semicolons). Header names are matched loosely in FR/EN. */
export function parseCsv(text: string): Record<string, string>[] {
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  const keys = head.map((h) => normalizeHeader(h));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

const MAP: Record<string, string[]> = {
  name: ["name", "nom", "entreprise", "company", "societe", "société", "raison sociale"],
  website: ["website", "site", "site web", "url", "domaine", "domain"],
  sector: ["sector", "secteur", "industrie", "industry", "activité", "activite"],
  city: ["city", "ville", "gouvernorat"],
  email: ["email", "e-mail", "mail", "courriel"],
  contact: ["contact", "nom du contact", "contact name", "responsable"],
  role: ["role", "fonction", "poste", "title"],
  social: ["linkedin", "facebook", "instagram", "social", "réseaux", "reseaux"],
  notes: ["notes", "note", "commentaire", "comments"],
};
function normalizeHeader(h: string) {
  const x = h.trim().toLowerCase();
  for (const [k, alts] of Object.entries(MAP)) if (alts.includes(x)) return k;
  return x;
}

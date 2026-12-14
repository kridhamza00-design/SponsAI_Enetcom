/**
 * Demo history: last year's edition, closed, with signed deals and payments spread over months.
 * Gives the dashboard's "All history" scope and charts real depth. All names are fictional.
 */
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as s from "../src/db/schema";
import { contentHash } from "../src/lib/util";

type DB = PostgresJsDatabase<typeof s>;
const at = (iso: string) => new Date(iso + "T10:00:00Z");

export async function seedHistory(db: DB, O: string, companyIds: Record<string, string>) {
  const [past] = await db.insert(s.events).values({
    organizationId: O, name: "Hack4Tunis 2026", type: "hackathon", description: "Édition 2026 du hackathon étudiant.",
    startsOn: "2026-04-18", endsOn: "2026-04-19", city: "Tunis", venue: "Cité des Sciences", format: "in_person",
    audienceSize: 320, audienceTags: ["étudiants", "tech", "développeurs"], targetAmount: "35000", status: "closed",
    briefVersion: 1, briefConfirmedAt: at("2025-11-01"), createdAt: at("2025-10-20"),
  }).returning();

  const rows: { company: string; stage: "signed" | "lost"; contact: string; deal?: { proposed: number; contracted: number; inKind?: number; inKindDescription?: string; created: string; signed: string; due: string }; payments?: [number, string][] }[] = [
    { company: "Numeria Software", stage: "signed", contact: "2025-11-05", deal: { proposed: 12000, contracted: 10000, created: "2025-12-02", signed: "2025-12-20", due: "2026-02-15" }, payments: [[5000, "2026-01-10"], [5000, "2026-03-02"]] },
    { company: "Medina Telecom", stage: "signed", contact: "2025-11-12", deal: { proposed: 18000, contracted: 15000, inKind: 4000, inKindDescription: "Connexion fibre sur site", created: "2025-12-15", signed: "2026-01-28", due: "2026-03-30" }, payments: [[7500, "2026-02-12"], [7500, "2026-04-02"]] },
    { company: "Le Petit Café Tunisois", stage: "signed", contact: "2025-12-01", deal: { proposed: 2000, contracted: 1500, inKind: 2500, inKindDescription: "Pauses café des deux jours", created: "2026-01-08", signed: "2026-01-20", due: "2026-03-01" }, payments: [[1500, "2026-02-20"]] },
    { company: "Hannibal Sport", stage: "signed", contact: "2025-12-10", deal: { proposed: 5000, contracted: 4000, created: "2026-01-25", signed: "2026-02-18", due: "2026-04-01" }, payments: [[4000, "2026-03-25"]] },
    { company: "Atlas Mobility", stage: "lost", contact: "2025-11-20" },
    { company: "Sahel Assurances", stage: "lost", contact: "2025-11-25" },
  ];
  for (const r of rows) {
    const [p] = await db.insert(s.prospects).values({
      organizationId: O, eventId: past.id, companyId: companyIds[r.company], stage: r.stage, source: "past_event",
      match: { blocked: null, audience: { score: null, reason: "", evidence: [] }, territory: { score: null, reason: "", evidence: [] }, fit: { score: null, reason: "", evidence: [] }, total: null, version: "seed" },
      firstContactAt: at(r.contact), stageChangedAt: at(r.deal?.signed ?? r.contact), lostReason: r.stage === "lost" ? "Pas de budget cette année" : null,
    }).returning();
    const body = "Bonjour, nous organisons Hack4Tunis 2026. Seriez-vous ouvert(e) à un échange ?";
    await db.insert(s.messages).values({ organizationId: O, prospectId: p.id, direction: "outbound", kind: "handshake", body, subject: "Hack4Tunis 2026", contentHash: contentHash(p.id, body), status: "sent", sentAt: at(r.contact), createdAt: at(r.contact) });
    const reply = r.stage === "lost" ? "Merci, pas cette année." : "Avec plaisir, envoyez-nous votre dossier.";
    await db.insert(s.messages).values({ organizationId: O, prospectId: p.id, direction: "inbound", kind: "reply", body: reply, contentHash: contentHash(p.id, reply), status: "received", classification: r.stage === "lost" ? "refusal" : "dossier_request", classificationConfirmed: true, createdAt: at(r.contact) });
    if (!r.deal) continue;
    const [d] = await db.insert(s.deals).values({
      organizationId: O, prospectId: p.id, status: "signed", title: `${r.company} × Hack4Tunis 2026`,
      proposedAmount: String(r.deal.proposed), contractedAmount: String(r.deal.contracted), inKindValue: String(r.deal.inKind ?? 0), inKindDescription: r.deal.inKindDescription ?? null,
      signedAt: at(r.deal.signed), dueOn: r.deal.due, createdAt: at(r.deal.created), contractFileName: "contrat-signe.pdf",
    }).returning();
    for (const [amount, on] of r.payments ?? []) await db.insert(s.payments).values({ organizationId: O, dealId: d.id, amount: String(amount), receivedOn: on, reference: `VIR-${on}` });
  }
}

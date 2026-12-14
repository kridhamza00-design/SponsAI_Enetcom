import { config } from "dotenv";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import * as s from "../src/db/schema";
import { COMPANIES } from "./seed-data";
import { seedHistory } from "./seed-history";
import { scoreMatch } from "../src/domain/matching";
import { contentHash } from "../src/lib/util";

config({ path: ".env.local", quiet: true });

async function main() {
  const sql = postgres(process.env.DATABASE_ADMIN_URL!, { max: 1, onnotice: () => {} });
  const db = drizzle(sql, { schema: s });

  // ── Reference base (idempotent by domain) ──
  const companyIds: Record<string, string> = {};
  for (const c of COMPANIES) {
    const existing = await db.select().from(s.companies).where(eq(s.companies.domain, c.domain));
    let id = existing[0]?.id;
    if (!id) {
      [{ id }] = await db.insert(s.companies).values({
        name: c.name, domain: c.domain, sector: c.sector, city: c.city, territories: c.territories, audienceTags: c.audienceTags,
        size: c.size, description: c.description, website: `https://${c.domain}`, genericEmail: `partenariats@${c.domain}`, reviewedAt: new Date(),
      }).returning({ id: s.companies.id });
      for (const f of c.facts) {
        await db.insert(s.companyFacts).values({
          companyId: id, kind: f.kind, statement: f.statement, year: f.year ?? null,
          verification: f.verified ? "verified" : "unverified",
          sourceUrl: f.verified ? `https://${c.domain}/actualites` : null,
          excerpt: f.verified ? f.statement : null, observedOn: f.verified ? "2026-10-15" : null,
        });
      }
    }
    companyIds[c.name] = id;
  }
  console.log(`Reference base: ${COMPANIES.length} companies`);

  // ── Demo account ──
  const email = "demo@sponsai.test";
  const exists = await db.select().from(s.users).where(eq(s.users.email, email));
  if (exists.length) { console.log("Demo account already exists"); await sql.end(); return; }

  const [user] = await db.insert(s.users).values({ email, name: "Amina Demo", passwordHash: await bcrypt.hash("demo1234", 10) }).returning();
  const dna: s.OrgDna = {
    orgType: "Association", sector: "Innovation et numérique", city: "Tunis", territory: "Grand Tunis",
    mission: "Accompagner les étudiants et jeunes diplômés vers les métiers du numérique par des événements pratiques.",
    audience: "étudiants, développeurs, jeunes actifs, tech", audienceSize: "300 à 500 participants par événement",
    resources: "15 bénévoles, partenariat avec 3 universités, communauté de 8 000 abonnés",
    experience: "4 éditions de hackathon depuis 2022", pastSponsors: "Deux startups locales en 2025 (apports en nature)",
    objectives: "Financer la logistique et les prix, créer des passerelles emploi avec les entreprises", values: "Inclusion, ouverture, impact local",
    excludedSectors: ["Tabac", "Paris sportifs"],
  };
  const [org] = await db.insert(s.organizations).values({
    name: "Jeunes Innovateurs de Tunis", dna, dnaStatus: "confirmed", dnaConfirmedAt: new Date(),
    dnaSummary: {
      summary: "Jeunes Innovateurs de Tunis est une association qui accompagne étudiants et jeunes diplômés vers les métiers du numérique. Elle réunit 300 à 500 participants par événement et s'appuie sur trois universités partenaires.",
      strengths: ["4 éditions de hackathon depuis 2022", "Communauté de 8 000 abonnés", "Partenariats universitaires"],
      tags: ["étudiants", "tech", "développeurs", "numérique", "tunis"], openQuestions: [],
    },
  }).returning();
  await db.insert(s.memberships).values({ organizationId: org.id, userId: user.id, role: "owner" });
  const O = org.id;

  const [ev] = await db.insert(s.events).values({
    organizationId: O, name: "Hack4Tunis 2027", type: "hackathon", description: "48 heures pour prototyper des solutions numériques à impact local.",
    startsOn: "2027-04-17", endsOn: "2027-04-18", city: "Tunis", venue: "Cité des Sciences", format: "in_person",
    audienceSize: 400, audienceDescription: "étudiants en informatique, jeunes développeurs et designers",
    audienceTags: ["étudiants", "tech", "développeurs", "numérique", "jeunes actifs"],
    budget: "85000", targetAmount: "60000", excludedSectors: ["Tabac"], constraints: "Pas d'exclusivité sectorielle sur la banque", status: "negotiation",
    brief: {
      pitch: "Hack4Tunis réunit 400 étudiants et jeunes développeurs pendant 48 heures à la Cité des Sciences. Les partenaires y rencontrent directement les talents numériques de demain.",
      audienceValue: "Étudiants en dernière année et jeunes diplômés, très recherchés par les entreprises qui recrutent en tech.",
      valueProps: ["Accès direct à 400 profils tech", "Défis sponsorisés à votre nom", "Visibilité avant, pendant et après"],
      idealPartners: ["Télécoms", "Éditeurs de logiciels", "Banques"], negotiationLimits: ["Pas d'exclusivité sur la banque", "Défi principal : un seul partenaire"], openPoints: [],
    }, briefVersion: 1, briefConfirmedAt: new Date(),
  }).returning();
  await db.insert(s.events).values({
    organizationId: O, name: "Sfax Rythmes", type: "festival", description: "Festival de musiques actuelles en plein air.",
    startsOn: "2027-07-10", endsOn: "2027-07-12", city: "Sfax", audienceSize: 3000, audienceDescription: "grand public, jeunes, familles",
    audienceTags: ["musique", "culture", "grand public", "familles"], targetAmount: "120000", status: "draft",
  });

  await db.insert(s.eventNeeds).values([
    { organizationId: O, eventId: ev.id, kind: "cash", label: "Prix des équipes gagnantes", amount: "15000", priority: 1 },
    { organizationId: O, eventId: ev.id, kind: "cash", label: "Logistique et restauration", amount: "30000", priority: 1 },
    { organizationId: O, eventId: ev.id, kind: "in_kind", label: "Connexion internet très haut débit", quantity: 1, priority: 1 },
    { organizationId: O, eventId: ev.id, kind: "service", label: "Mentors techniques", quantity: 20, priority: 2 },
  ]);
  const bRows = await db.insert(s.benefits).values([
    { organizationId: O, eventId: ev.id, name: "Naming du défi principal", category: "naming", quantityTotal: 1, unitCost: "200", unitValue: "15000", exclusive: true },
    { organizationId: O, eventId: ev.id, name: "Stand de recrutement", category: "presence", quantityTotal: 6, unitCost: "400", unitValue: "3000", exclusive: false },
    { organizationId: O, eventId: ev.id, name: "Logo sur supports et t-shirts", category: "visibility", quantityTotal: 10, unitCost: "150", unitValue: "1500", exclusive: false },
    { organizationId: O, eventId: ev.id, name: "Prise de parole en ouverture", category: "speaking", quantityTotal: 2, unitCost: "0", unitValue: "4000", exclusive: false },
    { organizationId: O, eventId: ev.id, name: "Accès aux CV des participants (consentis)", category: "data", quantityTotal: 4, unitCost: "50", unitValue: "2500", exclusive: false },
  ]).returning();
  const B = Object.fromEntries(bRows.map((b) => [b.name, b.id]));
  await db.insert(s.packages).values([
    { organizationId: O, eventId: ev.id, name: "Partenaire Or", price: "25000", description: "Naming du défi principal et présence maximale.", lines: [{ benefitId: B["Naming du défi principal"], quantity: 1 }, { benefitId: B["Stand de recrutement"], quantity: 1 }, { benefitId: B["Prise de parole en ouverture"], quantity: 1 }, { benefitId: B["Logo sur supports et t-shirts"], quantity: 1 }] },
    { organizationId: O, eventId: ev.id, name: "Partenaire Argent", price: "12000", description: "Recrutement et visibilité.", lines: [{ benefitId: B["Stand de recrutement"], quantity: 1 }, { benefitId: B["Accès aux CV des participants (consentis)"], quantity: 1 }, { benefitId: B["Logo sur supports et t-shirts"], quantity: 1 }] },
    { organizationId: O, eventId: ev.id, name: "Partenaire Bronze", price: "5000", description: "Visibilité essentielle.", lines: [{ benefitId: B["Logo sur supports et t-shirts"], quantity: 1 }] },
  ]);

  // Prospects with matching
  const allFacts = await db.select().from(s.companyFacts);
  const mk = async (name: string, stage: s.MatchResult extends never ? never : (typeof s.stageEnum.enumValues)[number], extra: Partial<typeof s.prospects.$inferInsert> = {}) => {
    const c = COMPANIES.find((x) => x.name === name)!;
    const facts = allFacts.filter((f) => f.companyId === companyIds[name]);
    const match = scoreMatch({ type: "hackathon", city: "Tunis", audienceTags: ev.audienceTags, excludedSectors: ev.excludedSectors }, c, facts, dna.excludedSectors);
    const [p] = await db.insert(s.prospects).values({
      organizationId: O, eventId: ev.id, companyId: companyIds[name], stage, match, score: match.total,
      contactEmail: `partenariats@${c.domain}`, contactName: extra.contactName ?? null, ...extra,
    }).returning();
    return p;
  };
  const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);
  const msg = async (prospectId: string, m: Partial<typeof s.messages.$inferInsert> & { body: string; direction: "outbound" | "inbound"; kind: (typeof s.msgKindEnum.enumValues)[number] }) => {
    const h = contentHash(m.toEmail ?? "", m.subject ?? "", m.body);
    await db.insert(s.messages).values({ organizationId: O, prospectId, contentHash: h, approvedHash: m.direction === "outbound" ? h : null, ...m });
  };

  const numeria = await mk("Numeria Software", "signed", { contactName: "Sami (RH)", firstContactAt: daysAgo(40) });
  const medina = await mk("Medina Telecom", "negotiation", { contactName: "Leïla (Marketing)", firstContactAt: daysAgo(30) });
  const carthage = await mk("Carthage Bank", "dossier_sent", { firstContactAt: daysAgo(20) });
  const atlas = await mk("Atlas Mobility", "reply_to_qualify", { firstContactAt: daysAgo(6) });
  const edu = await mk("EduSmart Academy", "handshake_sent", { firstContactAt: daysAgo(3) });
  await mk("Hannibal Sport", "selected");
  await mk("Jasmin Foods", "identified");
  await mk("Elissa Pharma", "identified");
  const zitouna = await mk("Zitouna Média", "lost", { lostReason: "Refus : budget 2027 déjà engagé", firstContactAt: daysAgo(25) });

  for (const [p, days] of [[numeria, 40], [medina, 30], [carthage, 20], [atlas, 6], [edu, 3], [zitouna, 25]] as const) {
    await msg(p.id, { direction: "outbound", kind: "handshake", toEmail: p.contactEmail, subject: "Hack4Tunis 2027 : un partenariat à explorer ?", body: "Bonjour,\n\nNous organisons Hack4Tunis 2027, qui réunira 400 étudiants et jeunes développeurs à Tunis. Seriez-vous ouvert(e) à un court échange ?\n\nBien cordialement,\nAmina\nJeunes Innovateurs de Tunis via SponsAi", status: "sent", sentAt: daysAgo(days), approvedAt: daysAgo(days) });
  }
  await msg(atlas.id, { direction: "inbound", kind: "reply", body: "Bonjour, merci pour votre message. Le concept nous intéresse, pouvez-vous nous en dire plus sur le public et les formats possibles ?", status: "received", createdAt: daysAgo(1) });
  await msg(zitouna.id, { direction: "inbound", kind: "reply", body: "Bonjour, malheureusement notre budget partenariats 2027 est déjà engagé. Bonne continuation.", status: "received", classification: "refusal", classificationConfirmed: true, createdAt: daysAgo(22) });
  for (const p of [numeria, medina, carthage]) {
    await msg(p.id, { direction: "inbound", kind: "reply", body: "Bonjour, oui cela nous intéresse. Pouvez-vous nous envoyer votre dossier ?", status: "received", classification: "dossier_request", classificationConfirmed: true });
    await db.insert(s.qualifications).values({ organizationId: O, prospectId: p.id, version: 1, confirmedAt: new Date(), data: {
      objectives: p === numeria ? "Recruter 10 développeurs juniors" : p === medina ? "Notoriété auprès des 18-25 ans et adoption de l'offre jeunes" : "Faire connaître l'offre étudiante",
      audienceSought: "Étudiants en informatique", contributionTypes: p === medina ? ["cash", "in_kind"] : ["cash"],
      budgetRange: p === numeria ? "10 000 à 15 000 TND" : p === medina ? "20 000 à 30 000 TND" : "", timeline: "Décision avant fin février", requirements: "", decisionProcess: "Validation direction marketing", unknowns: [] } });
    const [dv] = await db.insert(s.dossierVersions).values({ organizationId: O, prospectId: p.id, version: 1, status: "sent", briefVersion: 1, qualificationVersion: 1, contentHash: contentHash(p.id), approvedAt: daysAgo(10), sentAt: daysAgo(10), content: {
      title: `Hack4Tunis 2027 : proposition de partenariat`, intro: ev.brief!.pitch, whyYou: "Votre engagement auprès des jeunes talents du numérique rejoint notre mission.",
      audience: ev.brief!.audienceValue, mutualBenefits: ev.brief!.valueProps,
      options: [{ name: "Partenaire Or", price: 25000, includes: ["Naming du défi principal", "Stand de recrutement", "Prise de parole"], rationale: "Visibilité maximale." }, { name: "Partenaire Argent", price: 12000, includes: ["Stand de recrutement", "Accès aux CV consentis"], rationale: "Orienté recrutement." }],
      activation: ["Annonce conjointe", "Défi sponsorisé"], limits: ev.brief!.negotiationLimits, questions: [], nextSteps: "Échange de 20 minutes pour ajuster l'option." } }).returning();
    // Public share link for the demo: http://localhost:3000/share/demo-carthage-bank
    if (p === carthage) await db.insert(s.shareLinks).values({ organizationId: O, dossierVersionId: dv.id, token: "demo-carthage-bank", expiresAt: new Date(Date.now() + 365 * 86_400_000) });
  }
  const [dNumeria] = await db.insert(s.deals).values({ organizationId: O, prospectId: numeria.id, status: "signed", title: "Numeria × Hack4Tunis, Partenaire Argent", proposedAmount: "12000", contractedAmount: "12000", lines: [{ benefitId: B["Stand de recrutement"], quantity: 1 }, { benefitId: B["Accès aux CV des participants (consentis)"], quantity: 1 }], contractFileName: "contrat-numeria-signe.pdf", signedAt: daysAgo(8), dueOn: "2027-03-01" }).returning();
  const [dMedina] = await db.insert(s.deals).values({ organizationId: O, prospectId: medina.id, status: "negotiating", title: "Medina Telecom × Hack4Tunis, Partenaire Or", proposedAmount: "25000", contractedAmount: "0", inKindValue: "6000", inKindDescription: "Connexion fibre et 400 cartes SIM data", lines: [{ benefitId: B["Naming du défi principal"], quantity: 1 }, { benefitId: B["Stand de recrutement"], quantity: 1 }, { benefitId: B["Prise de parole en ouverture"], quantity: 1 }], unresolved: "Demande un second stand ; demande d'exclusivité télécom à confirmer", dueOn: "2027-03-15" }).returning();
  await db.insert(s.reservations).values([
    { organizationId: O, benefitId: B["Stand de recrutement"], dealId: dNumeria.id, quantity: 1, status: "committed" },
    { organizationId: O, benefitId: B["Accès aux CV des participants (consentis)"], dealId: dNumeria.id, quantity: 1, status: "committed" },
    { organizationId: O, benefitId: B["Naming du défi principal"], dealId: dMedina.id, quantity: 1, status: "reserved", expiresAt: new Date(Date.now() + 14 * 86_400_000) },
  ]);
  await db.insert(s.payments).values({ organizationId: O, dealId: dNumeria.id, amount: "6000", receivedOn: "2026-12-05", reference: "VIR-2026-1205" });
  await msg(medina.id, { direction: "inbound", kind: "reply", body: "Merci pour le dossier. L'option Or nous intéresse, mais nous souhaiterions deux stands et l'exclusivité télécom. Le budget de 25 000 TND est possible si l'apport fibre est valorisé.", status: "received", classification: "interest", classificationConfirmed: true, createdAt: daysAgo(2) });

  await db.insert(s.activities).values([
    { organizationId: O, eventId: ev.id, prospectId: numeria.id, type: "deal_signed", summary: "Contrat signé avec Numeria Software (12 000 TND)", createdAt: daysAgo(8) },
    { organizationId: O, eventId: ev.id, prospectId: medina.id, type: "reply", summary: "Medina Telecom a répondu au dossier", createdAt: daysAgo(2) },
    { organizationId: O, eventId: ev.id, prospectId: atlas.id, type: "reply", summary: "Nouvelle réponse d'Atlas Mobility à qualifier", createdAt: daysAgo(1) },
  ]);
  await seedHistory(db, O, companyIds);
  console.log("Demo account: demo@sponsai.test / demo1234");
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });

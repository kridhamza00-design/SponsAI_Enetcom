import {
  pgTable, uuid, text, timestamp, integer, numeric, boolean, jsonb, date, pgEnum, uniqueIndex, index,
} from "drizzle-orm/pg-core";

/* ───────────── Enums ───────────── */
export const roleEnum = pgEnum("member_role", ["owner", "admin", "member"]);
export const dnaStatusEnum = pgEnum("dna_status", ["draft", "confirmed"]);
export const eventStatusEnum = pgEnum("event_status", ["draft", "active", "negotiation", "closed"]);
export const factKindEnum = pgEnum("fact_kind", ["sponsorship", "csr", "territory", "marketing", "objective", "audience"]);
export const verificationEnum = pgEnum("verification_status", ["verified", "unverified"]);
export const needKindEnum = pgEnum("need_kind", ["cash", "in_kind", "service"]);
export const stageEnum = pgEnum("prospect_stage", [
  "identified", "selected", "handshake_sent", "reply_to_qualify", "interested", "qualification",
  "dossier_ready", "dossier_sent", "negotiation", "agreed", "signed", "lost",
]);
export const msgDirectionEnum = pgEnum("message_direction", ["outbound", "inbound"]);
export const msgKindEnum = pgEnum("message_kind", ["handshake", "followup", "dossier", "reply", "negotiation"]);
export const msgStatusEnum = pgEnum("message_status", ["draft", "approved", "sent", "failed", "uncertain", "received"]);
export const replyClassEnum = pgEnum("reply_class", [
  "interest", "dossier_request", "question", "redirect", "auto_reply", "refusal", "unsubscribe",
]);
export const dossierStatusEnum = pgEnum("dossier_status", ["draft", "approved", "sent"]);
export const dealStatusEnum = pgEnum("deal_status", ["proposed", "negotiating", "agreed", "signed", "cancelled"]);
export const negotiationModeEnum = pgEnum("negotiation_mode", ["manual", "hybrid", "autopilot"]);
export const companySourceEnum = pgEnum("company_source", ["base", "past_event", "web_search", "website", "import", "manual", "social", "enrichment"]);
export const reservationStatusEnum = pgEnum("reservation_status", ["reserved", "committed", "released"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const orgId = () => uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" });
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => numeric(name, { precision: 14, scale: 3 });

/* ───────────── Access ───────────── */
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  locale: text("locale").notNull().default("fr"),
  createdAt: created(),
}, (t) => [uniqueIndex("users_email_uq").on(t.email)]);

export type OrgDna = {
  mission?: string; sector?: string; orgType?: string; territory?: string; city?: string;
  audience?: string; audienceSize?: string; resources?: string; experience?: string;
  pastSponsors?: string; pastSponsorList?: PastSponsor[]; objectives?: string; reach?: string; channels?: string;
  teamSize?: string; foundedYear?: string; budgetRange?: string; partnerTypes?: string[]; decisionMakers?: string; values?: string; excludedSectors?: string[]; website?: string;
};
export type DnaSummary = { summary: string; strengths: string[]; tags: string[]; openQuestions: string[] };

export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  dna: jsonb("dna").$type<OrgDna>().notNull().default({}),
  dnaSummary: jsonb("dna_summary").$type<DnaSummary | null>(),
  dnaStatus: dnaStatusEnum("dna_status").notNull().default("draft"),
  dnaConfirmedAt: timestamp("dna_confirmed_at", { withTimezone: true }),
  currency: text("currency").notNull().default("TND"),
  timezone: text("timezone").notNull().default("Africa/Tunis"),
  plan: text("plan").notNull().default("trial"),
  /** Email the daily autopilot digest to every member (only when a mailbox is connected). */
  autopilotDigest: boolean("autopilot_digest").notNull().default(true),
  createdAt: created(),
});

export const memberships = pgTable("memberships", {
  id: id(),
  organizationId: orgId(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull().default("owner"),
  createdAt: created(),
}, (t) => [uniqueIndex("memberships_org_user_uq").on(t.organizationId, t.userId)]);

/* ───────────── Shared reference (common base) ───────────── */
export const companies = pgTable("companies", {
  id: id(),
  /** null = shared reference base; set = private to that organization (imports, web finds). */
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  source: companySourceEnum("source").notNull().default("base"),
  socialLinks: text("social_links").array().notNull().default([]),
  name: text("name").notNull(),
  domain: text("domain"),
  sector: text("sector").notNull(),
  city: text("city"),
  territories: text("territories").array().notNull().default([]),
  audienceTags: text("audience_tags").array().notNull().default([]),
  size: text("size"),
  description: text("description"),
  website: text("website"),
  genericEmail: text("generic_email"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [index("companies_domain_idx").on(t.domain), index("companies_org_idx").on(t.organizationId)]);

export const companyFacts = pgTable("company_facts", {
  id: id(),
  companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  /** null = shared fact; set = private fact found or added by that organization. */
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
  kind: factKindEnum("kind").notNull(),
  statement: text("statement").notNull(),
  sourceUrl: text("source_url"),
  excerpt: text("excerpt"),
  observedOn: date("observed_on"),
  year: integer("year"),
  verification: verificationEnum("verification").notNull().default("unverified"),
  verifiedBy: uuid("verified_by"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  dismissed: boolean("dismissed").notNull().default(false),
  createdAt: created(),
}, (t) => [index("company_facts_company_idx").on(t.companyId)]);

/* ───────────── Events and offer ───────────── */
export type EventBrief = {
  pitch: string; audienceValue: string; valueProps: string[]; idealPartners: string[];
  negotiationLimits: string[]; openPoints: string[];
};

export type PastSponsor = { name: string; event?: string; year?: number; support?: string; amount?: string };

export const events = pgTable("events", {
  id: id(),
  organizationId: orgId(),
  name: text("name").notNull(),
  type: text("type").notNull().default("conference"),
  description: text("description"),
  startsOn: date("starts_on"),
  endsOn: date("ends_on"),
  city: text("city"),
  venue: text("venue"),
  format: text("format").notNull().default("in_person"),
  website: text("website"),
  audienceSize: integer("audience_size"),
  audienceDescription: text("audience_description"),
  audienceTags: text("audience_tags").array().notNull().default([]),
  budget: money("budget"),
  targetAmount: money("target_amount"),
  currency: text("currency").notNull().default("TND"),
  excludedSectors: text("excluded_sectors").array().notNull().default([]),
  constraints: text("constraints"),
  status: eventStatusEnum("status").notNull().default("draft"),
  pastSponsors: jsonb("past_sponsors").$type<PastSponsor[]>().notNull().default([]),
  negotiationMode: negotiationModeEnum("negotiation_mode").notNull().default("hybrid"),
  brief: jsonb("brief").$type<EventBrief | null>(),
  briefVersion: integer("brief_version").notNull().default(0),
  briefConfirmedAt: timestamp("brief_confirmed_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [index("events_org_idx").on(t.organizationId)]);

export const eventNeeds = pgTable("event_needs", {
  id: id(),
  organizationId: orgId(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  kind: needKindEnum("kind").notNull().default("cash"),
  label: text("label").notNull(),
  quantity: integer("quantity"),
  amount: money("amount"),
  priority: integer("priority").notNull().default(2),
  createdAt: created(),
});

export const benefits = pgTable("benefits", {
  id: id(),
  organizationId: orgId(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category").notNull().default("visibility"),
  quantityTotal: integer("quantity_total").notNull().default(1),
  unitCost: money("unit_cost").notNull().default("0"),
  unitValue: money("unit_value").notNull().default("0"),
  exclusive: boolean("exclusive").notNull().default(false),
  createdAt: created(),
});

export type PackageLine = { benefitId: string; quantity: number };
export const packages = pgTable("packages", {
  id: id(),
  organizationId: orgId(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  price: money("price").notNull(),
  description: text("description"),
  lines: jsonb("lines").$type<PackageLine[]>().notNull().default([]),
  createdAt: created(),
});

/* ───────────── Prospection ───────────── */
export type MatchCriterion = { score: 0 | 1 | 2 | null; reason: string; evidence: string[] };
export type MatchResult = {
  blocked: string | null;
  audience: MatchCriterion; territory: MatchCriterion; fit: MatchCriterion;
  total: number | null; version: string;
};

export type AutopilotMandate = { maxDealValue: number; minPrice: number; allowedConcessions: string[]; forbidden: string[] };
export type ProspectInsight = {
  summary: string; whereWeAre: string; sponsorWants: string[];
  recommendations: { title: string; why: string; action: "reply" | "dossier" | "deal" | "call" | "wait" | "close" }[];
  risks: string[];
};

export const prospects = pgTable("prospects", {
  id: id(),
  organizationId: orgId(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  companyId: uuid("company_id").notNull().references(() => companies.id),
  stage: stageEnum("stage").notNull().default("identified"),
  match: jsonb("match").$type<MatchResult>().notNull(),
  score: integer("score"),
  contactName: text("contact_name"),
  contactEmail: text("contact_email"),
  contactRole: text("contact_role"),
  notes: text("notes"),
  lostReason: text("lost_reason"),
  source: companySourceEnum("source").notNull().default("base"),
  modeOverride: negotiationModeEnum("mode_override"),
  mandate: jsonb("mandate").$type<AutopilotMandate | null>(),
  insight: jsonb("insight").$type<ProspectInsight | null>(),
  insightAt: timestamp("insight_at", { withTimezone: true }),
  firstContactAt: timestamp("first_contact_at", { withTimezone: true }),
  stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: created(),
}, (t) => [uniqueIndex("prospects_event_company_uq").on(t.eventId, t.companyId), index("prospects_org_idx").on(t.organizationId)]);

export const messages = pgTable("messages", {
  id: id(),
  organizationId: orgId(),
  prospectId: uuid("prospect_id").notNull().references(() => prospects.id, { onDelete: "cascade" }),
  direction: msgDirectionEnum("direction").notNull(),
  kind: msgKindEnum("kind").notNull(),
  toEmail: text("to_email"),
  subject: text("subject"),
  body: text("body").notNull(),
  revision: integer("revision").notNull().default(1),
  contentHash: text("content_hash").notNull(),
  status: msgStatusEnum("status").notNull().default("draft"),
  approvedHash: text("approved_hash"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  providerMessageId: text("provider_message_id"),
  idempotencyKey: text("idempotency_key"),
  threadKey: text("thread_key"),
  fromEmail: text("from_email"),
  sentByAi: boolean("sent_by_ai").notNull().default(false),
  escalationReason: text("escalation_reason"),
  createdBy: uuid("created_by"),
  classification: replyClassEnum("classification"),
  classificationConfidence: text("classification_confidence"),
  classificationConfirmed: boolean("classification_confirmed").notNull().default(false),
  createdAt: created(),
}, (t) => [uniqueIndex("messages_idem_uq").on(t.idempotencyKey), index("messages_prospect_idx").on(t.prospectId)]);

export type SponsorQualification = {
  objectives: string; audienceSought: string; contributionTypes: string[]; budgetRange: string;
  timeline: string; requirements: string; decisionProcess: string; unknowns: string[];
};
export const qualifications = pgTable("qualifications", {
  id: id(),
  organizationId: orgId(),
  prospectId: uuid("prospect_id").notNull().references(() => prospects.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  data: jsonb("data").$type<SponsorQualification>().notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [uniqueIndex("qualifications_prospect_version_uq").on(t.prospectId, t.version)]);

export type DossierContent = {
  title: string; intro: string; whyYou: string; audience: string; mutualBenefits: string[];
  options: { name: string; price: number; includes: string[]; rationale: string }[];
  activation: string[]; limits: string[]; questions: string[]; nextSteps: string;
};
export const dossierVersions = pgTable("dossier_versions", {
  id: id(),
  organizationId: orgId(),
  prospectId: uuid("prospect_id").notNull().references(() => prospects.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  content: jsonb("content").$type<DossierContent>().notNull(),
  status: dossierStatusEnum("status").notNull().default("draft"),
  briefVersion: integer("brief_version").notNull(),
  qualificationVersion: integer("qualification_version").notNull(),
  contentHash: text("content_hash").notNull(),
  needsReview: boolean("needs_review").notNull().default(false),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [uniqueIndex("dossier_versions_prospect_version_uq").on(t.prospectId, t.version)]);

export const shareLinks = pgTable("share_links", {
  id: id(),
  organizationId: orgId(),
  dossierVersionId: uuid("dossier_version_id").notNull().references(() => dossierVersions.id, { onDelete: "cascade" }),
  token: text("token").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [uniqueIndex("share_links_token_uq").on(t.token)]);

/* ───────────── Deals and money ───────────── */
export type DealLine = { benefitId: string; quantity: number };
export const deals = pgTable("deals", {
  id: id(),
  organizationId: orgId(),
  prospectId: uuid("prospect_id").notNull().references(() => prospects.id, { onDelete: "cascade" }),
  status: dealStatusEnum("status").notNull().default("proposed"),
  title: text("title").notNull(),
  proposedAmount: money("proposed_amount").notNull().default("0"),
  contractedAmount: money("contracted_amount").notNull().default("0"),
  inKindValue: money("in_kind_value").notNull().default("0"),
  inKindDescription: text("in_kind_description"),
  currency: text("currency").notNull().default("TND"),
  lines: jsonb("lines").$type<DealLine[]>().notNull().default([]),
  exclusivity: text("exclusivity"),
  unresolved: text("unresolved"),
  dueOn: date("due_on"),
  contractFileName: text("contract_file_name"),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [index("deals_org_idx").on(t.organizationId)]);

export const reservations = pgTable("reservations", {
  id: id(),
  organizationId: orgId(),
  benefitId: uuid("benefit_id").notNull().references(() => benefits.id, { onDelete: "cascade" }),
  dealId: uuid("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  status: reservationStatusEnum("status").notNull().default("reserved"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  createdAt: created(),
});

export const payments = pgTable("payments", {
  id: id(),
  organizationId: orgId(),
  dealId: uuid("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  amount: money("amount").notNull(),
  currency: text("currency").notNull().default("TND"),
  kind: text("kind").notNull().default("cash"),
  receivedOn: date("received_on").notNull(),
  reference: text("reference"),
  createdAt: created(),
});

/* ───────────── Operations ───────────── */
export const activities = pgTable("activities", {
  id: id(),
  organizationId: orgId(),
  eventId: uuid("event_id"),
  prospectId: uuid("prospect_id"),
  actorId: uuid("actor_id"),
  type: text("type").notNull(),
  summary: text("summary").notNull(),
  createdAt: created(),
}, (t) => [index("activities_org_idx").on(t.organizationId, t.createdAt)]);

export const usageEvents = pgTable("usage_events", {
  id: id(),
  organizationId: orgId(),
  eventId: uuid("event_id"),
  operation: text("operation").notNull(),
  provider: text("provider").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  costTnd: money("cost_tnd").notNull().default("0"),
  durationMs: integer("duration_ms").notNull().default(0),
  createdAt: created(),
});

export const suppressions = pgTable("suppressions", {
  id: id(),
  organizationId: orgId(),
  email: text("email").notNull(),
  reason: text("reason").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("suppressions_org_email_uq").on(t.organizationId, t.email)]);

export const invitations = pgTable("invitations", {
  id: id(),
  organizationId: orgId(),
  email: text("email"),
  token: text("token").notNull(),
  role: roleEnum("role").notNull().default("member"),
  invitedBy: uuid("invited_by"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [uniqueIndex("invitations_token_uq").on(t.token)]);

/** Mailbox and API connections. Secrets are stored encrypted (AES-256-GCM with INTEGRATIONS_KEY). */
export const integrations = pgTable("integrations", {
  id: id(),
  organizationId: orgId(),
  provider: text("provider").notNull(),
  account: text("account"),
  secretEnc: text("secret_enc"),
  status: text("status").notNull().default("active"),
  meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [uniqueIndex("integrations_org_provider_uq").on(t.organizationId, t.provider)]);

/** What the autopilot did in a day, per organisation. Built once a day; emailed to members when a mailbox is connected. */
export type DigestContent = {
  sent: { prospectId: string; eventId: string; company: string; subject: string | null; amount: number | null; at: string }[];
  escalated: { prospectId: string; eventId: string; company: string; reason: string; at: string }[];
  waiting: { prospectId: string; eventId: string; company: string; since: string }[];
};
export const autopilotDigests = pgTable("autopilot_digests", {
  id: id(),
  organizationId: orgId(),
  day: date("day").notNull(),
  content: jsonb("content").$type<DigestContent>().notNull(),
  emailedTo: jsonb("emailed_to").$type<string[]>().notNull().default([]),
  emailedAt: timestamp("emailed_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [uniqueIndex("autopilot_digests_org_day_uq").on(t.organizationId, t.day)]);

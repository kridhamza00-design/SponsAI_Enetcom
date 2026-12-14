CREATE TYPE "public"."company_source" AS ENUM('base', 'past_event', 'web_search', 'website', 'import', 'manual', 'social', 'enrichment');--> statement-breakpoint
CREATE TYPE "public"."negotiation_mode" AS ENUM('manual', 'hybrid', 'autopilot');--> statement-breakpoint
CREATE TABLE "integrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"account" text,
	"secret_enc" text,
	"status" text DEFAULT 'active' NOT NULL,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_sync_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text,
	"token" text NOT NULL,
	"role" "member_role" DEFAULT 'member' NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "companies_domain_uq";--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "actor_id" uuid;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "source" "company_source" DEFAULT 'base' NOT NULL;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "social_links" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "company_facts" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "company_facts" ADD COLUMN "verified_by" uuid;--> statement-breakpoint
ALTER TABLE "company_facts" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "company_facts" ADD COLUMN "dismissed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "past_sponsors" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "negotiation_mode" "negotiation_mode" DEFAULT 'hybrid' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "thread_key" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "from_email" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "sent_by_ai" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "escalation_reason" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "source" "company_source" DEFAULT 'base' NOT NULL;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "mode_override" "negotiation_mode";--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "mandate" jsonb;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "insight" jsonb;--> statement-breakpoint
ALTER TABLE "prospects" ADD COLUMN "insight_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "integrations" ADD CONSTRAINT "integrations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "integrations_org_provider_uq" ON "integrations" USING btree ("organization_id","provider");--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_token_uq" ON "invitations" USING btree ("token");--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_facts" ADD CONSTRAINT "company_facts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "companies_domain_idx" ON "companies" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "companies_org_idx" ON "companies" USING btree ("organization_id");
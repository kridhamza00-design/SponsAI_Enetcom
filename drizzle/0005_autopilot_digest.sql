CREATE TABLE "autopilot_digests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"day" date NOT NULL,
	"content" jsonb NOT NULL,
	"emailed_to" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"emailed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "autopilot_digest" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "autopilot_digests" ADD CONSTRAINT "autopilot_digests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "autopilot_digests_org_day_uq" ON "autopilot_digests" USING btree ("organization_id","day");--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON autopilot_digests TO sponsai_app;--> statement-breakpoint
ALTER TABLE autopilot_digests ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE autopilot_digests FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON autopilot_digests USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());
--> statement-breakpoint
-- Daily digest job: organisations with at least one event or sponsor on autopilot.
CREATE OR REPLACE FUNCTION autopilot_orgs()
RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT e.organization_id FROM events e
  LEFT JOIN prospects p ON p.event_id = e.id
  WHERE e.negotiation_mode = 'autopilot' OR p.mode_override = 'autopilot'
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION autopilot_orgs() TO sponsai_app;

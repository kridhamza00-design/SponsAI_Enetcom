-- Row-level security: every private table is scoped to the organization set in app.org_id.
-- The runtime role (sponsai_app) has no BYPASSRLS; the owner role is used only for migrations and seeding.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sponsai_app') THEN
    CREATE ROLE sponsai_app NOLOGIN;
  END IF;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_org_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.org_id', true), '')::uuid
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO sponsai_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON users TO sponsai_app;--> statement-breakpoint
GRANT SELECT ON companies, company_facts TO sponsai_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON organizations TO sponsai_app;--> statement-breakpoint
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON organizations USING (id = app_org_id()) WITH CHECK (id = app_org_id());--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON memberships TO sponsai_app;--> statement-breakpoint
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON memberships USING (organization_id = app_org_id() OR user_id = app_user_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON events TO sponsai_app;--> statement-breakpoint
ALTER TABLE events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE events FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON events USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON event_needs TO sponsai_app;--> statement-breakpoint
ALTER TABLE event_needs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE event_needs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON event_needs USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON benefits TO sponsai_app;--> statement-breakpoint
ALTER TABLE benefits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE benefits FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON benefits USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON packages TO sponsai_app;--> statement-breakpoint
ALTER TABLE packages ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE packages FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON packages USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON prospects TO sponsai_app;--> statement-breakpoint
ALTER TABLE prospects ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE prospects FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON prospects USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON messages TO sponsai_app;--> statement-breakpoint
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE messages FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON messages USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON qualifications TO sponsai_app;--> statement-breakpoint
ALTER TABLE qualifications ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE qualifications FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON qualifications USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON dossier_versions TO sponsai_app;--> statement-breakpoint
ALTER TABLE dossier_versions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE dossier_versions FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON dossier_versions USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON share_links TO sponsai_app;--> statement-breakpoint
ALTER TABLE share_links ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE share_links FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON share_links USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON deals TO sponsai_app;--> statement-breakpoint
ALTER TABLE deals ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE deals FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON deals USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON reservations TO sponsai_app;--> statement-breakpoint
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE reservations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON reservations USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON payments TO sponsai_app;--> statement-breakpoint
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE payments FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON payments USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON activities TO sponsai_app;--> statement-breakpoint
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE activities FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON activities USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON usage_events TO sponsai_app;--> statement-breakpoint
ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE usage_events FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON usage_events USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON suppressions TO sponsai_app;--> statement-breakpoint
ALTER TABLE suppressions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE suppressions FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON suppressions USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
-- Public, read-only access to one dossier version through an unexpired, unrevoked share token.
CREATE OR REPLACE FUNCTION public_dossier_by_token(p_token text)
RETURNS TABLE (content jsonb, version integer, org_name text, event_name text, company_name text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT dv.content, dv.version, o.name, e.name, c.name, s.expires_at
  FROM share_links s
  JOIN dossier_versions dv ON dv.id = s.dossier_version_id
  JOIN prospects p ON p.id = dv.prospect_id
  JOIN events e ON e.id = p.event_id
  JOIN companies c ON c.id = p.company_id
  JOIN organizations o ON o.id = s.organization_id
  WHERE s.token = p_token AND s.revoked_at IS NULL AND s.expires_at > now()
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public_dossier_by_token(text) TO sponsai_app;

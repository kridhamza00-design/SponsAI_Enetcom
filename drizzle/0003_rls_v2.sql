-- Companies and facts: shared rows (organization_id IS NULL) are readable by everyone;
-- private rows (imports, web finds) belong to one organization.
GRANT INSERT, UPDATE, DELETE ON companies, company_facts TO sponsai_app;--> statement-breakpoint
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE companies FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY shared_read ON companies FOR SELECT USING (organization_id IS NULL OR organization_id = app_org_id());--> statement-breakpoint
CREATE POLICY own_insert ON companies FOR INSERT WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
CREATE POLICY own_update ON companies FOR UPDATE USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
CREATE POLICY own_delete ON companies FOR DELETE USING (organization_id = app_org_id());--> statement-breakpoint
ALTER TABLE company_facts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE company_facts FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY shared_read ON company_facts FOR SELECT USING (organization_id IS NULL OR organization_id = app_org_id());--> statement-breakpoint
CREATE POLICY own_insert ON company_facts FOR INSERT WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
CREATE POLICY own_update ON company_facts FOR UPDATE USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
CREATE POLICY own_delete ON company_facts FOR DELETE USING (organization_id = app_org_id());--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON invitations, integrations TO sponsai_app;--> statement-breakpoint
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE invitations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON invitations USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE integrations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY org_isolation ON integrations USING (organization_id = app_org_id()) WITH CHECK (organization_id = app_org_id());--> statement-breakpoint
-- Looking up an invitation before the visitor belongs to the organization.
CREATE OR REPLACE FUNCTION invitation_by_token(p_token text)
RETURNS TABLE (id uuid, organization_id uuid, org_name text, email text, role member_role, expires_at timestamptz, accepted_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.id, i.organization_id, o.name, i.email, i.role, i.expires_at, i.accepted_at
  FROM invitations i JOIN organizations o ON o.id = i.organization_id
  WHERE i.token = p_token
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION invitation_by_token(text) TO sponsai_app;--> statement-breakpoint
-- Inbound mail routing: find the organization that owns a Gmail integration (used by the sync worker only).
CREATE OR REPLACE FUNCTION integration_orgs(p_provider text)
RETURNS TABLE (organization_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT organization_id FROM integrations WHERE provider = p_provider AND status = 'active'
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION integration_orgs(text) TO sponsai_app;

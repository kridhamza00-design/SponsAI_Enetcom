-- Public dossier page: add the event facts the page shows next to the dossier, and never serve a draft.
DROP FUNCTION IF EXISTS public_dossier_by_token(text);--> statement-breakpoint
CREATE FUNCTION public_dossier_by_token(p_token text)
RETURNS TABLE (
  content jsonb, version integer, org_name text, event_name text, company_name text, expires_at timestamptz,
  currency text, starts_on date, ends_on date, city text, venue text, audience_size integer, org_website text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT dv.content, dv.version, o.name, e.name, c.name, s.expires_at,
         e.currency, e.starts_on, e.ends_on, e.city, e.venue, e.audience_size, NULLIF(o.dna->>'website', '')
  FROM share_links s
  JOIN dossier_versions dv ON dv.id = s.dossier_version_id
  JOIN prospects p ON p.id = dv.prospect_id
  JOIN events e ON e.id = p.event_id
  JOIN companies c ON c.id = p.company_id
  JOIN organizations o ON o.id = s.organization_id
  WHERE s.token = p_token AND s.revoked_at IS NULL AND s.expires_at > now() AND dv.status <> 'draft'
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public_dossier_by_token(text) TO sponsai_app;

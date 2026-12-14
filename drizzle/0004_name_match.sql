-- Accent-insensitive company name matching for de-duplication.
CREATE OR REPLACE FUNCTION unaccent_name(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT translate(lower(t), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy')
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION unaccent_name(text) TO sponsai_app;

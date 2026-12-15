--
-- PostgreSQL database dump
--

\restrict ZgjhGl5KtEd7EuTJ9j3jOGsxBjggHhLUQFWsHzL7PKyoPNt86VgS2PcyrERHXiw

-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: drizzle; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA drizzle;


--
-- Name: company_source; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.company_source AS ENUM (
    'base',
    'past_event',
    'web_search',
    'website',
    'import',
    'manual',
    'social',
    'enrichment'
);


--
-- Name: deal_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.deal_status AS ENUM (
    'proposed',
    'negotiating',
    'agreed',
    'signed',
    'cancelled'
);


--
-- Name: dna_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.dna_status AS ENUM (
    'draft',
    'confirmed'
);


--
-- Name: dossier_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.dossier_status AS ENUM (
    'draft',
    'approved',
    'sent'
);


--
-- Name: event_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.event_status AS ENUM (
    'draft',
    'active',
    'negotiation',
    'closed'
);


--
-- Name: fact_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.fact_kind AS ENUM (
    'sponsorship',
    'csr',
    'territory',
    'marketing',
    'objective',
    'audience'
);


--
-- Name: member_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.member_role AS ENUM (
    'owner',
    'admin',
    'member'
);


--
-- Name: message_direction; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.message_direction AS ENUM (
    'outbound',
    'inbound'
);


--
-- Name: message_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.message_kind AS ENUM (
    'handshake',
    'followup',
    'dossier',
    'reply',
    'negotiation'
);


--
-- Name: message_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.message_status AS ENUM (
    'draft',
    'approved',
    'sent',
    'failed',
    'uncertain',
    'received'
);


--
-- Name: need_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.need_kind AS ENUM (
    'cash',
    'in_kind',
    'service'
);


--
-- Name: negotiation_mode; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.negotiation_mode AS ENUM (
    'manual',
    'hybrid',
    'autopilot'
);


--
-- Name: prospect_stage; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.prospect_stage AS ENUM (
    'identified',
    'selected',
    'handshake_sent',
    'reply_to_qualify',
    'interested',
    'qualification',
    'dossier_ready',
    'dossier_sent',
    'negotiation',
    'agreed',
    'signed',
    'lost'
);


--
-- Name: reply_class; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.reply_class AS ENUM (
    'interest',
    'dossier_request',
    'question',
    'redirect',
    'auto_reply',
    'refusal',
    'unsubscribe'
);


--
-- Name: reservation_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.reservation_status AS ENUM (
    'reserved',
    'committed',
    'released'
);


--
-- Name: verification_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.verification_status AS ENUM (
    'verified',
    'unverified'
);


--
-- Name: app_org_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.app_org_id() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$
  SELECT NULLIF(current_setting('app.org_id', true), '')::uuid
$$;


--
-- Name: app_user_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.app_user_id() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;


--
-- Name: autopilot_orgs(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.autopilot_orgs() RETURNS TABLE(organization_id uuid)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT DISTINCT e.organization_id FROM events e
  LEFT JOIN prospects p ON p.event_id = e.id
  WHERE e.negotiation_mode = 'autopilot' OR p.mode_override = 'autopilot'
$$;


--
-- Name: integration_orgs(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.integration_orgs(p_provider text) RETURNS TABLE(organization_id uuid)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT organization_id FROM integrations WHERE provider = p_provider AND status = 'active'
$$;


--
-- Name: invitation_by_token(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.invitation_by_token(p_token text) RETURNS TABLE(id uuid, organization_id uuid, org_name text, email text, role public.member_role, expires_at timestamp with time zone, accepted_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT i.id, i.organization_id, o.name, i.email, i.role, i.expires_at, i.accepted_at
  FROM invitations i JOIN organizations o ON o.id = i.organization_id
  WHERE i.token = p_token
$$;


--
-- Name: public_dossier_by_token(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.public_dossier_by_token(p_token text) RETURNS TABLE(content jsonb, version integer, org_name text, event_name text, company_name text, expires_at timestamp with time zone, currency text, starts_on date, ends_on date, city text, venue text, audience_size integer, org_website text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
  SELECT dv.content, dv.version, o.name, e.name, c.name, s.expires_at,
         e.currency, e.starts_on, e.ends_on, e.city, e.venue, e.audience_size, NULLIF(o.dna->>'website', '')
  FROM share_links s
  JOIN dossier_versions dv ON dv.id = s.dossier_version_id
  JOIN prospects p ON p.id = dv.prospect_id
  JOIN events e ON e.id = p.event_id
  JOIN companies c ON c.id = p.company_id
  JOIN organizations o ON o.id = s.organization_id
  WHERE s.token = p_token AND s.revoked_at IS NULL AND s.expires_at > now() AND dv.status <> 'draft'
$$;


--
-- Name: unaccent_name(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.unaccent_name(t text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$
  SELECT translate(lower(t), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy')
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: __drizzle_migrations; Type: TABLE; Schema: drizzle; Owner: -
--

CREATE TABLE drizzle.__drizzle_migrations (
    id integer NOT NULL,
    hash text NOT NULL,
    created_at bigint
);


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE; Schema: drizzle; Owner: -
--

CREATE SEQUENCE drizzle.__drizzle_migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE OWNED BY; Schema: drizzle; Owner: -
--

ALTER SEQUENCE drizzle.__drizzle_migrations_id_seq OWNED BY drizzle.__drizzle_migrations.id;


--
-- Name: activities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    event_id uuid,
    prospect_id uuid,
    type text NOT NULL,
    summary text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    actor_id uuid
);

ALTER TABLE ONLY public.activities FORCE ROW LEVEL SECURITY;


--
-- Name: autopilot_digests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.autopilot_digests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    day date NOT NULL,
    content jsonb NOT NULL,
    emailed_to jsonb DEFAULT '[]'::jsonb NOT NULL,
    emailed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.autopilot_digests FORCE ROW LEVEL SECURITY;


--
-- Name: benefits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.benefits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    event_id uuid NOT NULL,
    name text NOT NULL,
    category text DEFAULT 'visibility'::text NOT NULL,
    quantity_total integer DEFAULT 1 NOT NULL,
    unit_cost numeric(14,3) DEFAULT '0'::numeric NOT NULL,
    unit_value numeric(14,3) DEFAULT '0'::numeric NOT NULL,
    exclusive boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.benefits FORCE ROW LEVEL SECURITY;


--
-- Name: companies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.companies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    domain text,
    sector text NOT NULL,
    city text,
    territories text[] DEFAULT '{}'::text[] NOT NULL,
    audience_tags text[] DEFAULT '{}'::text[] NOT NULL,
    size text,
    description text,
    website text,
    generic_email text,
    reviewed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid,
    source public.company_source DEFAULT 'base'::public.company_source NOT NULL,
    social_links text[] DEFAULT '{}'::text[] NOT NULL
);

ALTER TABLE ONLY public.companies FORCE ROW LEVEL SECURITY;


--
-- Name: company_facts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.company_facts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    kind public.fact_kind NOT NULL,
    statement text NOT NULL,
    source_url text,
    excerpt text,
    observed_on date,
    year integer,
    verification public.verification_status DEFAULT 'unverified'::public.verification_status NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    organization_id uuid,
    verified_by uuid,
    verified_at timestamp with time zone,
    dismissed boolean DEFAULT false NOT NULL
);

ALTER TABLE ONLY public.company_facts FORCE ROW LEVEL SECURITY;


--
-- Name: deals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deals (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    prospect_id uuid NOT NULL,
    status public.deal_status DEFAULT 'proposed'::public.deal_status NOT NULL,
    title text NOT NULL,
    proposed_amount numeric(14,3) DEFAULT '0'::numeric NOT NULL,
    contracted_amount numeric(14,3) DEFAULT '0'::numeric NOT NULL,
    in_kind_value numeric(14,3) DEFAULT '0'::numeric NOT NULL,
    in_kind_description text,
    currency text DEFAULT 'TND'::text NOT NULL,
    lines jsonb DEFAULT '[]'::jsonb NOT NULL,
    exclusivity text,
    unresolved text,
    due_on date,
    contract_file_name text,
    signed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.deals FORCE ROW LEVEL SECURITY;


--
-- Name: dossier_versions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dossier_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    prospect_id uuid NOT NULL,
    version integer NOT NULL,
    content jsonb NOT NULL,
    status public.dossier_status DEFAULT 'draft'::public.dossier_status NOT NULL,
    brief_version integer NOT NULL,
    qualification_version integer NOT NULL,
    content_hash text NOT NULL,
    needs_review boolean DEFAULT false NOT NULL,
    approved_at timestamp with time zone,
    sent_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.dossier_versions FORCE ROW LEVEL SECURITY;


--
-- Name: event_needs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.event_needs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    event_id uuid NOT NULL,
    kind public.need_kind DEFAULT 'cash'::public.need_kind NOT NULL,
    label text NOT NULL,
    quantity integer,
    amount numeric(14,3),
    priority integer DEFAULT 2 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.event_needs FORCE ROW LEVEL SECURITY;


--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    name text NOT NULL,
    type text DEFAULT 'conference'::text NOT NULL,
    description text,
    starts_on date,
    ends_on date,
    city text,
    venue text,
    format text DEFAULT 'in_person'::text NOT NULL,
    website text,
    audience_size integer,
    audience_description text,
    audience_tags text[] DEFAULT '{}'::text[] NOT NULL,
    budget numeric(14,3),
    target_amount numeric(14,3),
    currency text DEFAULT 'TND'::text NOT NULL,
    excluded_sectors text[] DEFAULT '{}'::text[] NOT NULL,
    constraints text,
    status public.event_status DEFAULT 'draft'::public.event_status NOT NULL,
    brief jsonb,
    brief_version integer DEFAULT 0 NOT NULL,
    brief_confirmed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    past_sponsors jsonb DEFAULT '[]'::jsonb NOT NULL,
    negotiation_mode public.negotiation_mode DEFAULT 'hybrid'::public.negotiation_mode NOT NULL
);

ALTER TABLE ONLY public.events FORCE ROW LEVEL SECURITY;


--
-- Name: integrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.integrations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    provider text NOT NULL,
    account text,
    secret_enc text,
    status text DEFAULT 'active'::text NOT NULL,
    meta jsonb DEFAULT '{}'::jsonb NOT NULL,
    last_sync_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.integrations FORCE ROW LEVEL SECURITY;


--
-- Name: invitations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invitations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    email text,
    token text NOT NULL,
    role public.member_role DEFAULT 'member'::public.member_role NOT NULL,
    invited_by uuid,
    expires_at timestamp with time zone NOT NULL,
    accepted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.invitations FORCE ROW LEVEL SECURITY;


--
-- Name: memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.memberships (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role public.member_role DEFAULT 'owner'::public.member_role NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.memberships FORCE ROW LEVEL SECURITY;


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    prospect_id uuid NOT NULL,
    direction public.message_direction NOT NULL,
    kind public.message_kind NOT NULL,
    to_email text,
    subject text,
    body text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    content_hash text NOT NULL,
    status public.message_status DEFAULT 'draft'::public.message_status NOT NULL,
    approved_hash text,
    approved_at timestamp with time zone,
    sent_at timestamp with time zone,
    provider_message_id text,
    idempotency_key text,
    classification public.reply_class,
    classification_confidence text,
    classification_confirmed boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    thread_key text,
    from_email text,
    sent_by_ai boolean DEFAULT false NOT NULL,
    escalation_reason text,
    created_by uuid
);

ALTER TABLE ONLY public.messages FORCE ROW LEVEL SECURITY;


--
-- Name: organizations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    dna jsonb DEFAULT '{}'::jsonb NOT NULL,
    dna_summary jsonb,
    dna_status public.dna_status DEFAULT 'draft'::public.dna_status NOT NULL,
    dna_confirmed_at timestamp with time zone,
    currency text DEFAULT 'TND'::text NOT NULL,
    timezone text DEFAULT 'Africa/Tunis'::text NOT NULL,
    plan text DEFAULT 'trial'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    autopilot_digest boolean DEFAULT true NOT NULL
);

ALTER TABLE ONLY public.organizations FORCE ROW LEVEL SECURITY;


--
-- Name: packages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.packages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    event_id uuid NOT NULL,
    name text NOT NULL,
    price numeric(14,3) NOT NULL,
    description text,
    lines jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.packages FORCE ROW LEVEL SECURITY;


--
-- Name: payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    deal_id uuid NOT NULL,
    amount numeric(14,3) NOT NULL,
    currency text DEFAULT 'TND'::text NOT NULL,
    kind text DEFAULT 'cash'::text NOT NULL,
    received_on date NOT NULL,
    reference text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.payments FORCE ROW LEVEL SECURITY;


--
-- Name: prospects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.prospects (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    event_id uuid NOT NULL,
    company_id uuid NOT NULL,
    stage public.prospect_stage DEFAULT 'identified'::public.prospect_stage NOT NULL,
    match jsonb NOT NULL,
    score integer,
    contact_name text,
    contact_email text,
    contact_role text,
    notes text,
    lost_reason text,
    first_contact_at timestamp with time zone,
    stage_changed_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    source public.company_source DEFAULT 'base'::public.company_source NOT NULL,
    mode_override public.negotiation_mode,
    mandate jsonb,
    insight jsonb,
    insight_at timestamp with time zone
);

ALTER TABLE ONLY public.prospects FORCE ROW LEVEL SECURITY;


--
-- Name: qualifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.qualifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    prospect_id uuid NOT NULL,
    version integer NOT NULL,
    data jsonb NOT NULL,
    confirmed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.qualifications FORCE ROW LEVEL SECURITY;


--
-- Name: reservations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reservations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    benefit_id uuid NOT NULL,
    deal_id uuid NOT NULL,
    quantity integer NOT NULL,
    status public.reservation_status DEFAULT 'reserved'::public.reservation_status NOT NULL,
    expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.reservations FORCE ROW LEVEL SECURITY;


--
-- Name: share_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.share_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    dossier_version_id uuid NOT NULL,
    token text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.share_links FORCE ROW LEVEL SECURITY;


--
-- Name: suppressions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.suppressions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    email text NOT NULL,
    reason text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.suppressions FORCE ROW LEVEL SECURITY;


--
-- Name: usage_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usage_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    event_id uuid,
    operation text NOT NULL,
    provider text NOT NULL,
    input_tokens integer DEFAULT 0 NOT NULL,
    output_tokens integer DEFAULT 0 NOT NULL,
    cost_tnd numeric(14,3) DEFAULT '0'::numeric NOT NULL,
    duration_ms integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.usage_events FORCE ROW LEVEL SECURITY;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    name text NOT NULL,
    password_hash text NOT NULL,
    locale text DEFAULT 'fr'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: __drizzle_migrations id; Type: DEFAULT; Schema: drizzle; Owner: -
--

ALTER TABLE ONLY drizzle.__drizzle_migrations ALTER COLUMN id SET DEFAULT nextval('drizzle.__drizzle_migrations_id_seq'::regclass);


--
-- Data for Name: __drizzle_migrations; Type: TABLE DATA; Schema: drizzle; Owner: -
--

COPY drizzle.__drizzle_migrations (id, hash, created_at) FROM stdin;
1	a3d0798a3a98c7abf0428cdfc8b16da86449fe51831b8ed375e68f487462f01d	1797282954309
2	b4a0648d1ad29af9f5d7cd49cd184d01a831cd1f08950b076e51c934cf1bd253	1797282976991
3	5b90d420394b398ce44f3e837d9f8d4f266dfdf8d232bdae5fedfeb1916244a9	1797284854763
4	22ac63287b66bae462be4ef0426522ee88ed9eea4e8f8cf8e82b5cbf7ef4a381	1797284858083
5	0f61c19e7e6a511cfa38900af69fae91c5bfd6141f4fb6f92af27141085f3ece	1797285467073
6	297c68a0f831fdaaae8826370896a36176b21c5e65b50475894330305fa9a239	1797286610118
7	a835cc6edcb13d876772529216a39c264dccde3f963a827c8c67fbecf3f8c7d6	1797286611118
\.


--
-- Data for Name: activities; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.activities (id, organization_id, event_id, prospect_id, type, summary, created_at, actor_id) FROM stdin;
13d8a0e7-2520-498c-90ca-34ff67d993b3	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	a9863b2d-52a5-428c-a827-074b12e01672	deal_signed	Contrat signé avec Numeria Software (12 000 TND)	2026-12-07 07:56:50.923+00	\N
d6a4c4a1-e2e6-44b5-a758-ab5031297645	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	reply	Medina Telecom a répondu au dossier	2026-12-13 07:56:50.923+00	\N
bf48d746-8203-4665-a4d0-e05b47c456cd	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	efed39c8-ef15-4ae6-9442-9fffe6f52764	reply	Nouvelle réponse d'Atlas Mobility à qualifier	2026-12-14 07:56:50.923+00	\N
\.


--
-- Data for Name: autopilot_digests; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.autopilot_digests (id, organization_id, day, content, emailed_to, emailed_at, created_at) FROM stdin;
\.


--
-- Data for Name: benefits; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.benefits (id, organization_id, event_id, name, category, quantity_total, unit_cost, unit_value, exclusive, created_at) FROM stdin;
055b8b6e-c758-43be-af5d-6e807bb91f5c	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Naming du défi principal	naming	1	200.000	15000.000	t	2026-12-15 07:56:50.89807+00
621bba1f-c083-4113-9589-6a9fa3de4e0c	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Stand de recrutement	presence	6	400.000	3000.000	f	2026-12-15 07:56:50.89807+00
4225d0e0-a564-4a39-b9c6-f4845b87cf96	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Logo sur supports et t-shirts	visibility	10	150.000	1500.000	f	2026-12-15 07:56:50.89807+00
be71efd3-d860-4afe-9339-b006abd99ca0	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Prise de parole en ouverture	speaking	2	0.000	4000.000	f	2026-12-15 07:56:50.89807+00
e9052874-848e-47b1-a120-4cc3a7edb372	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Accès aux CV des participants (consentis)	data	4	50.000	2500.000	f	2026-12-15 07:56:50.89807+00
\.


--
-- Data for Name: companies; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.companies (id, name, domain, sector, city, territories, audience_tags, size, description, website, generic_email, reviewed_at, created_at, organization_id, source, social_links) FROM stdin;
9750b867-2022-491e-9a63-c5985add708a	Medina Telecom	medinatel.example	Télécom	Tunis	{Tunis,Sfax,Sousse,Tunisie}	{étudiants,"jeunes actifs",tech,numérique}	Grande entreprise	Opérateur mobile et internet fictif.	https://medinatel.example	partenariats@medinatel.example	2026-12-15 07:56:50.785+00	2026-12-15 07:56:50.787031+00	\N	base	{}
5e006086-40e4-4c0c-ab99-6b24b0fc19c3	Carthage Bank	carthagebank.example	Banque	Tunis	{Tunis,Tunisie}	{"jeunes actifs",entrepreneurs,étudiants,familles}	Grande entreprise	Banque de détail fictive.	https://carthagebank.example	partenariats@carthagebank.example	2026-12-15 07:56:50.792+00	2026-12-15 07:56:50.792425+00	\N	base	{}
4f56a773-21b5-4de7-947a-452dd1e16558	Sahel Assurances	sahelassur.example	Assurance	Sousse	{Sousse,Monastir,Tunisie}	{familles,sport,entrepreneurs}	ETI	Assureur régional fictif.	https://sahelassur.example	partenariats@sahelassur.example	2026-12-15 07:56:50.794+00	2026-12-15 07:56:50.795219+00	\N	base	{}
7bf37682-25b5-442f-805a-20f27ce42fdc	Jasmin Foods	jasminfoods.example	Agroalimentaire	Sfax	{Sfax,Tunisie}	{familles,"grand public",sport,santé}	ETI	Producteur fictif de jus et produits laitiers.	https://jasminfoods.example	partenariats@jasminfoods.example	2026-12-15 07:56:50.796+00	2026-12-15 07:56:50.796966+00	\N	base	{}
9754a7de-4970-4653-ada5-37936c7221f9	Atlas Mobility	atlasmobility.example	Mobilité	Tunis	{Tunis,Ariana,Tunisie}	{étudiants,"jeunes actifs",tech}	Startup	Application fictive de VTC et trottinettes.	https://atlasmobility.example	partenariats@atlasmobility.example	2026-12-15 07:56:50.798+00	2026-12-15 07:56:50.798985+00	\N	base	{}
b9328f6f-c918-4889-807d-129718f4ca07	Kairouan Textiles	kairouantex.example	Industrie	Kairouan	{Kairouan,Tunisie}	{mode,artisanat,culture}	PME	Fabricant textile fictif.	https://kairouantex.example	partenariats@kairouantex.example	2026-12-15 07:56:50.8+00	2026-12-15 07:56:50.800354+00	\N	base	{}
6aa257ba-675b-4cb5-a5cc-2a7c410fba9b	Djerba Hospitality Group	djerbahg.example	Tourisme	Djerba	{Djerba,Médenine,Tunisie}	{tourisme,culture,musique,international}	ETI	Groupe hôtelier fictif.	https://djerbahg.example	partenariats@djerbahg.example	2026-12-15 07:56:50.801+00	2026-12-15 07:56:50.801638+00	\N	base	{}
0ce1ff9a-1554-4eb9-8ff3-811c4f083c27	Numeria Software	numeria.example	Technologie	Tunis	{Tunis,Sousse,Tunisie,International}	{tech,étudiants,développeurs,numérique}	PME	Éditeur de logiciels fictif qui recrute des développeurs.	https://numeria.example	partenariats@numeria.example	2026-12-15 07:56:50.802+00	2026-12-15 07:56:50.802899+00	\N	base	{}
90cf1214-0564-497e-aa2c-c00f12789f95	Olivia Cosmetics	oliviacos.example	Cosmétique	Tunis	{Tunis,Tunisie}	{femmes,"jeunes actifs",mode,bien-être}	PME	Marque fictive de cosmétiques à l'huile d'olive.	https://oliviacos.example	partenariats@oliviacos.example	2026-12-15 07:56:50.804+00	2026-12-15 07:56:50.804763+00	\N	base	{}
c7a00b45-9290-4f69-8afe-2ea6e50b3ab0	Bizerte Énergie	bizerteenergie.example	Énergie	Bizerte	{Bizerte,Tunisie}	{environnement,entrepreneurs,industrie}	ETI	Installateur fictif de solaire.	https://bizerteenergie.example	partenariats@bizerteenergie.example	2026-12-15 07:56:50.805+00	2026-12-15 07:56:50.806136+00	\N	base	{}
9f42f2bf-eb85-4500-9750-7d94afa16ffa	Cap Bon Motors	capbonmotors.example	Automobile	Nabeul	{Nabeul,Tunis,Tunisie}	{familles,sport,"jeunes actifs"}	ETI	Concessionnaire automobile fictif.	https://capbonmotors.example	partenariats@capbonmotors.example	2026-12-15 07:56:50.807+00	2026-12-15 07:56:50.807219+00	\N	base	{}
b14b9546-c6e7-4b7c-8c48-ab7c5d0b293f	Hannibal Sport	hannibalsport.example	Sport	Tunis	{Tunis,Sfax,Sousse,Tunisie}	{sport,étudiants,santé,"jeunes actifs"}	PME	Distributeur fictif d'équipements sportifs.	https://hannibalsport.example	partenariats@hannibalsport.example	2026-12-15 07:56:50.808+00	2026-12-15 07:56:50.808335+00	\N	base	{}
9f487de6-ba6d-4fd0-8d47-5cde0f2ce9a1	Elissa Pharma	elissapharma.example	Santé	Sousse	{Sousse,Tunisie}	{santé,familles,professionnels}	ETI	Laboratoire pharmaceutique fictif.	https://elissapharma.example	partenariats@elissapharma.example	2026-12-15 07:56:50.809+00	2026-12-15 07:56:50.809462+00	\N	base	{}
fa3cb464-a40f-436e-8b57-9be0695c32b4	Zitouna Média	zitounamedia.example	Médias	Tunis	{Tunis,Tunisie}	{"grand public",culture,musique}	PME	Radio et média en ligne fictifs.	https://zitounamedia.example	partenariats@zitounamedia.example	2026-12-15 07:56:50.81+00	2026-12-15 07:56:50.810592+00	\N	base	{}
e5579894-2fa5-46d7-82f1-447a0b53b8e0	Tabarka Eaux	tabarkaeaux.example	Boissons	Jendouba	{Jendouba,Tunisie}	{sport,santé,"grand public",familles}	ETI	Marque d'eau minérale fictive.	https://tabarkaeaux.example	partenariats@tabarkaeaux.example	2026-12-15 07:56:50.811+00	2026-12-15 07:56:50.812187+00	\N	base	{}
fe816472-0986-4cb3-80ee-736bc6fa2893	Sfax Logistics	sfaxlog.example	Logistique	Sfax	{Sfax,Gabès,Tunisie}	{entrepreneurs,industrie}	PME	Transporteur fictif.	https://sfaxlog.example	partenariats@sfaxlog.example	2026-12-15 07:56:50.813+00	2026-12-15 07:56:50.813484+00	\N	base	{}
8e18ecf7-4ca5-4858-9985-28f145e25d9f	EduSmart Academy	edusmart.example	Éducation privée	Tunis	{Tunis,Ariana}	{étudiants,familles,tech}	PME	École privée fictive de formation au numérique.	https://edusmart.example	partenariats@edusmart.example	2026-12-15 07:56:50.814+00	2026-12-15 07:56:50.814378+00	\N	base	{}
4cc23d0b-9675-44ab-88a6-a6fd7f907db6	Le Petit Café Tunisois	petitcafe.example	Restauration	Tunis	{Tunis}	{étudiants,"jeunes actifs",culture}	TPE	Chaîne fictive de cafés.	https://petitcafe.example	partenariats@petitcafe.example	2026-12-15 07:56:50.815+00	2026-12-15 07:56:50.815576+00	\N	base	{}
502c08b6-3712-40d5-8647-9820affcebdf	Golden Tobacco Co.	goldentobacco.example	Tabac	Tunis	{Tunisie}	{"grand public"}	Grande entreprise	Fabricant de tabac fictif (souvent exclu).	https://goldentobacco.example	partenariats@goldentobacco.example	2026-12-15 07:56:50.816+00	2026-12-15 07:56:50.81634+00	\N	base	{}
c0501e5f-c552-472f-b557-fc348528ccef	Monastir Air Services	monastirair.example	Transport aérien	Monastir	{Monastir,Tunisie,International}	{tourisme,international,professionnels}	ETI	Compagnie aérienne régionale fictive.	https://monastirair.example	partenariats@monastirair.example	2026-12-15 07:56:50.816+00	2026-12-15 07:56:50.817137+00	\N	base	{}
1f63683f-cb71-40fb-8f77-ed137d973dd4	GreenTech Gabès	greentechgabes.example	Environnement	Gabès	{Gabès,Tunisie}	{environnement,tech,étudiants}	Startup	Startup fictive de recyclage.	https://greentechgabes.example	partenariats@greentechgabes.example	2026-12-15 07:56:50.818+00	2026-12-15 07:56:50.818428+00	\N	base	{}
9f23648a-1475-4038-9a0a-35780cce3abd	Byrsa Immobilier	byrsaimmo.example	Immobilier	Tunis	{Tunis,Tunisie}	{familles,"jeunes actifs",entrepreneurs}	PME	Promoteur immobilier fictif.	https://byrsaimmo.example	partenariats@byrsaimmo.example	2026-12-15 07:56:50.819+00	2026-12-15 07:56:50.819639+00	\N	base	{}
\.


--
-- Data for Name: company_facts; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.company_facts (id, company_id, kind, statement, source_url, excerpt, observed_on, year, verification, created_at, organization_id, verified_by, verified_at, dismissed) FROM stdin;
0b0d97f2-3aa5-43f6-8e94-66854df4fd23	9750b867-2022-491e-9a63-c5985add708a	sponsorship	Partenaire principal d'un hackathon étudiant à Tunis en 2025	https://medinatel.example/actualites	Partenaire principal d'un hackathon étudiant à Tunis en 2025	2026-10-15	2025	verified	2026-12-15 07:56:50.788861+00	\N	\N	\N	f
cfa48f3e-a28b-4b6d-8173-ef8b1fdd98ee	9750b867-2022-491e-9a63-c5985add708a	objective	Programme déclaré de soutien aux jeunes talents du numérique	https://medinatel.example/actualites	Programme déclaré de soutien aux jeunes talents du numérique	2026-10-15	\N	verified	2026-12-15 07:56:50.790213+00	\N	\N	\N	f
9feeff76-ac08-4d6f-9e1d-4fadcfea35e6	9750b867-2022-491e-9a63-c5985add708a	marketing	Campagne publicitaire active auprès des 18-30 ans	\N	\N	\N	\N	unverified	2026-12-15 07:56:50.790945+00	\N	\N	\N	f
b54ff574-e230-43a3-acb5-6edd46297b4a	5e006086-40e4-4c0c-ab99-6b24b0fc19c3	sponsorship	Sponsor d'un forum de l'entrepreneuriat à Tunis en 2024	https://carthagebank.example/actualites	Sponsor d'un forum de l'entrepreneuriat à Tunis en 2024	2026-10-15	2024	verified	2026-12-15 07:56:50.79315+00	\N	\N	\N	f
3a711afd-7e6e-4ed7-964a-0e5b740d4ed1	5e006086-40e4-4c0c-ab99-6b24b0fc19c3	csr	Fondation dédiée à l'inclusion financière des jeunes	https://carthagebank.example/actualites	Fondation dédiée à l'inclusion financière des jeunes	2026-10-15	\N	verified	2026-12-15 07:56:50.794005+00	\N	\N	\N	f
dd76f0f3-90a3-43c4-9d32-5187f45a4cc1	4f56a773-21b5-4de7-947a-452dd1e16558	sponsorship	Partenaire d'un semi-marathon à Sousse en 2025	https://sahelassur.example/actualites	Partenaire d'un semi-marathon à Sousse en 2025	2026-10-15	2025	verified	2026-12-15 07:56:50.795801+00	\N	\N	\N	f
683ca0ba-c318-4a67-b9f2-3dd9b5924705	7bf37682-25b5-442f-805a-20f27ce42fdc	sponsorship	Fournisseur officiel de boissons d'un festival de musique à Sfax en 2024	https://jasminfoods.example/actualites	Fournisseur officiel de boissons d'un festival de musique à Sfax en 2024	2026-10-15	2024	verified	2026-12-15 07:56:50.797605+00	\N	\N	\N	f
ef707e43-efd2-4ccc-82c8-4bac37dc8f9c	7bf37682-25b5-442f-805a-20f27ce42fdc	csr	Engagement déclaré pour la réduction du plastique	\N	\N	\N	\N	unverified	2026-12-15 07:56:50.798112+00	\N	\N	\N	f
87187926-1291-4f64-84d2-0f789669ee5e	9754a7de-4970-4653-ada5-37936c7221f9	marketing	Codes promo distribués lors d'événements étudiants	https://atlasmobility.example/actualites	Codes promo distribués lors d'événements étudiants	2026-10-15	\N	verified	2026-12-15 07:56:50.799517+00	\N	\N	\N	f
1a4bf489-f3bc-4a89-afe7-6d0de3a85eb2	b9328f6f-c918-4889-807d-129718f4ca07	sponsorship	Partenaire en nature (tenues) d'un festival culturel en 2023	https://kairouantex.example/actualites	Partenaire en nature (tenues) d'un festival culturel en 2023	2026-10-15	2023	verified	2026-12-15 07:56:50.800771+00	\N	\N	\N	f
d87dc0c9-f927-4ca6-9c6b-def18c002997	6aa257ba-675b-4cb5-a5cc-2a7c410fba9b	sponsorship	Hébergement offert aux artistes d'un festival de musique à Djerba en 2025	https://djerbahg.example/actualites	Hébergement offert aux artistes d'un festival de musique à Djerba en 2025	2026-10-15	2025	verified	2026-12-15 07:56:50.802109+00	\N	\N	\N	f
1142895e-bf3d-491f-90bb-80ffb2b24687	0ce1ff9a-1554-4eb9-8ff3-811c4f083c27	objective	Recrute activement des développeurs juniors	https://numeria.example/actualites	Recrute activement des développeurs juniors	2026-10-15	\N	verified	2026-12-15 07:56:50.803424+00	\N	\N	\N	f
2c65075d-08ff-461b-9f01-bc07e921aaff	0ce1ff9a-1554-4eb9-8ff3-811c4f083c27	sponsorship	Sponsor d'un hackathon universitaire en 2024	https://numeria.example/actualites	Sponsor d'un hackathon universitaire en 2024	2026-10-15	2024	verified	2026-12-15 07:56:50.803885+00	\N	\N	\N	f
2b14e918-11b0-4f7e-9a1d-8c780adb4488	90cf1214-0564-497e-aa2c-c00f12789f95	marketing	Présence régulière sur des salons bien-être	\N	\N	\N	\N	unverified	2026-12-15 07:56:50.805272+00	\N	\N	\N	f
57239481-83e4-40ab-9927-cec46067f33a	c7a00b45-9290-4f69-8afe-2ea6e50b3ab0	csr	Programme déclaré de sensibilisation aux énergies renouvelables	https://bizerteenergie.example/actualites	Programme déclaré de sensibilisation aux énergies renouvelables	2026-10-15	\N	verified	2026-12-15 07:56:50.806531+00	\N	\N	\N	f
1c254663-28a1-4483-bbf9-5d8633e8a63f	9f42f2bf-eb85-4500-9750-7d94afa16ffa	sponsorship	Véhicules mis à disposition d'une course cycliste en 2024	https://capbonmotors.example/actualites	Véhicules mis à disposition d'une course cycliste en 2024	2026-10-15	2024	verified	2026-12-15 07:56:50.807589+00	\N	\N	\N	f
c0b4dc46-1b19-43f6-a369-9b9f31c48db7	b14b9546-c6e7-4b7c-8c48-ab7c5d0b293f	sponsorship	Équipementier d'un tournoi sportif inter-universités en 2025	https://hannibalsport.example/actualites	Équipementier d'un tournoi sportif inter-universités en 2025	2026-10-15	2025	verified	2026-12-15 07:56:50.808684+00	\N	\N	\N	f
5317016f-33b5-4041-9a75-1ae058e7642c	9f487de6-ba6d-4fd0-8d47-5cde0f2ce9a1	sponsorship	Sponsor d'un congrès médical à Sousse en 2024	https://elissapharma.example/actualites	Sponsor d'un congrès médical à Sousse en 2024	2026-10-15	2024	verified	2026-12-15 07:56:50.809856+00	\N	\N	\N	f
75bbdf5d-b24e-4f3c-9f8c-e1280a12cdda	fa3cb464-a40f-436e-8b57-9be0695c32b4	sponsorship	Partenaire média d'un festival de musique en 2025	https://zitounamedia.example/actualites	Partenaire média d'un festival de musique en 2025	2026-10-15	2025	verified	2026-12-15 07:56:50.811202+00	\N	\N	\N	f
85b5cb33-2ba5-4d50-bcf9-ed562e0f74df	e5579894-2fa5-46d7-82f1-447a0b53b8e0	sponsorship	Fourniture d'eau à un marathon en 2025	https://tabarkaeaux.example/actualites	Fourniture d'eau à un marathon en 2025	2026-10-15	2025	verified	2026-12-15 07:56:50.812651+00	\N	\N	\N	f
8b68be71-ffde-47af-a2cb-10127217f195	8e18ecf7-4ca5-4858-9985-28f145e25d9f	objective	Cherche à recruter des étudiants pour ses bootcamps	https://edusmart.example/actualites	Cherche à recruter des étudiants pour ses bootcamps	2026-10-15	\N	verified	2026-12-15 07:56:50.814784+00	\N	\N	\N	f
d11b77f6-d539-4231-ba48-c921260b146f	c0501e5f-c552-472f-b557-fc348528ccef	sponsorship	Billets offerts aux intervenants d'un forum international en 2024	https://monastirair.example/actualites	Billets offerts aux intervenants d'un forum international en 2024	2026-10-15	2024	verified	2026-12-15 07:56:50.81761+00	\N	\N	\N	f
5bb8926f-a3e7-4640-bc57-52208ef5dc04	1f63683f-cb71-40fb-8f77-ed137d973dd4	csr	Ateliers de sensibilisation au recyclage dans les universités	\N	\N	\N	\N	unverified	2026-12-15 07:56:50.818852+00	\N	\N	\N	f
\.


--
-- Data for Name: deals; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.deals (id, organization_id, prospect_id, status, title, proposed_amount, contracted_amount, in_kind_value, in_kind_description, currency, lines, exclusivity, unresolved, due_on, contract_file_name, signed_at, created_at) FROM stdin;
466ea458-c0cb-4d75-a6ad-f21ec5b87132	c8a91749-2677-447c-aa9d-79c45688b3b8	a9863b2d-52a5-428c-a827-074b12e01672	signed	Numeria × Hack4Tunis, Partenaire Argent	12000.000	12000.000	0.000	\N	TND	[{"quantity": 1, "benefitId": "621bba1f-c083-4113-9589-6a9fa3de4e0c"}, {"quantity": 1, "benefitId": "e9052874-848e-47b1-a120-4cc3a7edb372"}]	\N	\N	2027-03-01	contrat-numeria-signe.pdf	2026-12-07 07:56:50.919+00	2026-12-15 07:56:50.920142+00
f30c29a1-b1fa-49d7-a4cf-8be69189bdcc	c8a91749-2677-447c-aa9d-79c45688b3b8	c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	negotiating	Medina Telecom × Hack4Tunis, Partenaire Or	25000.000	0.000	6000.000	Connexion fibre et 400 cartes SIM data	TND	[{"quantity": 1, "benefitId": "055b8b6e-c758-43be-af5d-6e807bb91f5c"}, {"quantity": 1, "benefitId": "621bba1f-c083-4113-9589-6a9fa3de4e0c"}, {"quantity": 1, "benefitId": "be71efd3-d860-4afe-9339-b006abd99ca0"}]	\N	Demande un second stand ; demande d'exclusivité télécom à confirmer	2027-03-15	\N	\N	2026-12-15 07:56:50.920998+00
5f5debc5-bdaf-4ec2-afc9-b749d4e90536	c8a91749-2677-447c-aa9d-79c45688b3b8	29a78cb9-8339-4556-9e07-c35b8050c2a6	signed	Numeria Software × Hack4Tunis 2026	12000.000	10000.000	0.000	\N	TND	[]	\N	\N	2026-02-15	contrat-signe.pdf	2025-12-20 10:00:00+00	2025-12-02 10:00:00+00
9d23c9d4-7bd0-409d-b084-f39010c01a1f	c8a91749-2677-447c-aa9d-79c45688b3b8	6ca753d4-2410-478c-8747-6a0acf8203c6	signed	Medina Telecom × Hack4Tunis 2026	18000.000	15000.000	4000.000	Connexion fibre sur site	TND	[]	\N	\N	2026-03-30	contrat-signe.pdf	2026-01-28 10:00:00+00	2025-12-15 10:00:00+00
2a0d71b9-06c9-409d-b731-870eff27eaa2	c8a91749-2677-447c-aa9d-79c45688b3b8	65f30f95-6188-4a19-a144-53a894e221e8	signed	Le Petit Café Tunisois × Hack4Tunis 2026	2000.000	1500.000	2500.000	Pauses café des deux jours	TND	[]	\N	\N	2026-03-01	contrat-signe.pdf	2026-01-20 10:00:00+00	2026-01-08 10:00:00+00
a8afe9a6-644f-4cfa-8b7e-b8f06659a38f	c8a91749-2677-447c-aa9d-79c45688b3b8	4ffb3617-8eeb-49ef-98b4-4977e4e4ce1d	signed	Hannibal Sport × Hack4Tunis 2026	5000.000	4000.000	0.000	\N	TND	[]	\N	\N	2026-04-01	contrat-signe.pdf	2026-02-18 10:00:00+00	2026-01-25 10:00:00+00
\.


--
-- Data for Name: dossier_versions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dossier_versions (id, organization_id, prospect_id, version, content, status, brief_version, qualification_version, content_hash, needs_review, approved_at, sent_at, created_at) FROM stdin;
094af58f-ce92-4e12-83a6-09ad8f96e169	c8a91749-2677-447c-aa9d-79c45688b3b8	a9863b2d-52a5-428c-a827-074b12e01672	1	{"intro": "Hack4Tunis réunit 400 étudiants et jeunes développeurs pendant 48 heures à la Cité des Sciences. Les partenaires y rencontrent directement les talents numériques de demain.", "title": "Hack4Tunis 2027 : proposition de partenariat", "limits": ["Pas d'exclusivité sur la banque", "Défi principal : un seul partenaire"], "whyYou": "Votre engagement auprès des jeunes talents du numérique rejoint notre mission.", "options": [{"name": "Partenaire Or", "price": 25000, "includes": ["Naming du défi principal", "Stand de recrutement", "Prise de parole"], "rationale": "Visibilité maximale."}, {"name": "Partenaire Argent", "price": 12000, "includes": ["Stand de recrutement", "Accès aux CV consentis"], "rationale": "Orienté recrutement."}], "audience": "Étudiants en dernière année et jeunes diplômés, très recherchés par les entreprises qui recrutent en tech.", "nextSteps": "Échange de 20 minutes pour ajuster l'option.", "questions": [], "activation": ["Annonce conjointe", "Défi sponsorisé"], "mutualBenefits": ["Accès direct à 400 profils tech", "Défis sponsorisés à votre nom", "Visibilité avant, pendant et après"]}	sent	1	1	5ab6435f11017042b8488a46092b1fd88e0e3b0f2e91ddb40f057ecfb131e6a5	f	2026-12-05 07:56:50.915+00	2026-12-05 07:56:50.915+00	2026-12-15 07:56:50.915487+00
9de872de-4ec3-4def-b37a-9d622af1a57e	c8a91749-2677-447c-aa9d-79c45688b3b8	c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	1	{"intro": "Hack4Tunis réunit 400 étudiants et jeunes développeurs pendant 48 heures à la Cité des Sciences. Les partenaires y rencontrent directement les talents numériques de demain.", "title": "Hack4Tunis 2027 : proposition de partenariat", "limits": ["Pas d'exclusivité sur la banque", "Défi principal : un seul partenaire"], "whyYou": "Votre engagement auprès des jeunes talents du numérique rejoint notre mission.", "options": [{"name": "Partenaire Or", "price": 25000, "includes": ["Naming du défi principal", "Stand de recrutement", "Prise de parole"], "rationale": "Visibilité maximale."}, {"name": "Partenaire Argent", "price": 12000, "includes": ["Stand de recrutement", "Accès aux CV consentis"], "rationale": "Orienté recrutement."}], "audience": "Étudiants en dernière année et jeunes diplômés, très recherchés par les entreprises qui recrutent en tech.", "nextSteps": "Échange de 20 minutes pour ajuster l'option.", "questions": [], "activation": ["Annonce conjointe", "Défi sponsorisé"], "mutualBenefits": ["Accès direct à 400 profils tech", "Défis sponsorisés à votre nom", "Visibilité avant, pendant et après"]}	sent	1	1	9f689eb4c48db12b0bf4a36c77d8f7ebc306d4507d7c4b2fc1361e72a4a174b7	f	2026-12-05 07:56:50.917+00	2026-12-05 07:56:50.917+00	2026-12-15 07:56:50.917275+00
f39fb082-6a71-4650-b1fc-88791819e645	c8a91749-2677-447c-aa9d-79c45688b3b8	f56e1026-1489-419f-b65e-3ef5c3f50376	1	{"intro": "Hack4Tunis réunit 400 étudiants et jeunes développeurs pendant 48 heures à la Cité des Sciences. Les partenaires y rencontrent directement les talents numériques de demain.", "title": "Hack4Tunis 2027 : proposition de partenariat", "limits": ["Pas d'exclusivité sur la banque", "Défi principal : un seul partenaire"], "whyYou": "Votre engagement auprès des jeunes talents du numérique rejoint notre mission.", "options": [{"name": "Partenaire Or", "price": 25000, "includes": ["Naming du défi principal", "Stand de recrutement", "Prise de parole"], "rationale": "Visibilité maximale."}, {"name": "Partenaire Argent", "price": 12000, "includes": ["Stand de recrutement", "Accès aux CV consentis"], "rationale": "Orienté recrutement."}], "audience": "Étudiants en dernière année et jeunes diplômés, très recherchés par les entreprises qui recrutent en tech.", "nextSteps": "Échange de 20 minutes pour ajuster l'option.", "questions": [], "activation": ["Annonce conjointe", "Défi sponsorisé"], "mutualBenefits": ["Accès direct à 400 profils tech", "Défis sponsorisés à votre nom", "Visibilité avant, pendant et après"]}	sent	1	1	0a73cc1d2476d760f2e0b51f727adc04a580e2d97d0f3fae12bc4151c89a80d7	f	2026-12-05 07:56:50.918+00	2026-12-05 07:56:50.918+00	2026-12-15 07:56:50.918866+00
\.


--
-- Data for Name: event_needs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.event_needs (id, organization_id, event_id, kind, label, quantity, amount, priority, created_at) FROM stdin;
ff36dbed-6f04-4179-afa0-a42161e7a822	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	cash	Prix des équipes gagnantes	\N	15000.000	1	2026-12-15 07:56:50.896971+00
f2c5a5ae-4462-4a3d-8383-c3b2d5765ecf	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	cash	Logistique et restauration	\N	30000.000	1	2026-12-15 07:56:50.896971+00
3cdb6796-aa24-4445-9eb8-0ce7ac1516eb	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	in_kind	Connexion internet très haut débit	1	\N	1	2026-12-15 07:56:50.896971+00
48fbde71-56b8-4945-9db8-701584e9f7ca	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	service	Mentors techniques	20	\N	2	2026-12-15 07:56:50.896971+00
\.


--
-- Data for Name: events; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.events (id, organization_id, name, type, description, starts_on, ends_on, city, venue, format, website, audience_size, audience_description, audience_tags, budget, target_amount, currency, excluded_sectors, constraints, status, brief, brief_version, brief_confirmed_at, created_at, past_sponsors, negotiation_mode) FROM stdin;
4bd19e67-e1cd-406d-9a53-20a8f9400214	c8a91749-2677-447c-aa9d-79c45688b3b8	Hack4Tunis 2027	hackathon	48 heures pour prototyper des solutions numériques à impact local.	2027-04-17	2027-04-18	Tunis	Cité des Sciences	in_person	\N	400	étudiants en informatique, jeunes développeurs et designers	{étudiants,tech,développeurs,numérique,"jeunes actifs"}	85000.000	60000.000	TND	{Tabac}	Pas d'exclusivité sectorielle sur la banque	negotiation	{"pitch": "Hack4Tunis réunit 400 étudiants et jeunes développeurs pendant 48 heures à la Cité des Sciences. Les partenaires y rencontrent directement les talents numériques de demain.", "openPoints": [], "valueProps": ["Accès direct à 400 profils tech", "Défis sponsorisés à votre nom", "Visibilité avant, pendant et après"], "audienceValue": "Étudiants en dernière année et jeunes diplômés, très recherchés par les entreprises qui recrutent en tech.", "idealPartners": ["Télécoms", "Éditeurs de logiciels", "Banques"], "negotiationLimits": ["Pas d'exclusivité sur la banque", "Défi principal : un seul partenaire"]}	1	2026-12-15 07:56:50.894+00	2026-12-15 07:56:50.895042+00	[]	hybrid
1cb6de02-7103-4cc5-bf4b-c215487651dc	c8a91749-2677-447c-aa9d-79c45688b3b8	Sfax Rythmes	festival	Festival de musiques actuelles en plein air.	2027-07-10	2027-07-12	Sfax	\N	in_person	\N	3000	grand public, jeunes, familles	{musique,culture,"grand public",familles}	\N	120000.000	TND	{}	\N	draft	\N	0	\N	2026-12-15 07:56:50.896356+00	[]	hybrid
097a48a3-f203-4767-a6bf-77c74d6566cf	c8a91749-2677-447c-aa9d-79c45688b3b8	Hack4Tunis 2026	hackathon	Édition 2026 du hackathon étudiant.	2026-04-18	2026-04-19	Tunis	Cité des Sciences	in_person	\N	320	\N	{étudiants,tech,développeurs}	\N	35000.000	TND	{}	\N	closed	\N	1	2025-11-01 10:00:00+00	2025-10-20 10:00:00+00	[]	hybrid
\.


--
-- Data for Name: integrations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.integrations (id, organization_id, provider, account, secret_enc, status, meta, last_sync_at, created_at) FROM stdin;
\.


--
-- Data for Name: invitations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.invitations (id, organization_id, email, token, role, invited_by, expires_at, accepted_at, created_at) FROM stdin;
\.


--
-- Data for Name: memberships; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.memberships (id, organization_id, user_id, role, created_at) FROM stdin;
bdb3ddb3-6cdb-4b9a-b86a-34eebcc4cc53	c8a91749-2677-447c-aa9d-79c45688b3b8	658cbb22-f38f-4cb5-a6a3-67899d3a14ce	owner	2026-12-15 07:56:50.89395+00
\.


--
-- Data for Name: messages; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.messages (id, organization_id, prospect_id, direction, kind, to_email, subject, body, revision, content_hash, status, approved_hash, approved_at, sent_at, provider_message_id, idempotency_key, classification, classification_confidence, classification_confirmed, created_at, thread_key, from_email, sent_by_ai, escalation_reason, created_by) FROM stdin;
30fa9660-73e4-474f-9fec-8b96aaf9633e	c8a91749-2677-447c-aa9d-79c45688b3b8	a9863b2d-52a5-428c-a827-074b12e01672	outbound	handshake	partenariats@numeria.example	Hack4Tunis 2027 : un partenariat à explorer ?	Bonjour,\n\nNous organisons Hack4Tunis 2027, qui réunira 400 étudiants et jeunes développeurs à Tunis. Seriez-vous ouvert(e) à un court échange ?\n\nBien cordialement,\nAmina\nJeunes Innovateurs de Tunis via SponsAi	1	c9bb603e4ac9a6c10bbbadc8ba66dda9934749f5a4609e16910f7aa3cf6236cc	sent	c9bb603e4ac9a6c10bbbadc8ba66dda9934749f5a4609e16910f7aa3cf6236cc	2026-11-05 07:56:50.909+00	2026-11-05 07:56:50.909+00	\N	\N	\N	\N	f	2026-12-15 07:56:50.90944+00	\N	\N	f	\N	\N
11e5fec5-cac1-43e2-a39e-c14e965cf919	c8a91749-2677-447c-aa9d-79c45688b3b8	c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	outbound	handshake	partenariats@medinatel.example	Hack4Tunis 2027 : un partenariat à explorer ?	Bonjour,\n\nNous organisons Hack4Tunis 2027, qui réunira 400 étudiants et jeunes développeurs à Tunis. Seriez-vous ouvert(e) à un court échange ?\n\nBien cordialement,\nAmina\nJeunes Innovateurs de Tunis via SponsAi	1	b5c5c54226f08c687a372d9378e1db660a4b1e13826a63e147a699097c76eb46	sent	b5c5c54226f08c687a372d9378e1db660a4b1e13826a63e147a699097c76eb46	2026-11-15 07:56:50.91+00	2026-11-15 07:56:50.91+00	\N	\N	\N	\N	f	2026-12-15 07:56:50.910388+00	\N	\N	f	\N	\N
70992bf5-cb95-4fd8-b60b-c0929555d8da	c8a91749-2677-447c-aa9d-79c45688b3b8	f56e1026-1489-419f-b65e-3ef5c3f50376	outbound	handshake	partenariats@carthagebank.example	Hack4Tunis 2027 : un partenariat à explorer ?	Bonjour,\n\nNous organisons Hack4Tunis 2027, qui réunira 400 étudiants et jeunes développeurs à Tunis. Seriez-vous ouvert(e) à un court échange ?\n\nBien cordialement,\nAmina\nJeunes Innovateurs de Tunis via SponsAi	1	d1e1fba70343270680d0c9af13975c9c453ea8ad9bbdd94f933c2f80b1114d17	sent	d1e1fba70343270680d0c9af13975c9c453ea8ad9bbdd94f933c2f80b1114d17	2026-11-25 07:56:50.91+00	2026-11-25 07:56:50.91+00	\N	\N	\N	\N	f	2026-12-15 07:56:50.910907+00	\N	\N	f	\N	\N
77371fe4-37b6-4aa0-b3ea-7a55ea80b96f	c8a91749-2677-447c-aa9d-79c45688b3b8	efed39c8-ef15-4ae6-9442-9fffe6f52764	outbound	handshake	partenariats@atlasmobility.example	Hack4Tunis 2027 : un partenariat à explorer ?	Bonjour,\n\nNous organisons Hack4Tunis 2027, qui réunira 400 étudiants et jeunes développeurs à Tunis. Seriez-vous ouvert(e) à un court échange ?\n\nBien cordialement,\nAmina\nJeunes Innovateurs de Tunis via SponsAi	1	901dca0dc74d1cead25384bb76555321103fea02984cc2ff6aadbd5f0a0c2b07	sent	901dca0dc74d1cead25384bb76555321103fea02984cc2ff6aadbd5f0a0c2b07	2026-12-09 07:56:50.911+00	2026-12-09 07:56:50.911+00	\N	\N	\N	\N	f	2026-12-15 07:56:50.911496+00	\N	\N	f	\N	\N
ecd6bcdf-af83-4967-8775-eb740b07cca9	c8a91749-2677-447c-aa9d-79c45688b3b8	1c144dca-6c47-45c0-9488-1ed8832169c2	outbound	handshake	partenariats@edusmart.example	Hack4Tunis 2027 : un partenariat à explorer ?	Bonjour,\n\nNous organisons Hack4Tunis 2027, qui réunira 400 étudiants et jeunes développeurs à Tunis. Seriez-vous ouvert(e) à un court échange ?\n\nBien cordialement,\nAmina\nJeunes Innovateurs de Tunis via SponsAi	1	df17dc1a79bebbfe33cc7062df54a0f547774227315c8fdde0e6b7145529664b	sent	df17dc1a79bebbfe33cc7062df54a0f547774227315c8fdde0e6b7145529664b	2026-12-12 07:56:50.911+00	2026-12-12 07:56:50.911+00	\N	\N	\N	\N	f	2026-12-15 07:56:50.912004+00	\N	\N	f	\N	\N
1a699e0a-436b-495c-885d-6f698f2e5d80	c8a91749-2677-447c-aa9d-79c45688b3b8	3e23655a-7048-46ad-9811-f22701b7f335	outbound	handshake	partenariats@zitounamedia.example	Hack4Tunis 2027 : un partenariat à explorer ?	Bonjour,\n\nNous organisons Hack4Tunis 2027, qui réunira 400 étudiants et jeunes développeurs à Tunis. Seriez-vous ouvert(e) à un court échange ?\n\nBien cordialement,\nAmina\nJeunes Innovateurs de Tunis via SponsAi	1	5711f3d0406036147629de03ee19ba1ba68aa4f7fac4d115e83674792f2e2c36	sent	5711f3d0406036147629de03ee19ba1ba68aa4f7fac4d115e83674792f2e2c36	2026-11-20 07:56:50.912+00	2026-11-20 07:56:50.912+00	\N	\N	\N	\N	f	2026-12-15 07:56:50.912667+00	\N	\N	f	\N	\N
cdfd946b-d52c-456f-9e53-06d5a6ef79d6	c8a91749-2677-447c-aa9d-79c45688b3b8	efed39c8-ef15-4ae6-9442-9fffe6f52764	inbound	reply	\N	\N	Bonjour, merci pour votre message. Le concept nous intéresse, pouvez-vous nous en dire plus sur le public et les formats possibles ?	1	541be0725c97b7b77349beeb2df0f8c838814ad2f01fd207b185253fcee4f9d0	received	\N	\N	\N	\N	\N	\N	\N	f	2026-12-14 07:56:50.912+00	\N	\N	f	\N	\N
dbc44741-9700-4c28-a6f8-94dc957539c8	c8a91749-2677-447c-aa9d-79c45688b3b8	3e23655a-7048-46ad-9811-f22701b7f335	inbound	reply	\N	\N	Bonjour, malheureusement notre budget partenariats 2027 est déjà engagé. Bonne continuation.	1	75ae133630dca5ecf9369da92f4ad1068fd222ffe6808c86ea62470e3cce0e4e	received	\N	\N	\N	\N	\N	refusal	\N	t	2026-11-23 07:56:50.913+00	\N	\N	f	\N	\N
59f0cddc-d1c2-4fe2-b3ea-94970a602143	c8a91749-2677-447c-aa9d-79c45688b3b8	a9863b2d-52a5-428c-a827-074b12e01672	inbound	reply	\N	\N	Bonjour, oui cela nous intéresse. Pouvez-vous nous envoyer votre dossier ?	1	5e9ae9f20bb1e6e84aaebadf3f9382609020683a5d2694207088029c7ab19158	received	\N	\N	\N	\N	\N	dossier_request	\N	t	2026-12-15 07:56:50.914275+00	\N	\N	f	\N	\N
39562008-3def-4833-a1af-c83630524fd9	c8a91749-2677-447c-aa9d-79c45688b3b8	c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	inbound	reply	\N	\N	Bonjour, oui cela nous intéresse. Pouvez-vous nous envoyer votre dossier ?	1	5e9ae9f20bb1e6e84aaebadf3f9382609020683a5d2694207088029c7ab19158	received	\N	\N	\N	\N	\N	dossier_request	\N	t	2026-12-15 07:56:50.916379+00	\N	\N	f	\N	\N
5664ca74-c69b-40bf-b68a-374aa1a0ec8d	c8a91749-2677-447c-aa9d-79c45688b3b8	f56e1026-1489-419f-b65e-3ef5c3f50376	inbound	reply	\N	\N	Bonjour, oui cela nous intéresse. Pouvez-vous nous envoyer votre dossier ?	1	5e9ae9f20bb1e6e84aaebadf3f9382609020683a5d2694207088029c7ab19158	received	\N	\N	\N	\N	\N	dossier_request	\N	t	2026-12-15 07:56:50.917995+00	\N	\N	f	\N	\N
65995a86-ae30-4013-9f7c-438e1205fb57	c8a91749-2677-447c-aa9d-79c45688b3b8	c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	inbound	reply	\N	\N	Merci pour le dossier. L'option Or nous intéresse, mais nous souhaiterions deux stands et l'exclusivité télécom. Le budget de 25 000 TND est possible si l'apport fibre est valorisé.	1	f4eafd3e720052492a7bd2f51eb3229d07559fa55e965bc4f783600d781b5c4a	received	\N	\N	\N	\N	\N	interest	\N	t	2026-12-13 07:56:50.923+00	\N	\N	f	\N	\N
f8067a20-d4b0-49b2-b7cf-8b4cf1fdc209	c8a91749-2677-447c-aa9d-79c45688b3b8	29a78cb9-8339-4556-9e07-c35b8050c2a6	outbound	handshake	\N	Hack4Tunis 2026	Bonjour, nous organisons Hack4Tunis 2026. Seriez-vous ouvert(e) à un échange ?	1	4809d4516c052b35f7006ae1ea53490c8210f450099b9cba8d59b92e5109f110	sent	\N	\N	2025-11-05 10:00:00+00	\N	\N	\N	\N	f	2025-11-05 10:00:00+00	\N	\N	f	\N	\N
ad1335ea-0a2e-4414-a8a2-ad86872f24d7	c8a91749-2677-447c-aa9d-79c45688b3b8	29a78cb9-8339-4556-9e07-c35b8050c2a6	inbound	reply	\N	\N	Avec plaisir, envoyez-nous votre dossier.	1	8acc715e7eba5b5b42b0a592db14c6a209896e2301c3dec3eb0a0d6dc2729224	received	\N	\N	\N	\N	\N	dossier_request	\N	t	2025-11-05 10:00:00+00	\N	\N	f	\N	\N
f02d0c53-424e-4e9a-8fef-c279dde268b7	c8a91749-2677-447c-aa9d-79c45688b3b8	6ca753d4-2410-478c-8747-6a0acf8203c6	outbound	handshake	\N	Hack4Tunis 2026	Bonjour, nous organisons Hack4Tunis 2026. Seriez-vous ouvert(e) à un échange ?	1	b28f911e9b1f21d549809d8de8102f95c9667bca1a62bf056c7e5a9bbd1a6505	sent	\N	\N	2025-11-12 10:00:00+00	\N	\N	\N	\N	f	2025-11-12 10:00:00+00	\N	\N	f	\N	\N
accb909c-d197-4237-a62c-4e95dae7217f	c8a91749-2677-447c-aa9d-79c45688b3b8	6ca753d4-2410-478c-8747-6a0acf8203c6	inbound	reply	\N	\N	Avec plaisir, envoyez-nous votre dossier.	1	eeac1285f4c3594f41ea0f5349a8af1a7ba5098feae7c5cf3b275271f409d737	received	\N	\N	\N	\N	\N	dossier_request	\N	t	2025-11-12 10:00:00+00	\N	\N	f	\N	\N
7ce1ba53-b5a5-4f1d-8598-fc11feda9e16	c8a91749-2677-447c-aa9d-79c45688b3b8	65f30f95-6188-4a19-a144-53a894e221e8	outbound	handshake	\N	Hack4Tunis 2026	Bonjour, nous organisons Hack4Tunis 2026. Seriez-vous ouvert(e) à un échange ?	1	ee9427ef538077ed06d04f85a70996ac5b32f30339a3135c6d61d4a446dff82c	sent	\N	\N	2025-12-01 10:00:00+00	\N	\N	\N	\N	f	2025-12-01 10:00:00+00	\N	\N	f	\N	\N
569e6d7a-3e64-472f-b2ca-c9d331b24b90	c8a91749-2677-447c-aa9d-79c45688b3b8	65f30f95-6188-4a19-a144-53a894e221e8	inbound	reply	\N	\N	Avec plaisir, envoyez-nous votre dossier.	1	fa8434706291633b5bd16e1b24d7863205290468a82a1cced7ab3474b2728125	received	\N	\N	\N	\N	\N	dossier_request	\N	t	2025-12-01 10:00:00+00	\N	\N	f	\N	\N
7b5e34e9-7a6c-43a0-80e5-03f8b732187e	c8a91749-2677-447c-aa9d-79c45688b3b8	4ffb3617-8eeb-49ef-98b4-4977e4e4ce1d	outbound	handshake	\N	Hack4Tunis 2026	Bonjour, nous organisons Hack4Tunis 2026. Seriez-vous ouvert(e) à un échange ?	1	50ef3956bd235f2a1d45e964d5f1738080ae73e2e1f07984261d5d2eefd4e8b8	sent	\N	\N	2025-12-10 10:00:00+00	\N	\N	\N	\N	f	2025-12-10 10:00:00+00	\N	\N	f	\N	\N
809103f9-9f6d-4f15-b42c-b103f52f45e8	c8a91749-2677-447c-aa9d-79c45688b3b8	4ffb3617-8eeb-49ef-98b4-4977e4e4ce1d	inbound	reply	\N	\N	Avec plaisir, envoyez-nous votre dossier.	1	ec6ba26239a85859ef4c41c17dc01a257b5197a746fb43af5dd9d45e61e0c113	received	\N	\N	\N	\N	\N	dossier_request	\N	t	2025-12-10 10:00:00+00	\N	\N	f	\N	\N
b349a64b-9125-4809-ab2d-dca3724c307f	c8a91749-2677-447c-aa9d-79c45688b3b8	f181e3e0-9879-4828-b559-77b585e4bf53	outbound	handshake	\N	Hack4Tunis 2026	Bonjour, nous organisons Hack4Tunis 2026. Seriez-vous ouvert(e) à un échange ?	1	4773a79f3d27c8946c6d6641a1d16d9feb37e92e83fe6039ea6bd2a7acf2c579	sent	\N	\N	2025-11-20 10:00:00+00	\N	\N	\N	\N	f	2025-11-20 10:00:00+00	\N	\N	f	\N	\N
dc1c1ecc-bb3d-4a6a-aa9b-bf3f9e195ec3	c8a91749-2677-447c-aa9d-79c45688b3b8	f181e3e0-9879-4828-b559-77b585e4bf53	inbound	reply	\N	\N	Merci, pas cette année.	1	91e3a984dd3cec88b23cca7289fe87470ee37a98e971e6d769a827fa2c0eec62	received	\N	\N	\N	\N	\N	refusal	\N	t	2025-11-20 10:00:00+00	\N	\N	f	\N	\N
5c8d2a20-1ca6-4342-9620-f5798b81bf02	c8a91749-2677-447c-aa9d-79c45688b3b8	2b1d6365-0da4-4f78-83fb-689883822d71	outbound	handshake	\N	Hack4Tunis 2026	Bonjour, nous organisons Hack4Tunis 2026. Seriez-vous ouvert(e) à un échange ?	1	946e4d1554edfb63fa8002c9d04bb724a20ee65d0b26a5801bdd523ba0c00993	sent	\N	\N	2025-11-25 10:00:00+00	\N	\N	\N	\N	f	2025-11-25 10:00:00+00	\N	\N	f	\N	\N
fc545174-d659-41ab-a14a-f09e3d0b918e	c8a91749-2677-447c-aa9d-79c45688b3b8	2b1d6365-0da4-4f78-83fb-689883822d71	inbound	reply	\N	\N	Merci, pas cette année.	1	eb38e843f0d579460bebf91afc022a6e9dd7f415f9c5f2881bdb3b7a8ee8a46c	received	\N	\N	\N	\N	\N	refusal	\N	t	2025-11-25 10:00:00+00	\N	\N	f	\N	\N
\.


--
-- Data for Name: organizations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.organizations (id, name, dna, dna_summary, dna_status, dna_confirmed_at, currency, timezone, plan, created_at, autopilot_digest) FROM stdin;
c8a91749-2677-447c-aa9d-79c45688b3b8	Jeunes Innovateurs de Tunis	{"city": "Tunis", "sector": "Innovation et numérique", "values": "Inclusion, ouverture, impact local", "mission": "Accompagner les étudiants et jeunes diplômés vers les métiers du numérique par des événements pratiques.", "orgType": "Association", "audience": "étudiants, développeurs, jeunes actifs, tech", "resources": "15 bénévoles, partenariat avec 3 universités, communauté de 8 000 abonnés", "territory": "Grand Tunis", "experience": "4 éditions de hackathon depuis 2022", "objectives": "Financer la logistique et les prix, créer des passerelles emploi avec les entreprises", "audienceSize": "300 à 500 participants par événement", "pastSponsors": "Deux startups locales en 2025 (apports en nature)", "excludedSectors": ["Tabac", "Paris sportifs"]}	{"tags": ["étudiants", "tech", "développeurs", "numérique", "tunis"], "summary": "Jeunes Innovateurs de Tunis est une association qui accompagne étudiants et jeunes diplômés vers les métiers du numérique. Elle réunit 300 à 500 participants par événement et s'appuie sur trois universités partenaires.", "strengths": ["4 éditions de hackathon depuis 2022", "Communauté de 8 000 abonnés", "Partenariats universitaires"], "openQuestions": []}	confirmed	2026-12-15 07:56:50.892+00	TND	Africa/Tunis	trial	2026-12-15 07:56:50.89293+00	t
\.


--
-- Data for Name: packages; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.packages (id, organization_id, event_id, name, price, description, lines, created_at) FROM stdin;
ae04aeb5-1474-4b2c-a866-653e4cccf7bc	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Partenaire Or	25000.000	Naming du défi principal et présence maximale.	[{"quantity": 1, "benefitId": "055b8b6e-c758-43be-af5d-6e807bb91f5c"}, {"quantity": 1, "benefitId": "621bba1f-c083-4113-9589-6a9fa3de4e0c"}, {"quantity": 1, "benefitId": "be71efd3-d860-4afe-9339-b006abd99ca0"}, {"quantity": 1, "benefitId": "4225d0e0-a564-4a39-b9c6-f4845b87cf96"}]	2026-12-15 07:56:50.899107+00
1ece28e3-8fc4-434b-a85f-32bb327224de	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Partenaire Argent	12000.000	Recrutement et visibilité.	[{"quantity": 1, "benefitId": "621bba1f-c083-4113-9589-6a9fa3de4e0c"}, {"quantity": 1, "benefitId": "e9052874-848e-47b1-a120-4cc3a7edb372"}, {"quantity": 1, "benefitId": "4225d0e0-a564-4a39-b9c6-f4845b87cf96"}]	2026-12-15 07:56:50.899107+00
9f92d370-7021-49f1-bcf7-c95209b5370a	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	Partenaire Bronze	5000.000	Visibilité essentielle.	[{"quantity": 1, "benefitId": "4225d0e0-a564-4a39-b9c6-f4845b87cf96"}]	2026-12-15 07:56:50.899107+00
\.


--
-- Data for Name: payments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.payments (id, organization_id, deal_id, amount, currency, kind, received_on, reference, created_at) FROM stdin;
626458dc-dde6-4c97-ac3c-ea2edb93614e	c8a91749-2677-447c-aa9d-79c45688b3b8	466ea458-c0cb-4d75-a6ad-f21ec5b87132	6000.000	TND	cash	2026-12-05	VIR-2026-1205	2026-12-15 07:56:50.922661+00
49de608f-302f-4ba3-b5a5-60920d5f5c7f	c8a91749-2677-447c-aa9d-79c45688b3b8	5f5debc5-bdaf-4ec2-afc9-b749d4e90536	5000.000	TND	cash	2026-01-10	VIR-2026-01-10	2026-12-15 07:56:50.92817+00
fc3958e2-7448-427b-9772-3cd0d6a12dee	c8a91749-2677-447c-aa9d-79c45688b3b8	5f5debc5-bdaf-4ec2-afc9-b749d4e90536	5000.000	TND	cash	2026-03-02	VIR-2026-03-02	2026-12-15 07:56:50.928595+00
afa5685c-7460-4661-9412-bc88f0f49d6b	c8a91749-2677-447c-aa9d-79c45688b3b8	9d23c9d4-7bd0-409d-b084-f39010c01a1f	7500.000	TND	cash	2026-02-12	VIR-2026-02-12	2026-12-15 07:56:50.93116+00
185f155f-dabe-43cd-89b5-51e345d94de1	c8a91749-2677-447c-aa9d-79c45688b3b8	9d23c9d4-7bd0-409d-b084-f39010c01a1f	7500.000	TND	cash	2026-04-02	VIR-2026-04-02	2026-12-15 07:56:50.931623+00
c34d02fc-21b8-426a-a7d4-62deaa9b682f	c8a91749-2677-447c-aa9d-79c45688b3b8	2a0d71b9-06c9-409d-b731-870eff27eaa2	1500.000	TND	cash	2026-02-20	VIR-2026-02-20	2026-12-15 07:56:50.935319+00
3372fea6-f86d-43ff-b4e7-23a2dfa02ede	c8a91749-2677-447c-aa9d-79c45688b3b8	a8afe9a6-644f-4cfa-8b7e-b8f06659a38f	4000.000	TND	cash	2026-03-25	VIR-2026-03-25	2026-12-15 07:56:50.938215+00
\.


--
-- Data for Name: prospects; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.prospects (id, organization_id, event_id, company_id, stage, match, score, contact_name, contact_email, contact_role, notes, lost_reason, first_contact_at, stage_changed_at, created_at, source, mode_override, mandate, insight, insight_at) FROM stdin;
a9863b2d-52a5-428c-a827-074b12e01672	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	0ce1ff9a-1554-4eb9-8ff3-811c4f083c27	signed	{"fit": {"score": 2, "reason": "Partenariat comparable documenté", "evidence": ["Sponsor d'un hackathon universitaire en 2024"]}, "total": 6, "blocked": null, "version": "v1-3x2", "audience": {"score": 2, "reason": "Correspondance directe : tech, étudiants, développeurs, numérique", "evidence": ["tech", "étudiants", "développeurs", "numérique"]}, "territory": {"score": 2, "reason": "Présence à Tunis", "evidence": ["Tunis"]}}	6	Sami (RH)	partenariats@numeria.example	\N	\N	\N	2026-11-05 07:56:50.9+00	2026-12-15 07:56:50.901866+00	2026-12-15 07:56:50.901866+00	base	\N	\N	\N	\N
c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	9750b867-2022-491e-9a63-c5985add708a	negotiation	{"fit": {"score": 2, "reason": "Partenariat comparable documenté", "evidence": ["Partenaire principal d'un hackathon étudiant à Tunis en 2025"]}, "total": 6, "blocked": null, "version": "v1-3x2", "audience": {"score": 2, "reason": "Correspondance directe : étudiants, jeunes actifs, tech, numérique", "evidence": ["étudiants", "jeunes actifs", "tech", "numérique"]}, "territory": {"score": 2, "reason": "Présence à Tunis", "evidence": ["Tunis"]}}	6	Leïla (Marketing)	partenariats@medinatel.example	\N	\N	\N	2026-11-15 07:56:50.902+00	2026-12-15 07:56:50.903177+00	2026-12-15 07:56:50.903177+00	base	\N	\N	\N	\N
f56e1026-1489-419f-b65e-3ef5c3f50376	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	5e006086-40e4-4c0c-ab99-6b24b0fc19c3	dossier_sent	{"fit": {"score": 1, "reason": "Apport plausible au vu de l'activité vérifiée", "evidence": ["Sponsor d'un forum de l'entrepreneuriat à Tunis en 2024", "Fondation dédiée à l'inclusion financière des jeunes"]}, "total": 5, "blocked": null, "version": "v1-3x2", "audience": {"score": 2, "reason": "Correspondance directe : jeunes actifs, étudiants", "evidence": ["jeunes actifs", "étudiants"]}, "territory": {"score": 2, "reason": "Présence à Tunis", "evidence": ["Tunis"]}}	5	\N	partenariats@carthagebank.example	\N	\N	\N	2026-11-25 07:56:50.903+00	2026-12-15 07:56:50.904034+00	2026-12-15 07:56:50.904034+00	base	\N	\N	\N	\N
efed39c8-ef15-4ae6-9442-9fffe6f52764	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	9754a7de-4970-4653-ada5-37936c7221f9	reply_to_qualify	{"fit": {"score": 1, "reason": "Apport plausible au vu de l'activité vérifiée", "evidence": ["Codes promo distribués lors d'événements étudiants"]}, "total": 5, "blocked": null, "version": "v1-3x2", "audience": {"score": 2, "reason": "Correspondance directe : étudiants, jeunes actifs, tech", "evidence": ["étudiants", "jeunes actifs", "tech"]}, "territory": {"score": 2, "reason": "Présence à Tunis", "evidence": ["Tunis"]}}	5	\N	partenariats@atlasmobility.example	\N	\N	\N	2026-12-09 07:56:50.904+00	2026-12-15 07:56:50.904807+00	2026-12-15 07:56:50.904807+00	base	\N	\N	\N	\N
1c144dca-6c47-45c0-9488-1ed8832169c2	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	8e18ecf7-4ca5-4858-9985-28f145e25d9f	handshake_sent	{"fit": {"score": 1, "reason": "Apport plausible au vu de l'activité vérifiée", "evidence": ["Cherche à recruter des étudiants pour ses bootcamps"]}, "total": 5, "blocked": null, "version": "v1-3x2", "audience": {"score": 2, "reason": "Correspondance directe : étudiants, tech", "evidence": ["étudiants", "tech"]}, "territory": {"score": 2, "reason": "Présence à Tunis", "evidence": ["Tunis"]}}	5	\N	partenariats@edusmart.example	\N	\N	\N	2026-12-12 07:56:50.905+00	2026-12-15 07:56:50.905657+00	2026-12-15 07:56:50.905657+00	base	\N	\N	\N	\N
d4801aa9-69b3-4027-8f5f-c3249055dc07	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	b14b9546-c6e7-4b7c-8c48-ab7c5d0b293f	selected	{"fit": {"score": 1, "reason": "Apport plausible au vu de l'activité vérifiée", "evidence": ["Équipementier d'un tournoi sportif inter-universités en 2025"]}, "total": 5, "blocked": null, "version": "v1-3x2", "audience": {"score": 2, "reason": "Correspondance directe : étudiants, jeunes actifs", "evidence": ["étudiants", "jeunes actifs"]}, "territory": {"score": 2, "reason": "Présence à Tunis", "evidence": ["Tunis"]}}	5	\N	partenariats@hannibalsport.example	\N	\N	\N	\N	2026-12-15 07:56:50.906446+00	2026-12-15 07:56:50.906446+00	base	\N	\N	\N	\N
202543c4-8012-447e-9639-14cd1d4306da	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	7bf37682-25b5-442f-805a-20f27ce42fdc	identified	{"fit": {"score": 1, "reason": "Apport plausible au vu de l'activité vérifiée", "evidence": ["Fournisseur officiel de boissons d'un festival de musique à Sfax en 2024"]}, "total": 2, "blocked": null, "version": "v1-3x2", "audience": {"score": 0, "reason": "Aucun recoupement d'audience documenté", "evidence": []}, "territory": {"score": 1, "reason": "Présence nationale", "evidence": ["Tunisie"]}}	2	\N	partenariats@jasminfoods.example	\N	\N	\N	\N	2026-12-15 07:56:50.907178+00	2026-12-15 07:56:50.907178+00	base	\N	\N	\N	\N
eef51cd5-b9e0-4794-8286-b59c21d3adbf	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	9f487de6-ba6d-4fd0-8d47-5cde0f2ce9a1	identified	{"fit": {"score": 1, "reason": "Apport plausible au vu de l'activité vérifiée", "evidence": ["Sponsor d'un congrès médical à Sousse en 2024"]}, "total": 2, "blocked": null, "version": "v1-3x2", "audience": {"score": 0, "reason": "Aucun recoupement d'audience documenté", "evidence": []}, "territory": {"score": 1, "reason": "Présence nationale", "evidence": ["Tunisie"]}}	2	\N	partenariats@elissapharma.example	\N	\N	\N	\N	2026-12-15 07:56:50.907967+00	2026-12-15 07:56:50.907967+00	base	\N	\N	\N	\N
3e23655a-7048-46ad-9811-f22701b7f335	c8a91749-2677-447c-aa9d-79c45688b3b8	4bd19e67-e1cd-406d-9a53-20a8f9400214	fa3cb464-a40f-436e-8b57-9be0695c32b4	lost	{"fit": {"score": 1, "reason": "Apport plausible au vu de l'activité vérifiée", "evidence": ["Partenaire média d'un festival de musique en 2025"]}, "total": 3, "blocked": null, "version": "v1-3x2", "audience": {"score": 0, "reason": "Aucun recoupement d'audience documenté", "evidence": []}, "territory": {"score": 2, "reason": "Présence à Tunis", "evidence": ["Tunis"]}}	3	\N	partenariats@zitounamedia.example	\N	\N	Refus : budget 2027 déjà engagé	2026-11-20 07:56:50.908+00	2026-12-15 07:56:50.90865+00	2026-12-15 07:56:50.90865+00	base	\N	\N	\N	\N
29a78cb9-8339-4556-9e07-c35b8050c2a6	c8a91749-2677-447c-aa9d-79c45688b3b8	097a48a3-f203-4767-a6bf-77c74d6566cf	0ce1ff9a-1554-4eb9-8ff3-811c4f083c27	signed	{"fit": {"score": null, "reason": "", "evidence": []}, "total": null, "blocked": null, "version": "seed", "audience": {"score": null, "reason": "", "evidence": []}, "territory": {"score": null, "reason": "", "evidence": []}}	\N	\N	\N	\N	\N	\N	2025-11-05 10:00:00+00	2025-12-20 10:00:00+00	2026-12-15 07:56:50.925783+00	past_event	\N	\N	\N	\N
6ca753d4-2410-478c-8747-6a0acf8203c6	c8a91749-2677-447c-aa9d-79c45688b3b8	097a48a3-f203-4767-a6bf-77c74d6566cf	9750b867-2022-491e-9a63-c5985add708a	signed	{"fit": {"score": null, "reason": "", "evidence": []}, "total": null, "blocked": null, "version": "seed", "audience": {"score": null, "reason": "", "evidence": []}, "territory": {"score": null, "reason": "", "evidence": []}}	\N	\N	\N	\N	\N	\N	2025-11-12 10:00:00+00	2026-01-28 10:00:00+00	2026-12-15 07:56:50.929089+00	past_event	\N	\N	\N	\N
65f30f95-6188-4a19-a144-53a894e221e8	c8a91749-2677-447c-aa9d-79c45688b3b8	097a48a3-f203-4767-a6bf-77c74d6566cf	4cc23d0b-9675-44ab-88a6-a6fd7f907db6	signed	{"fit": {"score": null, "reason": "", "evidence": []}, "total": null, "blocked": null, "version": "seed", "audience": {"score": null, "reason": "", "evidence": []}, "territory": {"score": null, "reason": "", "evidence": []}}	\N	\N	\N	\N	\N	\N	2025-12-01 10:00:00+00	2026-01-20 10:00:00+00	2026-12-15 07:56:50.932335+00	past_event	\N	\N	\N	\N
4ffb3617-8eeb-49ef-98b4-4977e4e4ce1d	c8a91749-2677-447c-aa9d-79c45688b3b8	097a48a3-f203-4767-a6bf-77c74d6566cf	b14b9546-c6e7-4b7c-8c48-ab7c5d0b293f	signed	{"fit": {"score": null, "reason": "", "evidence": []}, "total": null, "blocked": null, "version": "seed", "audience": {"score": null, "reason": "", "evidence": []}, "territory": {"score": null, "reason": "", "evidence": []}}	\N	\N	\N	\N	\N	\N	2025-12-10 10:00:00+00	2026-02-18 10:00:00+00	2026-12-15 07:56:50.935854+00	past_event	\N	\N	\N	\N
f181e3e0-9879-4828-b559-77b585e4bf53	c8a91749-2677-447c-aa9d-79c45688b3b8	097a48a3-f203-4767-a6bf-77c74d6566cf	9754a7de-4970-4653-ada5-37936c7221f9	lost	{"fit": {"score": null, "reason": "", "evidence": []}, "total": null, "blocked": null, "version": "seed", "audience": {"score": null, "reason": "", "evidence": []}, "territory": {"score": null, "reason": "", "evidence": []}}	\N	\N	\N	\N	\N	Pas de budget cette année	2025-11-20 10:00:00+00	2025-11-20 10:00:00+00	2026-12-15 07:56:50.938713+00	past_event	\N	\N	\N	\N
2b1d6365-0da4-4f78-83fb-689883822d71	c8a91749-2677-447c-aa9d-79c45688b3b8	097a48a3-f203-4767-a6bf-77c74d6566cf	4f56a773-21b5-4de7-947a-452dd1e16558	lost	{"fit": {"score": null, "reason": "", "evidence": []}, "total": null, "blocked": null, "version": "seed", "audience": {"score": null, "reason": "", "evidence": []}, "territory": {"score": null, "reason": "", "evidence": []}}	\N	\N	\N	\N	\N	Pas de budget cette année	2025-11-25 10:00:00+00	2025-11-25 10:00:00+00	2026-12-15 07:56:50.940312+00	past_event	\N	\N	\N	\N
\.


--
-- Data for Name: qualifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.qualifications (id, organization_id, prospect_id, version, data, confirmed_at, created_at) FROM stdin;
c10ac8f7-7432-47e5-85c2-9e5ed1babbdc	c8a91749-2677-447c-aa9d-79c45688b3b8	a9863b2d-52a5-428c-a827-074b12e01672	1	{"timeline": "Décision avant fin février", "unknowns": [], "objectives": "Recruter 10 développeurs juniors", "budgetRange": "10 000 à 15 000 TND", "requirements": "", "audienceSought": "Étudiants en informatique", "decisionProcess": "Validation direction marketing", "contributionTypes": ["cash"]}	2026-12-15 07:56:50.914+00	2026-12-15 07:56:50.914665+00
08727e1e-9190-4480-84e8-b8ad50b18a1b	c8a91749-2677-447c-aa9d-79c45688b3b8	c715f7b8-aaee-4be3-8f3a-d2d19e600fc1	1	{"timeline": "Décision avant fin février", "unknowns": [], "objectives": "Notoriété auprès des 18-25 ans et adoption de l'offre jeunes", "budgetRange": "20 000 à 30 000 TND", "requirements": "", "audienceSought": "Étudiants en informatique", "decisionProcess": "Validation direction marketing", "contributionTypes": ["cash", "in_kind"]}	2026-12-15 07:56:50.916+00	2026-12-15 07:56:50.916788+00
78879dd7-a442-4c1e-af63-f008829c68b4	c8a91749-2677-447c-aa9d-79c45688b3b8	f56e1026-1489-419f-b65e-3ef5c3f50376	1	{"timeline": "Décision avant fin février", "unknowns": [], "objectives": "Faire connaître l'offre étudiante", "budgetRange": "", "requirements": "", "audienceSought": "Étudiants en informatique", "decisionProcess": "Validation direction marketing", "contributionTypes": ["cash"]}	2026-12-15 07:56:50.918+00	2026-12-15 07:56:50.918409+00
\.


--
-- Data for Name: reservations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.reservations (id, organization_id, benefit_id, deal_id, quantity, status, expires_at, created_at) FROM stdin;
c23582af-f11c-4ce3-aad5-5326caf7ac27	c8a91749-2677-447c-aa9d-79c45688b3b8	621bba1f-c083-4113-9589-6a9fa3de4e0c	466ea458-c0cb-4d75-a6ad-f21ec5b87132	1	committed	\N	2026-12-15 07:56:50.92167+00
fb7a26ce-b95f-4784-ae56-a89f4ebe5ac4	c8a91749-2677-447c-aa9d-79c45688b3b8	e9052874-848e-47b1-a120-4cc3a7edb372	466ea458-c0cb-4d75-a6ad-f21ec5b87132	1	committed	\N	2026-12-15 07:56:50.92167+00
52b4ea2f-8cf6-4396-a7fd-61b824ab066f	c8a91749-2677-447c-aa9d-79c45688b3b8	055b8b6e-c758-43be-af5d-6e807bb91f5c	f30c29a1-b1fa-49d7-a4cf-8be69189bdcc	1	reserved	2026-12-29 07:56:50.921+00	2026-12-15 07:56:50.92167+00
\.


--
-- Data for Name: share_links; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.share_links (id, organization_id, dossier_version_id, token, expires_at, revoked_at, created_at) FROM stdin;
a949542e-620d-4909-8cef-107a7891166e	c8a91749-2677-447c-aa9d-79c45688b3b8	f39fb082-6a71-4650-b1fc-88791819e645	demo-carthage-bank	2027-12-15 07:56:50.919+00	\N	2026-12-15 07:56:50.919342+00
\.


--
-- Data for Name: suppressions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.suppressions (id, organization_id, email, reason, created_at) FROM stdin;
\.


--
-- Data for Name: usage_events; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.usage_events (id, organization_id, event_id, operation, provider, input_tokens, output_tokens, cost_tnd, duration_ms, created_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (id, email, name, password_hash, locale, created_at) FROM stdin;
658cbb22-f38f-4cb5-a6a3-67899d3a14ce	demo@sponsai.test	Amina Demo	$2b$10$IdxNUqR041jseHC18rn6Su97PKd5fjYvXEey5J.4ZnhIWlquDEvee	fr	2026-12-15 07:56:50.891941+00
\.


--
-- Name: __drizzle_migrations_id_seq; Type: SEQUENCE SET; Schema: drizzle; Owner: -
--

SELECT pg_catalog.setval('drizzle.__drizzle_migrations_id_seq', 7, true);


--
-- Name: __drizzle_migrations __drizzle_migrations_pkey; Type: CONSTRAINT; Schema: drizzle; Owner: -
--

ALTER TABLE ONLY drizzle.__drizzle_migrations
    ADD CONSTRAINT __drizzle_migrations_pkey PRIMARY KEY (id);


--
-- Name: activities activities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_pkey PRIMARY KEY (id);


--
-- Name: autopilot_digests autopilot_digests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.autopilot_digests
    ADD CONSTRAINT autopilot_digests_pkey PRIMARY KEY (id);


--
-- Name: benefits benefits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benefits
    ADD CONSTRAINT benefits_pkey PRIMARY KEY (id);


--
-- Name: companies companies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);


--
-- Name: company_facts company_facts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.company_facts
    ADD CONSTRAINT company_facts_pkey PRIMARY KEY (id);


--
-- Name: deals deals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT deals_pkey PRIMARY KEY (id);


--
-- Name: dossier_versions dossier_versions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dossier_versions
    ADD CONSTRAINT dossier_versions_pkey PRIMARY KEY (id);


--
-- Name: event_needs event_needs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_needs
    ADD CONSTRAINT event_needs_pkey PRIMARY KEY (id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: integrations integrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integrations
    ADD CONSTRAINT integrations_pkey PRIMARY KEY (id);


--
-- Name: invitations invitations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_pkey PRIMARY KEY (id);


--
-- Name: memberships memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_pkey PRIMARY KEY (id);


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);


--
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- Name: packages packages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packages
    ADD CONSTRAINT packages_pkey PRIMARY KEY (id);


--
-- Name: payments payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);


--
-- Name: prospects prospects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospects
    ADD CONSTRAINT prospects_pkey PRIMARY KEY (id);


--
-- Name: qualifications qualifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.qualifications
    ADD CONSTRAINT qualifications_pkey PRIMARY KEY (id);


--
-- Name: reservations reservations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT reservations_pkey PRIMARY KEY (id);


--
-- Name: share_links share_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_pkey PRIMARY KEY (id);


--
-- Name: suppressions suppressions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppressions
    ADD CONSTRAINT suppressions_pkey PRIMARY KEY (id);


--
-- Name: usage_events usage_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usage_events
    ADD CONSTRAINT usage_events_pkey PRIMARY KEY (id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: activities_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX activities_org_idx ON public.activities USING btree (organization_id, created_at);


--
-- Name: autopilot_digests_org_day_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX autopilot_digests_org_day_uq ON public.autopilot_digests USING btree (organization_id, day);


--
-- Name: companies_domain_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX companies_domain_idx ON public.companies USING btree (domain);


--
-- Name: companies_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX companies_org_idx ON public.companies USING btree (organization_id);


--
-- Name: company_facts_company_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX company_facts_company_idx ON public.company_facts USING btree (company_id);


--
-- Name: deals_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deals_org_idx ON public.deals USING btree (organization_id);


--
-- Name: dossier_versions_prospect_version_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX dossier_versions_prospect_version_uq ON public.dossier_versions USING btree (prospect_id, version);


--
-- Name: events_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX events_org_idx ON public.events USING btree (organization_id);


--
-- Name: integrations_org_provider_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX integrations_org_provider_uq ON public.integrations USING btree (organization_id, provider);


--
-- Name: invitations_token_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX invitations_token_uq ON public.invitations USING btree (token);


--
-- Name: memberships_org_user_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX memberships_org_user_uq ON public.memberships USING btree (organization_id, user_id);


--
-- Name: messages_idem_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX messages_idem_uq ON public.messages USING btree (idempotency_key);


--
-- Name: messages_prospect_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX messages_prospect_idx ON public.messages USING btree (prospect_id);


--
-- Name: prospects_event_company_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX prospects_event_company_uq ON public.prospects USING btree (event_id, company_id);


--
-- Name: prospects_org_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX prospects_org_idx ON public.prospects USING btree (organization_id);


--
-- Name: qualifications_prospect_version_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX qualifications_prospect_version_uq ON public.qualifications USING btree (prospect_id, version);


--
-- Name: share_links_token_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX share_links_token_uq ON public.share_links USING btree (token);


--
-- Name: suppressions_org_email_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX suppressions_org_email_uq ON public.suppressions USING btree (organization_id, email);


--
-- Name: users_email_uq; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_email_uq ON public.users USING btree (email);


--
-- Name: activities activities_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: autopilot_digests autopilot_digests_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.autopilot_digests
    ADD CONSTRAINT autopilot_digests_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: benefits benefits_event_id_events_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benefits
    ADD CONSTRAINT benefits_event_id_events_id_fk FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: benefits benefits_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.benefits
    ADD CONSTRAINT benefits_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: companies companies_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: company_facts company_facts_company_id_companies_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.company_facts
    ADD CONSTRAINT company_facts_company_id_companies_id_fk FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;


--
-- Name: company_facts company_facts_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.company_facts
    ADD CONSTRAINT company_facts_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: deals deals_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT deals_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: deals deals_prospect_id_prospects_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deals
    ADD CONSTRAINT deals_prospect_id_prospects_id_fk FOREIGN KEY (prospect_id) REFERENCES public.prospects(id) ON DELETE CASCADE;


--
-- Name: dossier_versions dossier_versions_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dossier_versions
    ADD CONSTRAINT dossier_versions_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: dossier_versions dossier_versions_prospect_id_prospects_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dossier_versions
    ADD CONSTRAINT dossier_versions_prospect_id_prospects_id_fk FOREIGN KEY (prospect_id) REFERENCES public.prospects(id) ON DELETE CASCADE;


--
-- Name: event_needs event_needs_event_id_events_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_needs
    ADD CONSTRAINT event_needs_event_id_events_id_fk FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: event_needs event_needs_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.event_needs
    ADD CONSTRAINT event_needs_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: events events_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: integrations integrations_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.integrations
    ADD CONSTRAINT integrations_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: invitations invitations_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_user_id_users_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: messages messages_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: messages messages_prospect_id_prospects_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_prospect_id_prospects_id_fk FOREIGN KEY (prospect_id) REFERENCES public.prospects(id) ON DELETE CASCADE;


--
-- Name: packages packages_event_id_events_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packages
    ADD CONSTRAINT packages_event_id_events_id_fk FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: packages packages_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packages
    ADD CONSTRAINT packages_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: payments payments_deal_id_deals_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_deal_id_deals_id_fk FOREIGN KEY (deal_id) REFERENCES public.deals(id) ON DELETE CASCADE;


--
-- Name: payments payments_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: prospects prospects_company_id_companies_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospects
    ADD CONSTRAINT prospects_company_id_companies_id_fk FOREIGN KEY (company_id) REFERENCES public.companies(id);


--
-- Name: prospects prospects_event_id_events_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospects
    ADD CONSTRAINT prospects_event_id_events_id_fk FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;


--
-- Name: prospects prospects_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.prospects
    ADD CONSTRAINT prospects_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: qualifications qualifications_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.qualifications
    ADD CONSTRAINT qualifications_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: qualifications qualifications_prospect_id_prospects_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.qualifications
    ADD CONSTRAINT qualifications_prospect_id_prospects_id_fk FOREIGN KEY (prospect_id) REFERENCES public.prospects(id) ON DELETE CASCADE;


--
-- Name: reservations reservations_benefit_id_benefits_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT reservations_benefit_id_benefits_id_fk FOREIGN KEY (benefit_id) REFERENCES public.benefits(id) ON DELETE CASCADE;


--
-- Name: reservations reservations_deal_id_deals_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT reservations_deal_id_deals_id_fk FOREIGN KEY (deal_id) REFERENCES public.deals(id) ON DELETE CASCADE;


--
-- Name: reservations reservations_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reservations
    ADD CONSTRAINT reservations_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: share_links share_links_dossier_version_id_dossier_versions_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_dossier_version_id_dossier_versions_id_fk FOREIGN KEY (dossier_version_id) REFERENCES public.dossier_versions(id) ON DELETE CASCADE;


--
-- Name: share_links share_links_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.share_links
    ADD CONSTRAINT share_links_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: suppressions suppressions_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppressions
    ADD CONSTRAINT suppressions_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: usage_events usage_events_organization_id_organizations_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usage_events
    ADD CONSTRAINT usage_events_organization_id_organizations_id_fk FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- Name: activities; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;

--
-- Name: autopilot_digests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.autopilot_digests ENABLE ROW LEVEL SECURITY;

--
-- Name: benefits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.benefits ENABLE ROW LEVEL SECURITY;

--
-- Name: companies; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

--
-- Name: company_facts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.company_facts ENABLE ROW LEVEL SECURITY;

--
-- Name: deals; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.deals ENABLE ROW LEVEL SECURITY;

--
-- Name: dossier_versions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.dossier_versions ENABLE ROW LEVEL SECURITY;

--
-- Name: event_needs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.event_needs ENABLE ROW LEVEL SECURITY;

--
-- Name: events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

--
-- Name: integrations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.integrations ENABLE ROW LEVEL SECURITY;

--
-- Name: invitations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

--
-- Name: memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

--
-- Name: activities org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.activities USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: autopilot_digests org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.autopilot_digests USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: benefits org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.benefits USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: deals org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.deals USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: dossier_versions org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.dossier_versions USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: event_needs org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.event_needs USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: events org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.events USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: integrations org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.integrations USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: invitations org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.invitations USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: memberships org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.memberships USING (((organization_id = public.app_org_id()) OR (user_id = public.app_user_id()))) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: messages org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.messages USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: organizations org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.organizations USING ((id = public.app_org_id())) WITH CHECK ((id = public.app_org_id()));


--
-- Name: packages org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.packages USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: payments org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.payments USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: prospects org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.prospects USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: qualifications org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.qualifications USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: reservations org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.reservations USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: share_links org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.share_links USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: suppressions org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.suppressions USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: usage_events org_isolation; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY org_isolation ON public.usage_events USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: organizations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

--
-- Name: companies own_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_delete ON public.companies FOR DELETE USING ((organization_id = public.app_org_id()));


--
-- Name: company_facts own_delete; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_delete ON public.company_facts FOR DELETE USING ((organization_id = public.app_org_id()));


--
-- Name: companies own_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_insert ON public.companies FOR INSERT WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: company_facts own_insert; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_insert ON public.company_facts FOR INSERT WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: companies own_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_update ON public.companies FOR UPDATE USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: company_facts own_update; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY own_update ON public.company_facts FOR UPDATE USING ((organization_id = public.app_org_id())) WITH CHECK ((organization_id = public.app_org_id()));


--
-- Name: packages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;

--
-- Name: payments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

--
-- Name: prospects; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.prospects ENABLE ROW LEVEL SECURITY;

--
-- Name: qualifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.qualifications ENABLE ROW LEVEL SECURITY;

--
-- Name: reservations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

--
-- Name: share_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.share_links ENABLE ROW LEVEL SECURITY;

--
-- Name: companies shared_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shared_read ON public.companies FOR SELECT USING (((organization_id IS NULL) OR (organization_id = public.app_org_id())));


--
-- Name: company_facts shared_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY shared_read ON public.company_facts FOR SELECT USING (((organization_id IS NULL) OR (organization_id = public.app_org_id())));


--
-- Name: suppressions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.suppressions ENABLE ROW LEVEL SECURITY;

--
-- Name: usage_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict ZgjhGl5KtEd7EuTJ9j3jOGsxBjggHhLUQFWsHzL7PKyoPNt86VgS2PcyrERHXiw


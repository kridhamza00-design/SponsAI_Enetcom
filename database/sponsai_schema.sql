--
-- PostgreSQL database dump
--

\restrict hlwSSeo3UkBBi82uVxvkt8l03F7e6Ar44bSO0bFgcZRDo0mdw4uvH9TFGhxIvNv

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

\unrestrict hlwSSeo3UkBBi82uVxvkt8l03F7e6Ar44bSO0bFgcZRDo0mdw4uvH9TFGhxIvNv


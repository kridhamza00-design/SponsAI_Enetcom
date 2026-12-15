# SponsAi

Sponsorship platform for event organisers. One workspace covers the organisation profile, events and packs, sponsor prospection, outreach by email from your own Gmail, sponsor follow-up (AI summary, conversation, dossier, deal) and revenue tracking, with proposed, contracted and received money kept apart.

Everything runs in Docker: a Postgres database, a one-shot migration job and the Next.js app.

## Contents

1. [Try it on your computer](#try-it-on-your-computer)
2. [Deploy on your own server](#deploy-on-your-own-server)
3. [Connect Gmail (Google OAuth)](#connect-gmail-google-oauth)
4. [Configuration reference](#configuration-reference)
5. [Day-to-day operations](#day-to-day-operations)
6. [Develop](#develop)

## Try it on your computer

You need Docker Desktop (or Docker Engine with the compose plugin).

```bash
git clone https://github.com/kridhamza00-design/SponsAI_Enetcom.git sponsai
cd sponsai
cp .env.example .env
# Set SESSION_SECRET in .env to 32+ random characters: openssl rand -base64 48
docker compose up --build
```

Open http://localhost:3000 and sign in with `demo@sponsai.test` / `demo1234`. The demo has two events, sponsors at every stage, signed deals and payments. A sample public dossier lives at http://localhost:3000/share/demo-carthage-bank.

Without `ANTHROPIC_API_KEY` the AI runs in demo mode with deterministic answers. Without a Gmail connection, emails go to a demo outbox and nothing leaves the machine.

Stop with `Ctrl+C`, or `docker compose down`. Your data stays in Docker volumes. `docker compose down -v` deletes it.

## Deploy on your own server

These steps assume a Linux server (Ubuntu 22.04 or 24.04) with a public IP and a domain name, for example `sponsai.example.tn`. The production overlay adds Caddy, which fetches and renews an HTTPS certificate on its own.

### 1. Prepare the server

```bash
# Docker Engine and the compose plugin (official script)
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # log out and back in afterwards

# Firewall: SSH, HTTP and HTTPS only
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
```

At your DNS provider, create an `A` record from `sponsai.example.tn` to the server's IP. Wait until `ping sponsai.example.tn` answers with that IP.

### 2. Get the code and configure it

```bash
sudo mkdir -p /opt/sponsai && sudo chown $USER /opt/sponsai
git clone https://github.com/kridhamza00-design/SponsAI_Enetcom.git /opt/sponsai
cd /opt/sponsai
cp .env.example .env
nano .env
```

Set at least these values in `.env`:

| Variable | Value |
|---|---|
| `DOMAIN` | `sponsai.example.tn` (add this line) |
| `APP_URL` | `https://sponsai.example.tn` |
| `SESSION_SECRET` | output of `openssl rand -base64 48` |
| `INTEGRATIONS_KEY` | output of `openssl rand -base64 48`, kept apart from the session secret |
| `DB_OWNER_PASSWORD` | a long random password |
| `DB_APP_PASSWORD` | another long random password |
| `SEED_DEMO` | `0`, so the server has no demo account |
| `ANTHROPIC_API_KEY` | your Claude API key, or empty for demo AI |

Set the two database passwords before the first start. Postgres stores the owner password when it creates the volume, and changing it later means changing it inside the database too.

### 3. Start

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
docker compose ps        # db and app "Up", migrate "Exited (0)"
docker compose logs -f app
```

Open `https://sponsai.example.tn`, click "Create my workspace" and create the first account. Invite the rest of the sponsor committee from Settings.

Session cookies are marked secure when `APP_URL` starts with `https://`. On a plain `http://` address other than localhost, keep `APP_URL` on `http://` or sign-in will not stick.

### 4. Update to a new version

```bash
cd /opt/sponsai
git pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The `migrate` job runs each time and applies new database migrations before the app starts.

## Connect Gmail (Google OAuth)

SponsAi sends emails from each organiser's own Gmail address and files sponsor replies into the right conversation. It asks Google for two permissions: send email (`gmail.send`) and read email (`gmail.readonly`), so it can find replies.

### 1. Create the Google Cloud project

1. Go to https://console.cloud.google.com and create a project, for example "SponsAi".
2. Open **APIs and Services > Library**, search for **Gmail API** and click **Enable**.

### 2. Configure the consent screen

Open **Google Auth Platform** (older consoles call it **OAuth consent screen**).

1. **Branding**: app name "SponsAi", your support email, and your domain under authorised domains (`example.tn`).
2. **Audience**:
   - If your team uses Google Workspace addresses (`@your-org.tn`), choose **Internal**. No Google review is needed and connections do not expire.
   - With regular `@gmail.com` addresses, choose **External** and stay in **Testing**. Add every organiser's address under **Test users** (up to 100).
3. **Data access**: add the scopes `.../auth/gmail.send` and `.../auth/gmail.readonly`.

Know this about External apps in Testing: Google expires their connections after 7 days, so each organiser reconnects Gmail from Settings once a week. To remove that limit you publish the app, and because `gmail.readonly` is a restricted scope, Google then requires a verification and a yearly security assessment. For a small committee, Internal (Workspace) or weekly reconnection is the practical choice.

### 3. Create the OAuth client

1. Open **Clients > Create client**, type **Web application**.
2. Under **Authorised redirect URIs**, add exactly:
   `https://sponsai.example.tn/api/integrations/gmail/callback`
   (Settings in the app shows the exact value for your `APP_URL`.) For local testing, also add `http://localhost:3000/api/integrations/gmail/callback`.
3. Copy the **Client ID** and **Client secret**.

### 4. Plug it in

```bash
# in /opt/sponsai/.env
GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
```

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

In the app, open **Settings** and click **Connect Gmail**. From then on, approved emails leave from that address, and every 2 minutes (`JOBS_INTERVAL_SECONDS`) the app files new sponsor replies. Sponsors on autopilot get an answer within their deal's mandate; anything else goes back to the team, and each morning the team receives a digest of what the autopilot did.

Every email carries an unsubscribe link. A click adds the address to the organisation's opt-out list at once, and SponsAi refuses any later send to it.

## Configuration reference

| Variable | Default | Purpose |
|---|---|---|
| `APP_URL` | `http://localhost:3000` | Public address, used in email links, share links and the Google redirect |
| `DOMAIN` | none | Domain Caddy serves and certifies (production overlay only) |
| `SESSION_SECRET` | dev placeholder | Signs login sessions, 32+ characters |
| `INTEGRATIONS_KEY` | `SESSION_SECRET` | Encrypts stored Gmail tokens. Changing it disconnects Gmail |
| `DB_OWNER_PASSWORD` | `sponsai` | Postgres owner, used for migrations |
| `DB_APP_PASSWORD` | `sponsai_app` | Runtime role, row-level security enforced |
| `SEED_DEMO` | `1` | `1` loads the demo account and sample data, `0` skips it |
| `APP_PORT` | `3000` | Host port for the app without the production overlay |
| `ANTHROPIC_API_KEY` | empty | Claude API key. Empty runs the demo AI |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Claude model |
| `BRAVE_API_KEY` | empty | Brave Search API key for the web search sponsor source. Empty returns demo results |
| `HUNTER_API_KEY` | empty | Hunter.io key to find contact emails. Empty returns demo contacts |
| `AI_BUDGET_TND_PER_EVENT` | `10` | AI spending cap per event, in TND |
| `AI_USD_TO_TND` | `3.1` | Rate used to convert AI costs |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | empty | Gmail OAuth client. Empty keeps the demo outbox |
| `JOBS_INTERVAL_SECONDS` | `120` | Reply sync and autopilot digest interval. `0` turns them off |

Uploaded contracts live in the `uploads` volume, the database in `pgdata`.

## Day-to-day operations

**Logs**: `docker compose logs -f app` (add `db` or `migrate` as needed).

**Backups**: `deploy/backup.sh` writes a compressed dump to `backups/` and keeps 14 days. Schedule it with `crontab -e`:

```
0 3 * * * cd /opt/sponsai && ./deploy/backup.sh
```

Copy `backups/` off the server too (another machine or cloud storage). Back up the `uploads` volume the same way if you store signed contracts:

```bash
docker run --rm -v sponsai_uploads:/u -v $PWD/backups:/b alpine tar czf /b/uploads-$(date +%F).tgz -C /u .
```

The volume name starts with the folder name; `docker volume ls` shows it.

**Restore a dump**:

```bash
docker compose exec -T db pg_restore -U sponsai -d sponsai --clean --if-exists < backups/sponsai-YYYYMMDD-HHMM.dump
```

**Database shell**: `docker compose exec db psql -U sponsai sponsai`. Postgres also listens on `127.0.0.1:5433` on the server itself, for an SSH tunnel and a GUI client. It is never exposed to the network.

## Develop

Requirements: Node 22 and Postgres 16.

```bash
npm install
cp .env.example .env.local   # point DATABASE_URL and DATABASE_ADMIN_URL at your Postgres
npm run db:migrate && npm run db:seed
npm run dev
npm test                      # unit tests plus row-level security checks against the database
```

The admin role (`DATABASE_ADMIN_URL`) must be a superuser or the table owner with row-level security bypass, as the Docker `sponsai` role is. The app itself only connects as `sponsai_app`, which sees one organisation's rows at a time.

## Database export

`database/` holds two plain SQL exports of Postgres 16, made with `pg_dump --no-owner --no-privileges`:

- `sponsai_schema.sql`: tables, enums, functions and row-level security policies, no data.
- `sponsai_demo.sql`: the same schema plus the demo data (demo account `demo@sponsai.test` / `demo1234`, three events, sponsors, deals and payments).

They are for reading and for the course hand-in. The source of truth stays `drizzle/`, applied by the `migrate` service. To load the demo export into an empty database:

```bash
createdb sponsai_demo
psql -d sponsai_demo -f database/sponsai_demo.sql
```

The export leaves out grants, so a restored copy has no `sponsai_app` role. Use `docker compose up` for a working app.

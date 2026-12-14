# SponsAi

Sponsorship platform for event organisers: organisation profile, events and packs, sponsor prospection, outreach by email, sponsor follow-up (summary, conversation, dossier, deal) and revenue tracking.

## Run with Docker

```bash
cp .env.example .env   # set SESSION_SECRET (32+ random characters)
docker compose up --build
```

Open http://localhost:3000. Demo account: `demo@sponsai.test` / `demo1234`.

Without `ANTHROPIC_API_KEY` the AI runs in demo mode. Without a Gmail connection, emails go to a demo outbox.

## Connect Gmail

1. In Google Cloud, enable the Gmail API and create an OAuth client of type "Web application".
2. Add `<APP_URL>/api/integrations/gmail/callback` as an authorised redirect URI (Settings shows the exact value).
3. Set `APP_URL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`, then `docker compose up -d`.
4. In the app, open Settings and click "Connect Gmail".

While the Google app is in "Testing" mode, add each organiser's address as a test user. Emails then go out from that Gmail address, and every 2 minutes the app files sponsor replies into their conversation. Sponsors on autopilot get an answer within their deal's mandate; anything else goes back to the team. Each morning the team receives a digest of what the autopilot did.

## Develop

```bash
npm install
npm run db:migrate && npm run db:seed
npm run dev
npm test
```

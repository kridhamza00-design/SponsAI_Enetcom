# SponsAi

Sponsorship platform for event organisers: organisation profile, events and packs, sponsor prospection, outreach by email, sponsor follow-up (summary, conversation, dossier, deal) and revenue tracking.

## Run with Docker

```bash
cp .env.example .env   # set SESSION_SECRET (32+ random characters)
docker compose up --build
```

Open http://localhost:3000. Demo account: `demo@sponsai.test` / `demo1234`.

Without `ANTHROPIC_API_KEY` the AI runs in demo mode. Without a Gmail connection, emails go to a demo outbox.

## Develop

```bash
npm install
npm run db:migrate && npm run db:seed
npm run dev
npm test
```

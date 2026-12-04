# Sitewise frontend

The admin dashboard of Sitewise, a secure multi-client RAG search platform: clients, plans, websites, domain verification, crawling, pages, keys and origins, the playground, analytics and the audit log, plus the client dashboard at `/portal`.

It is a BFF: the browser only talks to this app, and this app calls the [Sitewise backend](https://github.com/shaileshbind/sitewise-backend) from its own server. How to use the dashboards: the backend's [`docs/USER_GUIDE.md`](https://github.com/shaileshbind/sitewise-backend/blob/main/docs/USER_GUIDE.md).

## Run locally

Start the backend first (see its README), then:

```bash
cp .env.example .env          # BACKEND_URL=http://localhost:3003 and the other values
npm install
npm run dev                   # http://localhost:3001
```

Browser tests: `npm run test:e2e` (needs a running backend and `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD`).

Secrets live only in `.env`, which is git-ignored. `.env.example` contains placeholders only.

# Tarang internship board

A full stack internship board for a fictional organisation (Tarang Learning Collective). People search open internships, filter them, and apply through a form that is checked in the browser **and** on the server. The API is logged, health-checked and measured.

**Live:** https://intership-board-final.onrender.com/    **Walkthrough:** https://drive.google.com/file/d/18c9WzabdmUt_qIWhnPR08SMe3Pp9Etpu/view?usp=drive_link    **Tests:** 31 passing

Free hosting note: the first request after a pause can take up to a minute.

## Features
- Search by role or skill, filter by domain and work mode, **Load more** paging (done on the server)
- Loading, empty and error states, with **Retry** on errors (retries with back-off for network and 5xx errors)
- Apply dialog: labels, errors next to each field, focus on the first error, clear messages for success, duplicate, closed role and too many tries
- Same rules in browser and server (`shared/validate-application.js`)
- Request ids, JSON logs without personal data, `/api/health` and `/api/ready`, a smoke test for the deployed copy

## Architecture
```
public/ (HTML, CSS, JS)  ->  Express API (src/)  ->  SQLite (node:sqlite)
```
Plain HTML/CSS/JS keeps the page tiny (13.6 KB over the wire). Express is enough for six routes. SQLite needs no server and ships with Node 22.

## Run locally
Needs Node.js 22.13 or newer.
```
npm install
cp .env.example .env     # optional: the app starts with only PORT set
npm run seed
npm start                # http://localhost:4000
npm test
```

## Configuration
| Variable | Example | Purpose |
|---|---|---|
| PORT | 4000 | Port to listen on (the host sets it) |
| DB_FILE | ./data/board.db | SQLite file |
| LOG_LEVEL | info | debug, info, warn or error |
| APP_VERSION | 1.0.0 | Shown by `/api/health` |
| TRUST_PROXY | 1 | Proxies in front of the app (Render sets this itself) |

No secrets are used. `.env` is in `.gitignore`.

## API
Full spec: [api_contract.md](api_contract.md). Examples: `requests.http`, `requests-security.http`.
```
GET /api/internships?q=sql&pageSize=1
{ "status": "ok", "data": [ { "id": "INT-1xx", "title": "..." } ], "pagination": { "page": 1, "pageSize": 1, "total": 6, "totalPages": 6 } }
```
Errors always use `{ "status": "error", "error": { "code", "message", "details?" } }`.

## Quality
Measured on 2026-12-25 with Lighthouse 12 (mobile settings), axe-core 4 and a scripted browser. Details in [quality_audit.xlsx](quality_audit.xlsx).

| | Before | After |
|---|---|---|
| Lighthouse performance | 96 | 100 |
| Accessibility | 100 | 100 |
| Best practices | 96 | 100 |
| SEO | 100 | 100 |
| Layout shift (CLS) | 0.126 | 0 |
| Page weight | 32 KB | 13.6 KB |

- Biggest fixes: reserved space so the footer does not jump (CLS), gzip compression, a favicon (a console error), deferred scripts.
- axe: no violations on the board, the open dialog and the form with errors (360 px wide).
- Performance budget (LCP 2.5 s, TBT 200 ms, CLS 0.1, JS 60 KB, CSS 20 KB, API p95 150 ms): all met. Real values: LCP 1.3 s, TBT 0 ms, CLS 0, JS 4.6 KB, CSS 2.2 KB, API p95 3.8 ms (local).
- Regression run of the whole journey on 2026-12-25: 13 of 13 steps passed.
- Lighthouse numbers are for a local run; the free host adds network time and wake-up delay.

## Security
Short checklist with code locations: [security_checklist.md](security_checklist.md).
- Server validates everything; only http and https links; text shown with `textContent`
- Parameterised SQL; unique email per internship (capitals ignored)
- Rate limit (5 applications per 10 minutes per visitor) with `Retry-After`
- CSP, nosniff, no-referrer, frame blocking, no `X-Powered-By`, 20 KB body limit
- Logs hold ids only: names, emails, messages and tokens are redacted by key name

## Operations
- **Health:** `GET /api/health` (alive, uptime, version). **Ready:** `GET /api/ready` (database answers, otherwise 503). Render health check path: `/api/ready`.
- **Logs:** one JSON line per event on stdout (Render dashboard > Logs). Every line of a request carries `request_id`, which is also sent back in the `X-Request-Id` header. Health checks are not logged.
- **Database choice:** SQLite on a free host loses its disk on every deploy, so `npm run seed` runs on each start. Fine for a demo, because the data is the 24 sample internships. Applications are lost on redeploy. A real service needs a persistent disk or hosted Postgres.
- **Roll back:** Render > Events/Deploys > choose the last good deploy > **Rollback**.
- **After every deploy:** `node scripts/smoke-check.mjs https://intership-api-1.onrender.com`

Smoke test output (local copy, 2026-12-25; run it on the live URL and replace this):
```
PASS  GET /api/health is 200
PASS  GET /api/ready is 200
PASS  list returns the envelope
PASS  unknown id is 404 with the error envelope
PASS  security headers present
PASS  home page loads in under 2 seconds

All checks passed
```

## Known limits and next steps
- Rate limit and logs are per instance (in memory / stdout); a second instance would need a shared store
- Applications are lost on redeploy on the free host (see above)
- No login: anyone can create or delete internships through the API; an admin key would be the next step
- Next: confirmation email, an admin page for applications

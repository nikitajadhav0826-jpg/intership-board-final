# Security checklist

Each line says where in the code it is done, so a reviewer can check it quickly.

## Input

- [x] Same rules in the browser and on the server (shared file). `shared/validate-application.js` is used by the server (`require`) and the browser (`public/validate-application.js` is an identical copy; a test-time diff confirms they match).
- [x] The server checks everything again; the browser checks are only for speed. `src/applications.js` calls `validateApplication` on every request. I also sent bad data straight to the API, skipping the browser, and got 400 with field details.
- [x] Only http and https links accepted. `isSafeUrl` checks `new URL(text).protocol`. `javascript:`, `data:` and `ftp:` links are refused (tested).
- [x] Body size limited (20 kb). `express.json({ limit: '20kb' })`; a larger body gets 413.
- [x] Unknown fields are rejected on the internship endpoints (Task 3 rules), and the application form only keeps the four known fields (`result.clean`).

## Database

- [x] Every query uses ? placeholders. The only `${...}` inside SQL strings are fixed parts: column names from constants and the `WHERE` pieces built from fixed text. No request value is ever pasted into SQL. A search for `' OR 1=1 --` finds nothing and the table is untouched (tested).
- [x] UNIQUE rule stops duplicate applications, even with different capital letters. `UNIQUE (internship_id, applicant_email)` and the email column is `COLLATE NOCASE`. The second try gets 409 `DUPLICATE_APPLICATION`.

## Abuse

- [x] Rate limit on the application endpoint (429 + Retry-After). `src/security.js` `rateLimit`: 5 requests per 10 minutes per IP by default. Every attempt counts, including failed ones, so guessing is limited too.
- [x] trust proxy set correctly for your host. `src/app.js` sets it to 1 on Render (or from `TRUST_PROXY`), so `req.ip` is the real visitor and one person cannot use up everyone's limit.

## Headers

- [x] Content-Security-Policy with default-src 'self' and frame-ancestors 'none'. Also `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`. The page still works with it on (no console errors).
- [x] X-Content-Type-Options nosniff; Referrer-Policy no-referrer; no X-Powered-By. Also X-Frame-Options DENY and a Permissions-Policy.

## Output and logs

- [x] Cards and messages use textContent. `public/board.js` never uses `innerHTML`.
- [x] Logs hold ids and status codes, never names, emails, links, messages, passwords or tokens. The only log lines are `application saved internship=INT-101 id=7`, a startup line and a generic error message. A test checks the log for the applicant's details.
- [x] Error answers never include stack traces. Unexpected errors return `SERVER_ERROR` with a generic message.

## Secrets

- [x] .env is in .gitignore; .env.example has names only.
- [x] No keys in the front-end code. There are no secrets in this project.

## Known limits (honest notes)

- The rate limit is kept in memory, so it resets when the server restarts and is not shared between several servers.
- Anyone can still apply with someone else's email address; there is no email verification.
- There is no login on the create, edit and delete endpoints for internships. A real app would add one.

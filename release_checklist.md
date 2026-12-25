# Release checklist

## Code

- [x] All tests pass (Tasks 2, 3 and 4).
- [x] No console.log left in src/; logger used everywhere.
- [x] No secrets in Git history (search for "key", "token", "password").

## Product

- [ ] Full journey works on a phone.
- [x] Every state has a next step: loading, empty, error, success.
- [x] Text is plain and consistent ("internship", not "listing" in one place and "job" in another).

## Operations

- [ ] /api/health and /api/ready answer 200 on the live URL.
- [x] Health check path set on the host.
- [ ] Smoke test passes after deploy.
- [ ] You know how to roll back.

## Quality

- [x] Lighthouse accessibility 95+ on all three pages.
- [x] No critical or serious axe issues left.
- [x] Performance budget met or the gap explained.

## Docs

- [x] README: what, live URL, setup, env vars, seed, test, deploy, decisions, limits.
- [ ] Two-minute walkthrough recorded and linked.

## Still to do by you
- Full journey on a real phone, and the live-URL health and smoke checks (run `node scripts/smoke-check.mjs <your URL>` and paste the output in the README)
- Set Render's health check path to `/api/ready`, and try Rollback once
- Record the two-minute walkthrough (see walkthrough_script.md) and add the link at the top of README.md

# Internship board API contract (v1)

Base path: `/api`. JSON in, JSON out. Times are UTC. Dates are `YYYY-MM-DD`.

## Envelope
Every success:
```json
{ "status": "ok", "data": ..., "pagination": { "page": 1, "pageSize": 10, "total": 24, "totalPages": 3 } }
```
(`pagination` only on lists.) Every failure:
```json
{ "status": "error", "error": { "code": "VALIDATION_ERROR", "message": "Some fields are not valid", "details": [{ "field": "title", "message": "3-80 characters" }] } }
```

## Endpoints
| Method | Path | Success | Errors |
|---|---|---|---|
| GET | /api/health | 200 `{ uptime_s, version }` | |
| GET | /api/ready | 200 `{ db: "ok" }` | 503 NOT_READY |
| GET | /api/internships?q=&domain=&mode=&page=&pageSize= | 200 list, ordered by id | 400 bad page or pageSize |
| GET | /api/internships/:id | 200 | 404 NOT_FOUND |
| POST | /api/internships | 201 + `Location` header | 400 VALIDATION_ERROR, 409 CONFLICT (id exists), 400 BAD_JSON |
| PATCH | /api/internships/:id | 200 (changed fields only) | 400, 404 |
| DELETE | /api/internships/:id | 204, no body | 404 |
| POST | /api/internships/:id/applications | 201 `{ id, internship_id, created_at }` | 400 VALIDATION_ERROR, 404 NOT_FOUND, 409 APPLICATIONS_CLOSED or DUPLICATE_APPLICATION, 429 RATE_LIMITED (with `Retry-After`) |
| any other | | | 404 NOT_FOUND |

## Query rules
- `q` matches the title or any skill, ignoring case. `domain` and `mode` match exactly.
- `page` >= 1, `pageSize` 1 to 50 (default 10). Whole numbers only.

## Fields
| Field | Type | Rule |
|---|---|---|
| id | string | `INT-` and 3 or more digits. Set on create, never changed. |
| title | string | 3 to 80 characters |
| domain | string | one of: Cloud Computing, Content Writing, Cyber Security, Data Analytics, Digital Marketing, Full Stack Development, Python Development, UI/UX |
| mode | string | Remote, Hybrid or On-site |
| location | string | 2 to 60 characters |
| skills | string[] | 1 to 8 items, each 1 to 30 characters |
| openings | integer | 1 to 50 |
| duration_weeks | integer | 1 to 26 |
| apply_by | string | a real date, `YYYY-MM-DD` |
| applications_open | boolean | default true |
| summary, team, organisation | string | optional, up to 300 characters |

Unknown fields are rejected with 400 (clients may not set columns you did not plan for).

## Example record
```json
{
  "id": "INT-101",
  "title": "Frontend Intern",
  "domain": "Full Stack Development",
  "mode": "Remote",
  "location": "India",
  "skills": [
    "HTML",
    "CSS",
    "JavaScript"
  ],
  "openings": 3,
  "team": "Learning Platform",
  "summary": "Build and test features for the learning platform that volunteers and students use every week.",
  "duration_weeks": 6,
  "apply_by": "2027-02-11",
  "applications_open": true,
  "organisation": "Tarang Learning Collective"
}
```

## Status codes used
200 OK, 201 Created, 204 No Content, 400 Bad Request, 404 Not Found, 409 Conflict, 413 Payload Too Large, 500 Server Error (no details leaked).

## Application form (Task 3)
`POST /api/internships/:id/applications` with JSON `{ name, email, portfolio_url?, message? }`.

| Field | Rule |
|---|---|
| name | 2 to 80 characters after trimming |
| email | looks like an email address, up to 254 characters; one application per email per internship (capital letters ignored) |
| portfolio_url | optional; must be an `http://` or `https://` link, up to 300 characters |
| message | optional, up to 1000 characters |

Order of checks: unknown internship (404), applications closed (409), invalid fields (400), duplicate (409). The rate limit (default 5 requests per 10 minutes per IP) runs first and answers 429 with a `Retry-After` header in seconds.

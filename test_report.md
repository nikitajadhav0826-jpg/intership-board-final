# Test report: secure integration

## Automated tests
```
npm test
tests 31
pass 31
fail 0
```
31 tests: 13 from Task 2, 9 from Task 3, 5 from the logging, health and request-id pack (`test/ops.test.js`) and 4 of my own (`test/logging.test.js`: no personal data in logs, health not logged, 4xx logged as warn with the same request id, 503 reason only in the log).

## Manual checks in the browser
Checked in Chromium (Playwright script, with DevTools network throttling for the slow-network case) at 1100 px wide, and once at 360 px. Repeat them by hand in your own browser before you submit.

| Case | Steps | Expected | Result |
|---|---|---|---|
| Slow network | DevTools > Network > Slow 3G (2 s delay), reload | "Loading internships..." then cards | Passed. Saw "Loading internships..." with `aria-busy=true`, then 10 cards. |
| API down | Stop the server, change the search | Error message with Retry; Retry works after restart | Passed. "We could not load internships. Check your connection and try again." with a Retry button; after restarting the server, Retry showed the cards. |
| Empty result | Search "zzz" | Empty state with a way back | Passed. "No internships match..." with a Clear filters button, which brought back all cards. |
| Client validation | Submit an empty form | Errors next to fields, focus on the first | Passed. Two messages (name, email); focus moved to the name field. |
| Server validation | Skip the browser rules and call the API with bad data | 400 details shown next to fields | Passed. API answered 400 with fields name, email, portfolio_url. The form also maps `error.details` to the fields. |
| Duplicate | Apply twice with the same email (second time in capitals) | 409 message, no second row | Passed. "You have already applied to this internship with this email." |
| Closed role | Try a closed internship | Apply button disabled; API answers 409 | Passed. Button disabled ("Applications closed"); API answered 409 `APPLICATIONS_CLOSED`. |
| Rate limit | Send 6 applications quickly | 429 message | Passed. Over the limit the API answered 429 with `Retry-After`, and the form showed "Too many applications. Try again in 597 seconds." |
| Keyboard | Apply using only the keyboard | Works; focus returns after closing | Passed. Enter opened the dialog with focus inside; Esc closed it; focus went back to the Apply button. |

Also checked: no sideways scrolling at 360 px, "Load more" reaches 24 of 24, and the browser console showed no errors (the Content-Security-Policy blocks nothing the page needs).

## Problems found and fixed
- The apply form must not retry a POST automatically, so `fetchJson` is called with `retries: 0` for submissions (a duplicate would be refused anyway, but a retry could confuse the person). Reads (GET) retry on network errors and 5xx only, never on 4xx.
- Typing fast in the search box could show results in the wrong order. Each request gets a number and answers from older requests are ignored.
- Tabbing out of the search box fired a `change` event that re-drew the cards and dropped keyboard focus (found in Task 1). The same fix is used here.
- The rate limit counts every attempt (including invalid ones). This is deliberate, so it also slows down guessing, but it means five typos in a row use up the limit.

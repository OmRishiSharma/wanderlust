# Testing, security, performance and accessibility

What is checked, where, and what is still open.

## Tests

| Kind | Tool | Where |
|---|---|---|
| Unit: calculations, validators, utilities | `node:test`, Vitest | `server/tests/`, `client/tests/utils.test.js` |
| Components: forms, cards, dialogs, live updates | Vitest, React Testing Library | `client/tests/` |
| API: sign-in, trips and every other module | `node:test` against a running app and a real MongoDB | `server/tests/http-*.test.js` |
| Journeys, accessibility, load budgets | Playwright, axe-core | `e2e/` |

`npm test`, `npm run test:e2e` (build the client first) and `npm run test:coverage`. CI runs lint, a dependency audit, both and the build on every pull request.

The API tests use a small client over `fetch` (`server/tests/helpers/`) instead of Supertest: it does the same job and also keeps cookies and CSRF tokens.

Coverage: the server is at about 95% of lines. Unit tests reach about 30% of client lines; the screens themselves are covered by the browser tests.

## Security

| Item | How |
|---|---|
| No secrets in the frontend | Only public settings reach the browser; secrets are read by the server from the environment |
| Password hashing | PBKDF2 with a salt per user (passport-local-mongoose), lockout after repeated failures |
| Authorization | Checked on the server for every route; trips go through `trips/access.js` |
| Rate limits | Global, plus tighter ones for sign-in, sign-up, reset, AI, uploads, listings, posts, comments, invitations and reports |
| Sessions | HttpOnly, SameSite=Lax, Secure in production; ended by password change, reset, suspension and account deletion |
| Validation | Joi on every write; `$` and dotted keys removed; regular expressions escaped |
| Uploads | Type read from the file's own bytes, size and count limits |
| AI limits | Per traveller and site-wide per day, not reset by deleting an account |
| CSRF, XSS | Token on every write (except anonymous speed counts), strict Content-Security-Policy, escaped output |
| Errors | Server errors show a generic message; details go to the log |

`server/tests/http-security.test.js` holds a test for each weakness found in review.

Accepted for now:

- The server-rendered forms send the CSRF token in the address (`?_csrf=`), so it can appear in access logs. Multipart forms rely on it.
- Rate limits and live connections are kept in memory, so they are per server instance.
- Two receipt uploads at the same moment can pass the 50 MB allowance by one file.
- Comments on a post show the newest 100; there is no paging beyond that.

## Performance

- Screens, maps and the animation engine load when needed. The first download is about 128 kB of compressed JavaScript.
- Images load lazily and at the width needed; built files are cached for a year, the page itself is not.
- Indexes cover the list queries; lists are paged or capped.
- `e2e/quality.spec.js` fails if a main screen on a phone-sized window passes 2.5 s to largest paint, 0.1 layout shift or 230 kB of script. These run on a local server with other sites' photos replaced, so they measure the app, not a real network.
- The built app reports Core Web Vitals from real visits as anonymous daily counts, shown under **Admin → Performance**.

## Accessibility

axe (WCAG 2.2 AA) runs on the screens in the browser tests, including dark mode, and they check 320 px width. `quality.spec.js` covers the skip link, keyboard use of dialogs with focus returning afterwards, and reduced motion. Map pins may overlap, which WCAG allows for maps. No testing with a screen reader has been done by a person.

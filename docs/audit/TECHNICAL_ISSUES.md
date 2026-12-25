# Wanderlust: technical issues (Phase 1)

Severity: **Critical** (act now), **High** (fix before building on it), **Medium**, **Low**.
"Reproduced" means I triggered the behaviour. "Code" means I found it by reading the source.

## Security

### S1. Critical: `main` signs people in with unverified email addresses

- **Where:** `controllers/users.js` on `origin/main`, `firebaseAuth`.
- **Problem:** the account is matched by email without checking `emailVerified`. If your Firebase project allows email and password sign-up, anyone can register there with another person's address and be logged in as that person on Wanderlust.
- **Confidence:** code only. I did not test it against the live site, and did not check which providers your Firebase project allows.
- **Fix:** v1.1 already rejects unverified emails. Ship it (with S2 fixed). Until then, disable the Email/Password provider in the Firebase console.

### S2. High: an account created in advance survives Google sign-in

- **Where:** `controllers/users.js`, `firebaseAuth` (v1.1).
- **Problem:** an attacker signs up with a victim's email and any password. When the victim later uses Google sign-in, they are placed in that same account, and the attacker's password still works.
- **Confidence:** reproduced.
- **Fix:** when linking Google to an account whose email was never verified, replace its password with a random one and end its existing sessions before marking it verified.

### S3. Medium: `main` has a built-in fallback session secret

- **Where:** `config/index.js` on `origin/main`.
- **Problem:** if `SESSION_SECRET` is missing, a value visible in the repository is used, and the startup check never fires.
- **Fix:** confirm `SESSION_SECRET` is set in Vercel. v1.1 removes the fallback.

### S4. Low

- CSRF tokens are sent in form URLs, so they can appear in server logs.
- Repeated wrong passwords lock a real user out (a side effect of lockout).
- Without `BASE_URL`, emailed reset links are built from the request's host header. Set `BASE_URL` in production.
- `npm audit`: 2 moderate advisories, development only.

## Bugs and broken behaviour

### B1. High: 2 server tests fail

| Test | Cause |
|---|---|
| "sorting is stable and correct" | `views/partials/card.ejs` was reformatted, putting `class="card-body"` and `href` on separate lines. The test expects one line |
| "performance markup..." | The card now offers image widths 320-960. The test expects 240-800 |

Cards still render; the tests and the template disagree. Decide which widths are right, then update one side.

### B2. Medium: the rate limiter counts static files

- **Where:** `app.js`. The global limit of 300 requests per minute runs before `express.static`.
- **Effect:** each CSS, script, font and image request counts. People sharing one network can be blocked, and the full browser-test run hit "Too many requests" at 1440 px. That test passed alone.
- **Fix:** move the limiter after static files.

### B3. High: most pasted image links never display

- **Where:** `schemas.js` accepts any http(s) link; the content security policy in `app.js` allows only Unsplash, Cloudinary and Google images.
- **Confidence:** reproduced that the link is saved. The blocking follows from the policy.
- **Fix:** validate the host when saving and say which are allowed, or upload the image to Cloudinary.

### B4. High: deleting a listing erases guests' bookings

- **Where:** `controllers/listings.js`, `destroy`.
- **Effect:** upcoming bookings are deleted with no notice. They disappear from the guest's Trips page.
- **Confidence:** reproduced.
- **Fix:** block deletion while future bookings exist, or cancel them and notify guests.

### B5. Low: the home page promises a calendar that does not exist

`views/pages/home.ejs`: "See live availability on the map and calendar".

### B6. Medium: "exact location" is not actually hidden

- **Where:** `views/listings/show.ejs`, `public/js/listing-show.js`.
- **Problem:** the page says exact coordinates are unlocked after booking, but they are in the page source, the map API and the structured data. Nothing is unlocked after booking.
- **Fix:** send rounded coordinates, or remove the claim.

### B7. Medium: the privacy policy is inaccurate

`views/pages/privacy.ejs` names Google Fonts and OpenStreetMap map tiles. v1.1 hosts its own fonts and uses Esri tiles. It does not mention Google/Firebase sign-in, Resend or the exchange-rate service, and it says a single cookie is used although the currency cookie also exists.

### B8. Low

- "Today" is calculated in UTC, so in India the previous date is accepted until 05:30.
- A booking can be cancelled after the stay has started.

## Performance

| ID | Severity | Issue |
|---|---|---|
| P1 | Medium | Explore page LCP is about 3.2 s on the mobile test |
| P2 | Low | Home page blocking time varied from 110 to 670 ms across runs |
| P3 | Low | Reviews, trips and sitemap load every record |
| P4 | Low | Regex search and `distinct` availability queries will slow down as data grows |
| P5 | Low | CSS and JavaScript are not minified |

## Duplication and maintainability

| Duplicate | Where |
|---|---|
| "Go back to the referring page" | `refererPath` in `middleware/auth.js`, `backPath` in `controllers/users.js` |
| Rate-limiter factory | `routes/listings.js`, `routes/users.js` |
| Fallback image URL | `utils/images.js`, `public/js/main.js` |
| Booking rules | `utils/booking.js`, `public/js/listing-show.js` (intentional mirror) |

- One CSS file of about 1,100 lines.
- No linter or formatter is configured, which is how B1 slipped in.
- `README.md` and `CHANGELOG.md` claim all tests pass; they currently do not.
- The working copy warns about line-ending conversion on many files. A `.gitattributes` file would settle it.

## Console, network, routes, mobile and accessibility

| Check | Result |
|---|---|
| Console errors on tested pages | None in browser tests |
| Broken routes, v1.1 | None found in tested routes |
| Broken routes, live site | `/api/listings/map` returns 404 (older code) |
| Mobile layout | No horizontal scroll at 320-1440 px |
| Accessibility | axe: no violations; Lighthouse: 100. A manual screen-reader pass was not done |

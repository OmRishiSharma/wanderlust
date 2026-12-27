# Wanderlust

A full-stack stay-booking app in the spirit of Airbnb. Guests search, filter, save, book and review stays; hosts list their own places with photo galleries and a map location. Built with **Express 5, MongoDB, EJS and React**. Wanderlust is growing into a travel planning platform: the stays features below are live, and a React client at `/app` is where new modules are built.

> **Live demo:** https://wanderlust-ashy-five.vercel.app &nbsp;·&nbsp; **Demo login:** `demo_guest` / `Wanderlust#123`

| Quality gate (mobile, production build) | Result |
|---|---|
| Lighthouse Performance / Accessibility / Best Practices / SEO | **93-99 / 100 / 100 / 100** |
| axe WCAG 2.2 AA violations (public + logged-in pages, light + dark) | **0** |
| Automated tests | **173 server + 28 client + 56 browser**, all green |

## Screenshots

_Add screenshots to `docs/` and link them here._

| Home | Explore | Listing | Booking |
|---|---|---|---|
| `docs/home.png` | `docs/explore.png` | `docs/listing.png` | `docs/booking.png` |

## Features

- **WanderAI:** plans, budgets, packing lists, comparisons and changes to saved trips using Google Gemini, with a preview before anything is saved. Set `GEMINI_API_KEY` to turn it on; without it a basic rule-based mode is used.
- **Maps and travel tools:** routes with travel times and a suggested visit order, nearby sights, a location picker, weather forecasts and a currency converter. No keys needed; see `.env.example` for the services' usage limits.
- **Budget and expenses:** category budgets, expenses with private receipts, warnings, equal splitting, AI budget suggestions, CSV and PDF reports.
- **Trip planner:** day-by-day itineraries with drag-and-drop, costs against a budget, a map, duplicate, read-only share links and PDF export through the print dialog. It does not depend on AI.
- **Community:** travel posts and blogs with photos, likes, comments, following and public profiles; destination reviews with photos, sight ratings, and reporting with admin moderation.
- **Plan together:** invite people to a trip as editor or viewer, suggest places, vote on activities and split expenses, with changes appearing live.
- **Accounts:** sign up, log in with username *or* email, "Continue with Google" (Firebase), email verification, password reset by emailed one-time link, profile with avatar. Roles: `user`, `admin`. After login you land back where you were (`?next=`, open-redirect safe).
- **Search, filter, sort, paginate:** multi-word and partial-word search, typo-tolerant "did you mean", category chips, price range, **dates + guests (hides stays that are booked)**, four sort orders, 12 per page. Every URL is canonical: bad input is 301-redirected to the normalised URL.
- **Listings:** 1-10 photos with a gallery (grid / swipe carousel / fullscreen lightbox with keyboard navigation), amenities, per-listing currency, host card, owner-only edit/delete.
- **Maps:** listing map and a results map that fetch only the visible area (`bbox` API) with marker clustering. Leaflet and tiles load only when a map is opened.
- **Bookings:** live availability and price in the booking box, atomic double-booking protection (unique night slots), trips page, cancellation by guest or host.
- **Reviews:** only after a completed stay, one per guest, accessible star input, histogram, average recalculated on delete.
- **Favourites** with instant (AJAX) toggle that also works without JavaScript and returns you to the same page after login.
- **Currency switcher** (INR / USD / EUR) with cached live exchange rates and a built-in fallback.
- **Design system:** CSS tokens, light/dark themes without a flash, view transitions, skeleton shimmer, toasts, responsive from 320 px up. Motion is disabled by `prefers-reduced-motion`, and content is always visible without JavaScript.
- **Security:** strict CSP, CSRF on every write, rate limits, account lockout with back-off, session regeneration, hashed one-time tokens, magic-byte image checks, Joi validation, `$`-key sanitising, strict ID validation. No secrets in code.
- **SEO:** https canonicals, `rel=prev/next`, JSON-LD (WebSite + SearchAction, LodgingBusiness with rating/offers, BreadcrumbList), Open Graph/Twitter images, sitemap, robots, noindex on private and faceted pages.

## Tech stack

| Layer | Tools |
|---|---|
| Server | Node 22.22+, Express 5, EJS + ejs-mate |
| Client | React 19, React Router, Vite |
| Database | MongoDB (Atlas or local), Mongoose 9, 2dsphere geo index |
| Auth | Passport (local), passport-local-mongoose, Firebase (Google), express-session + connect-mongo |
| Validation | Joi |
| Uploads | Multer → Cloudinary (or local disk off-Vercel) |
| Maps | Leaflet + markercluster (vendored), Esri tiles, Nominatim geocoding |
| Security / perf | Helmet, express-rate-limit, compression |
| Tests | `node:test`, Vitest, Playwright, axe-core |

See [ARCHITECTURE.md](ARCHITECTURE.md) for routes, data model and request flow, [docs/QUALITY.md](docs/QUALITY.md) for testing, security and performance, [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) for code standards, and [CHANGELOG.md](CHANGELOG.md) for what changed and what is still open.

## Getting started

```bash
npm install
cp .env.example .env      # set MONGO_URL and SESSION_SECRET (see below)
npm run seed              # EMPTY databases only: resets listings, reviews and bookings with demo data
npm run seed:destinations # destination guide only; safe to run on existing data
npm run seed:places       # destinations plus extra stays; only adds what is missing
npm run make-admin -- you@example.com   # give your account the admin role
npm run dev               # pages on http://localhost:8080, React on http://localhost:5173/app/
```

`npm run seed` **wipes listings, reviews and bookings** in the target database. Use `npm run seed:fast` to skip geocoding of new places.

### Environment variables (see [.env.example](.env.example))

| Name | Required | Purpose |
|---|---|---|
| `MONGO_URL` | yes | MongoDB connection string (URL-encode special characters in the password) |
| `SESSION_SECRET` | **yes in production** | Signs session cookies; the app refuses to start in production without it |
| `BASE_URL` | recommended | Public site URL for canonicals, sitemap, emails |
| `CLOUDINARY_*` | for uploads on Vercel | Without it, photo/avatar uploads are disabled on Vercel (read-only filesystem) |
| `RESEND_API_KEY`, `MAIL_FROM` | for email | Password reset / verification. If empty, emails print to the server console |
| `FIREBASE_*` | for Google sign-in | Hidden when not configured |
| `SESSION_SECRET_PREVIOUS` | no | Rotate the secret without logging users out |

### Demo accounts (created by the seed; password `Wanderlust#123`)

`demo_guest` (2 finished stays to review, 1 upcoming trip, 4 favourites) and the hosts `priya.sharma`, `marcus_t`, `elena.rossi`, `sam_okafor`, `hannah.berg`, `diego_m`, `aarav.mehta`, `lucy.ward`. Set `SEED_ADMIN_PASSWORD` to also create an `admin`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `npm start` | Server and client with reload / production server |
| `npm run build:client` | Build the React app into `client/dist` |
| `npm run lint` | ESLint for server, client and tests |
| `npm test` | 173 server and 28 client tests (needs a local MongoDB; creates and drops `wanderlust_test_*` databases) |
| `npm run test:e2e` | 56 Playwright tests (build the client first): axe, responsive (320-1440 px), console errors, user flows. Needs `npx playwright install chromium` once |
| `npm run seed` / `seed:fast` | Reset and load demo data |
| `npm run migrate:images` | One-off: copy each legacy single `image` into the new `images[]` gallery (idempotent) |
| `npm run migrate:slots` | One-off: create night slots for bookings made before atomic booking existed |
| `npm run og-image` | Regenerate `public/og-default.png` |

## Booking model and double-booking protection

A stay is the half-open range `[checkIn, checkOut)` of UTC dates, so one guest can check out the day another checks in; two stays clash when `existing.checkIn < new.checkOut && existing.checkOut > new.checkIn`. That rule is a pure, unit-tested function (`server/src/modules/bookings/booking.rules.js`) mirrored in the browser for instant feedback.

Overlap is prevented **atomically by the database**: each booking claims one `BookingNight` document per night and a unique `(listing, night)` index rejects any collision, even between simultaneous requests (a check-then-insert let 18 of 20 simultaneous requests through in a test). Failed attempts roll back; cancelling frees the nights. No transactions or replica set required.

## Testing and quality gates

* `npm test` covers search/redirect normalisation, pagination, auth (login by email, lockout, reset, session fixation, Firebase linking), reviews (eligibility, XSS, recalculation), bookings (every edge case and a concurrency race), uploads (size, type, count, cascade deletes), currency, SEO/structured data, CSP, rate limits and the migration.
* `npm run test:e2e` drives a real browser: WCAG 2.2 AA via axe in both themes, no horizontal scroll and no console errors at five widths, keyboard focus, lightbox, lazy maps, optimistic favourites, booking and cancellation.
* Lighthouse numbers above were measured on the production build with mobile emulation. To reproduce: `NODE_ENV=production LOCAL_HTTP=1 node server/src/server.js` then `npx lighthouse http://localhost:8080`.

## Deployment

**Vercel** (current; serves the server-rendered pages, not the React app yet, and cannot hold the live connections used by shared trips): set `MONGO_URL`, **`SESSION_SECRET`**, `BASE_URL`, and (for uploads) `CLOUDINARY_*`; allow Vercel's IPs in Atlas *Network Access*. `vercel.json` rewrites everything to `api/index.js` and sets long cache headers for hashed assets.
**Docker:** `docker build -t wanderlust . && docker run -p 8080:8080 --env-file .env wanderlust`
**Render:** use `render.yaml`.

Health check: `GET /healthz`.

## Roadmap

Per the upgrade brief, next up are the Tier 1 features: availability calendar with a payment flow (test mode), host dashboard, trips with receipts, wishlists, map-based search, followed by messaging, notifications, richer reviews, admin panel, PWA and i18n.

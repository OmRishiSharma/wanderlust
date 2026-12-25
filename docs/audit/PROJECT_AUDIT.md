# Wanderlust: project audit (Phase 1)

> This audit describes the code **before** the Phase 2 restructure; file paths have since moved (see [ARCHITECTURE.md](../../ARCHITECTURE.md)). Issues S2, B1 and B2 were fixed in Phase 2.

Audit date: 25 December 2026. Audited: the local working tree on branch `v1.1`, including uncommitted files.

Companion documents: [EXISTING_FEATURES.md](EXISTING_FEATURES.md) · [TECHNICAL_ISSUES.md](TECHNICAL_ISSUES.md) · [IMPROVEMENT_ROADMAP.md](IMPROVEMENT_ROADMAP.md)

## 1. Summary

Wanderlust today is a **stay-booking app** (Airbnb style): listings, search, bookings, reviews, favourites and accounts. It is in good engineering shape and is a sound base for Wanderlust 2.0. It is not yet a trip-planning product: there are no destinations, trips, itineraries, AI, weather, budgets or community features.

Act on these before Phase 2:

1. **Google sign-in on `main` can allow account takeover** (issue S1). `main` appears to be what is deployed.
2. **The v1.1 work is not committed or pushed.** 88 files are changed or new, and `v1.1` does not exist on the remote.
3. **v1.1 has its own account-linking flaw** (issue S2).
4. **Tests are not fully green:** 104 of 106 server tests and 25 of 26 browser tests passed.

## 2. Stack and architecture

| Layer | What is used |
|---|---|
| Frontend | Server-rendered EJS with ejs-mate layouts, hand-written CSS (`public/css/main.css`), vanilla JavaScript. No framework, no build step |
| State | Server session, a currency cookie, theme in `localStorage`. No client state library |
| Backend | Node 20+, Express 5 |
| Database | MongoDB with Mongoose 9 |
| Auth | Passport local, plus Google sign-in through Firebase |
| External services | Cloudinary (uploads), Resend (email), Nominatim (geocoding), Esri (map tiles), open.er-api.com (exchange rates) |
| Deployment | Vercel serverless (`api/index.js`); Dockerfile and `render.yaml` also present |

```
routes/ -> middleware/ -> controllers/ -> services/ + models/ -> views/
```

| Folder | Contents |
|---|---|
| `config/`, `db/`, `auth/` | Environment settings, cached DB connection, Passport |
| `models/` | User, Listing, Review, Booking, BookingNight |
| `controllers/` | listings, reviews, bookings, users |
| `services/` | Booking creation and cancellation only |
| `routes/` | pages, listings, users, api |
| `utils/` | Search, booking rules, uploads, currency, mail, URLs, helpers |
| `views/`, `public/` | Templates and static assets |
| `seeds/`, `tests/`, `e2e/` | Demo data, server tests, browser tests |
| `_legacy/` | Old version of the app, ignored by git |

**API integration:** the app is mostly HTML form posts. JSON is used only for map markers (`GET /api/listings/map`), the favourite toggle and Google sign-in. There is no general REST API.

### Database schema

| Collection | Key fields | Constraints |
|---|---|---|
| users | username, email, role, displayName, bio, avatar, favourites[], emailVerified, token hashes | unique email and username |
| listings | title, description, images[], price, currency, location, country, category, maxGuests, amenities[], geometry, owner, avgRating, reviewCount | 2dsphere index on geometry |
| reviews | rating, comment, author, listing | unique (listing, author) |
| bookings | listing, guest, checkIn, checkOut, guests, nights, pricePerNight, totalPrice, status | |
| bookingnights | listing, night, booking | unique (listing, night), which prevents double booking |

## 3. Baseline

Measured on Windows 11, Node 24.12.0, npm 11.6.2, local MongoDB, seeded demo data.

### Build and tests

| Check | Result |
|---|---|
| Build step | None. The app runs directly from source |
| `npm test` | 104 passed, **2 failed** (issue B1) |
| `npm run test:e2e` | 25 passed, **1 failed**; the failed test passed when run alone (issue B2) |
| Coverage (server tests) | Lines 92.98%, branches 82.61%, functions 90.73% |
| CI | A GitHub Actions workflow exists. It runs on pushes to `main` and on pull requests. I did not check its run history |

Coverage covers files the tests load. Browser JavaScript in `public/js` is not measured.

### Lighthouse (local production build, mobile emulation, version 13.9.1)

| Page | Performance | Accessibility | Best practices | SEO | LCP |
|---|---|---|---|---|---|
| Home | 82, 93, 94, 99 (4 runs) | 100 | 100 | 100 | 1.0-1.2 s |
| Explore | 91, 93 (2 of 4 runs; the other 2 failed to record) | 100 | 100 | 100 | 3.1-3.2 s |
| Listing detail | 99 (1 run) | 100 | 100 | 100 | 2.2 s |
| Login | 94 (1 run) | 100 | 100 | 66 (intended: `noindex`) | 0.9 s |

Home's performance score moves with total blocking time, and Lighthouse warned that this machine's CPU is slower than it expects. Explore's LCP of about 3 s is the clearest performance target.

### Dependencies

20 runtime and 4 development dependencies. `npm audit` reports 2 moderate advisories, both from `minimatch` under `nodemon`, which is used only in development. Eight packages have newer versions; `ejs` (5 to 7) and `helmet` (8 to 9) are major upgrades.

### Deployment behaviour

Checked with read-only requests to `https://wanderlust-ashy-five.vercel.app`:

| Request | Result |
|---|---|
| `/healthz`, `/`, `/listings`, `/sitemap.xml`, `/css/main.css` | 200 |
| `/api/listings/map` | **404** (the route exists in v1.1) |
| Security headers | Loads Google Fonts and allows inline event handlers; v1.1 does neither |
| First request to `/healthz` | 4.2 s, probably a cold start |

From these differences I infer the live site runs the older `main` code. I did not check the Vercel dashboard.

## 4. Strengths

- Clear separation of routes, controllers, models and utilities.
- Double booking is prevented by a database index, with a concurrency test.
- Good security basics in v1.1: CSP, CSRF tokens, rate limits, Joi validation, image content checks, hashed one-time tokens.
- Accessibility tests (axe, WCAG 2.2 AA) pass in light and dark themes, and Lighthouse accessibility is 100.
- No horizontal scroll at 320, 375, 768, 1024 or 1440 px.
- `.env` has no commits in git history.
- Few dependencies and high test coverage, which makes restructuring safer.

## 5. Weaknesses

- The domain model is about renting property, not planning travel.
- Server-rendered pages will struggle with drag-and-drop itineraries, streaming AI chat and live collaboration.
- Business logic sits mostly in controllers; only bookings have a service layer.
- All styling is in one large CSS file.
- Listing reviews, trips and the sitemap are not paginated.
- Search uses regular expressions, which cannot use an index for partial matches.
- Rate-limit counters are per server instance, so they are weak on serverless.

## 6. What was not checked

- Real Google sign-in, real email delivery and real Cloudinary uploads (tests stub or skip them).
- Your Atlas database and its data. All runs used throwaway local databases.
- Firebase console settings and Vercel environment variables.
- Visual design review by eye. Layout was checked only by automated tests.
- Load testing and a manual screen-reader pass.

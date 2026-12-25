# Architecture

Wanderlust is a **modular monolith**: one Express application and one MongoDB database, split by feature. A React client is being introduced beside the server-rendered pages and will replace them one module at a time.

```
Browser ─┬─ server-rendered pages (stays, bookings, accounts) ──┐
         └─ React client at /app ── JSON ── /api/v1 ────────────┤
                                                                ▼
                        routes → controllers → services → models → MongoDB
                                                  │
                                                  └→ services/ (storage, mail, geocoding, currency)
```

## Repository layout

```
server/                 Express app (npm workspace "wanderlust-server")
  src/
    app.js              middleware and router wiring (no listen)
    server.js           local / Docker entry point
    client.js           serves the built React app at /app
    api/v1.js           mounts each module's JSON router
    config/             every environment variable is read here
    db/                 one cached MongoDB connection
    middleware/         auth, csrf, validate, rate limits, errors
    modules/            one folder per feature (below)
    services/           shared integrations: storage, mailer, geocode, currency
    utils/              small pure helpers
    views/              EJS templates
  public/               assets for the EJS pages
  seeds/  scripts/  tests/
client/                 React + Vite (npm workspace "wanderlust-client")
  src/
    pages/  layouts/  routes/
    features/           one folder per feature
    components/         common, layout, navigation, ui
    services/           apiClient.js, the only place that calls fetch
    hooks/  constants/  styles/  store/  utils/  assets/
  tests/
api/index.js            Vercel serverless entry point
e2e/                    browser tests for the whole application
docs/                   audit and contributor guide
```

## Modules

| Module | State | Contents |
|---|---|---|
| auth | Live | pages, JSON API, service, validation, Passport, Firebase, tokens |
| users | Live | user model, profile, favourites, currency |
| listings | Live | stays: model, search, service, SEO data, map API |
| bookings | Live | models, date rules, service |
| reviews | Live | model, service, ownership guard |
| tools | Live | routing, weather, nearby sights, place search, rates API |
| web | Live | privacy, terms, health, robots, sitemap |
| vitals | Live | anonymous Core Web Vitals counts and their admin summary |
| destinations | Model, service, JSON API | ratings are aggregated from stay reviews by country |
| account, admin | Service, JSON API | account acts only on the signed-in user; admin routes require the role |
| trips | Live | JSON API, service, validation; owns trips and their itinerary days |
| itinerary | Model | itinerary days, written only through the trips service |
| expenses | Live | budgets, expenses, receipts, splitting, CSV report, suggestions |
| community | Live | posts, comments, likes, follows, public profiles, reports |
| ai | Live | conversations, Gemini client, reply schema, versioned prompts, limits and usage, basic mode |

A module uses these file names, adding only what it needs:

| File | Responsibility |
|---|---|
| `x.routes.js` | URLs and middleware order (HTML) |
| `x.api.js` | URLs for JSON |
| `x.controller.js` | read the request, call a service, send the response |
| `x.service.js` | rules and database work; never sees `req` or `res` |
| `x.validation.js` | Joi schemas and their middleware |
| `x.model.js` | Mongoose schema |
| `x.guards.js` | ownership checks |

## Maps and travel tools

browser → `/api/v1/tools` (rate limit, Joi) → `modules/tools` → `services/external.js` (timeout, cache, one request a second where asked) → FOSSGIS, Open-Meteo, Wikipedia, Nominatim. Exchange rates stay in `services/currency.js`. Only map images are fetched by the browser. The cache is in memory, so each server instance has its own.

## Budget and expenses

`modules/expenses`: every call first loads the trip as the signed-in user's own. Sums, warnings and splitting are pure functions in `summary.js`. Category budgets and the people who share costs sit on the Trip. Receipt files are documents in MongoDB (`Receipt`), not public uploads.

## Shared trips

`trips/access.js` is the single permission check: `viewer` < `editor` < `owner`. People who are not on a trip get 404, a role that is too low gets 403. Invitations must be accepted before anyone is added.

`realtime.js` runs Socket.IO on the same server and session. A socket may only join a trip its user is on, from the same origin, and is removed from the room when the user is. It sends just `trip:changed`; the client then reads the data again through the API, so permissions are enforced in one place. Without a socket the client polls shared trips every 20 seconds. With more than one server instance this needs a Socket.IO adapter.

## WanderAI

browser → `/api/v1/ai` (session, CSRF, rate limit, Joi) → context (preferences, catalogue, the chosen trip without notes) → Gemini → schema validation → stored proposal → **Save / Apply by the traveller** → trips service.

The model has no database access and no tools. It cannot choose which record is read or written: the trip comes from the request and is looked up as the signed-in user's own.

## Data model

| Model | Key points |
|---|---|
| User | username or email login, role, profile, favourites |
| Listing | stay with gallery, price, amenities, map point, owner |
| Review | one per (listing, author) |
| Booking, BookingNight | unique (listing, night) makes double booking impossible |
| Destination | unique slug, map point, tags, best months, average daily cost |
| Trip | owner, destinations, dates, budget, visibility, collaborators (viewer or editor) |
| ItineraryDay | one per (trip, date), with ordered activities |
| Expense | trip, amount, currency and value in trip currency, category, method, payer and split (names on the trip) |
| Receipt | one private file per expense |
| Post | travel post or blog with photos and a like count |
| Comment, Like, Follow, Report | community interactions; one like and one follow per pair |
| AttractionRating | one per traveller and sight |
| TripInvitation, TripSuggestion, TripVote | joining, suggested places and votes on a shared trip |


## JSON API (`/api/v1`)

| Method and path | Purpose |
|---|---|
| `GET /health` | server and database state |
| `/trips`, `/trips/:id` | the signed-in user's trips: list, create, read, update, delete |
| `/trips/:id/{duplicate,share,days,activities}` | copy, share link, day titles, activities and their order |
| `GET /shared/:token` | public read-only itinerary without private details |
| `/ai/conversations`, `.../messages` | WanderAI chats; `.../save` and `.../apply` act on a proposal |
| `GET /ai/status`, `GET /admin/ai-usage` | remaining requests; usage by day |
| `/tools/{weather,route,nearby,rates,currencies}`, `/tools/places` | travel information; place search needs a session |
| `GET /trips/:id/days/:dayId/route`, `PUT .../order` | a day's route and suggested order; apply an order |
| `/trips/:id/{budget,people,expenses}`, `.../receipt`, `expenses.csv` | budget screen, expenses, receipts, report |
| `/community/posts`, `.../like`, `.../comments` | posts, blogs, likes and comments |
| `/community/travellers/:username`, `.../follow`, `POST /community/reports` | public profiles, following, reporting |
| `/invitations`, `/trips/:id/{members,invitations,suggestions,votes}` | shared trips |
| `/destinations/:slug/reviews`, `.../attractions/rating` | reviews with photos, sight ratings |
| `GET /admin/reports`, `POST /admin/reports/:id` | moderation |
| `GET /csrf` | token for the `x-csrf-token` header |
| `GET /auth/me` | current user, or `null` |
| `POST /auth/register`, `/auth/login`, `/auth/logout` | return `{ user, csrfToken }` |

Every error has one shape:

```json
{ "error": { "code": "bad_request", "message": "…", "details": [{ "field": "email", "message": "…" }] } }
```

Codes: `bad_request`, `unauthenticated`, `forbidden`, `not_found`, `conflict`, `payload_too_large`, `rate_limited`, `internal_error`.

The older `GET /api/listings/map`, the favourite toggle and `POST /auth/firebase` keep their original `{ "error": "message" }` shape because the EJS pages depend on it.

## Authentication

Sessions live in MongoDB; the cookie is `httpOnly` and `sameSite=lax`. The React client uses the same session, so it needs no token storage in the browser. Every non-GET request needs the CSRF token. Logging in or out issues a new one, which `apiClient.js` picks up.

Google sign-in links to an account only when Google reports the email as verified. If that account had never verified its email, its password is replaced and its sessions are ended.

## Request flow

```
helmet → compression → static files and /app → rate limit → body parsers → sanitize
→ session → passport → locals → currency → CSRF → routers → 404 → error handler
```

## Development and production

| | React client | API and pages |
|---|---|---|
| Development | Vite on :5173 | Express on :8080; Vite forwards everything outside `/app` |
| Docker, Render | built to `client/dist`, served by Express at `/app` | Express |
| Vercel | **not built yet** (`buildCommand` is empty) | `api/index.js`; static files from `server/public` |

Turn the client on for Vercel when its first page replaces an EJS page.

## Decisions

| Decision | Reason |
|---|---|
| Modular monolith | one developer, one deployment; modules can be split later |
| React beside EJS | working, tested features stay live during the move |
| JavaScript, not TypeScript | matches the existing code |
| No state library | React context covers the current needs |
| Session cookies, not JWT | already tested; nothing sensitive in browser storage |
| Stays and bookings kept | they work; new modules are built beside them |

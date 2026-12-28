# Changelog

## Home slideshow and interface fixes

- The home banner is a four-slide show; photo and title change every 2 seconds, and clicking a dot keeps that slide.
- WanderAI has a tidier workspace on desktop and fits small phone screens.
- Password boxes have a show/hide button.
- Fixed: the footer lost its name on phones, and the large logo on the log in and sign up pages was unstyled.

## One home page

- `/` now opens the React home page; the old stays home page is removed (stays search stays at `/listings`).
- One header and footer for the whole site, styled by `server/public/css/shell.css`.
- Account menu with "My trip plans" and "My bookings".

## v2.0.0 (in progress): more places

- 32 more destinations (50 in total) and 31 more sample stays.
- `npm run seed:places` adds missing destinations and stays to an existing database without changing or removing anything.
- New destination photos come from Wikimedia Commons and show their credit on the destination page.
- Fixed: new sample stays showed unrelated photos; they now show the place they are in.
- Fixed: error screens without a main heading, pagination buttons wrapping onto two lines, and a console error when speed reports hit their limit.

## v2.0.0 (in progress): Phase 11, testing, security and performance

- Fixed: a signed-in user could crash the server through the live connection.
- Fixed: an old sign-in could carry over to a new account that reused a deleted account's username. Everyone is asked to sign in once again after this update.
- Fixed: a redirect to another site through `?next=`; deleting an account resetting the site's AI limit; a host deleting a listing with upcoming bookings; Google sign-up creating usernames differing only in capitals; the same person listed twice in an expense split.
- Fixed: logging out from a protected page could show a login form that led back to that page.
- Added rate limits for listing and profile changes, a cap of 50 listings per host, and queued geocoding.
- Live connections close at logout, password change and suspension.
- No session is stored for requests that do not need one.
- Smaller first download, less layout shift while loading, and new database indexes.
- Core Web Vitals monitoring for admins.
- Component, security, keyboard and load-budget tests. See [docs/QUALITY.md](docs/QUALITY.md).
- `nodemon` replaced with Node's own watch mode; `npm audit` is clean.

## v2.0.0 (in progress): Phase 10, community and shared trips

- Community: travel posts and blogs with up to six photos, likes, comments, following, a "Following" feed and public traveller profiles. Anyone can read; writing needs an account.
- Reviews: photos on destination reviews, editing your own review, and star ratings for individual sights.
- Reporting of posts, comments and reviews, with a Reports tab for administrators (keep or remove).
- Shared trips: invite people by username as editor or viewer; they accept or decline. Editors change the plan and expenses, viewers read, suggest places and vote. Only the owner can edit trip details, share a public link, delete the trip or manage people.
- Live updates with Socket.IO. Where a live connection is unavailable (serverless hosting), a shared trip is checked every 20 seconds.
- People you invite see everything on the trip, including notes, costs, expenses and receipts. The invite form and privacy policy say so.
- Two people changing the same thing at once now get a clear "reload and try again" message.
- Deleting an account also removes its posts, comments, likes, follows, ratings, votes and review photos.
- API under `/api/v1`: `community`, `invitations`, `trips/:id/{members,invitations,suggestions,votes}`, review editing and attraction ratings, `admin/reports`.

## v2.0.0 (in progress): Phase 9, budget and expenses

- A budget page for every trip: total budget and six categories (transport, accommodation, food, activities, shopping, miscellaneous).
- Expenses with category, payment date, method, notes, currency and a receipt (photo or PDF up to 3 MB, 50 MB per account). Receipts are stored privately in the database and only the trip's owner can open them.
- Overview: spent, remaining, share of budget used, per traveller, by category and by day, with warnings for over or nearly over budget and for spending too fast during the trip.
- Equal splitting between named people, with who should pay whom.
- Budget suggestions from WanderAI, or from the destination guide without it. Nothing is saved until you save it.
- CSV report (protected against spreadsheet formulas) and a print layout for PDF.
- A foreign amount keeps the exchange rate of the day it was recorded.
- API under `/api/v1/trips/:id`: `budget`, `budget/recommend`, `people`, `expenses`, `expenses/:id/receipt`, `expenses.csv`.

## v2.0.0 (in progress): Phase 8, maps and smart tools

- Maps: destinations on a map in Explore, attraction and nearby-place markers, a location picker (search by name or click) for activities, and route lines.
- Routes by car, foot or bicycle: distance and travel time between a day's activities, a suggested visit order you can apply, and a route between destinations. Times come from a routing service, without traffic.
- Nearby sight search (from Wikipedia) on destination pages and trips; add a result straight to a day. Restaurants and hotels are not included.
- Weather: current conditions, forecast up to 16 days, rain probability and advice, on destinations, trips and the new Tools page.
- Currency: converter between any currencies with the date the rates were published; destination pages convert into the local currency.
- Fixed: map markers are now announced by name; the privacy policy lists the services actually used.
- API: `/api/v1/tools`, `GET /trips/:id/days/:dayId/route`, `PUT /trips/:id/days/:dayId/order`.

## v2.0.0 (in progress): Phase 7, WanderAI

- A workspace with conversation history, suggested prompts, typing indicator, preview panel and saving a plan as a trip.
- Destination suggestions, day-wise trip plans, budget estimates, packing lists, travel questions, changes to saved trips and destination comparisons.
- Google Gemini with JSON-schema output, validated again on the server. The model only proposes: nothing is saved or changed until you press Save or Apply, and a suggestion made before you edited those days is refused.
- Limits per traveller and for the whole site, rate limiting, timeouts, retries, prompt versioning, and usage figures for admins.
- Without `GEMINI_API_KEY`, or when the provider fails, a basic rule-based mode answers from the destination guide and says so.
- WanderAI now needs an account. The privacy policy describes what is sent to Google.
- Fixed: signing up after being asked to log in now returns you to the page you wanted.

## v2.0.0 (in progress): Phase 6, trips and itineraries

- Create a trip with name, destination, dates, travellers, budget, preferences and description; one itinerary day per date, up to 30 days.
- Add, edit and delete activities with type, start time, duration, cost, notes, place and coordinates. Pick a sight from the destination guide to fill its location.
- Drag activities to reorder them or move them between days; arrow buttons and a day picker do the same from a keyboard or phone.
- Automatic totals per day, per trip and per traveller against the budget, and a warning when timed activities overlap.
- Duplicate a trip; share a read-only link (no notes, costs, budget or name) and stop sharing; export a PDF through the browser's print dialog.
- Trips appear on the dashboard. The old "Upcoming trips" panel there is now "Upcoming stays".
- Works without the AI planner. No AI is involved anywhere in trip management.
- Shortening a trip past planned activities asks before deleting them. Limits: 200 trips per account, 30 activities per day.
- API: `/api/v1/trips` and `GET /api/v1/shared/:token`.

## v2.0.0 (in progress): Phase 5, destination discovery

- Search with autocomplete; filters for category, country, daily budget, rating and season or month; six sort orders; 12 results a page. All of it lives in the URL.
- Destination pages gained travel tips, an expense breakdown with trip length, nearby places with distances, a map switch and traveller reviews.
- Save or remove a destination from any card.
- Reviews: one per person per destination; the author or an admin can delete. Destination ratings now come from these (previously from stay reviews in the same country).
- Model: added `city`, `travelTips`, `expenses`, `nearby`. Spec names map to existing fields: categories = `tags`, averageRating = `avgRating`, estimatedCost = `avgDailyCost`, bestSeason = `bestMonths`, coordinates = `geometry`.
- API: `GET /api/v1/destinations/suggest`, `POST` and `DELETE` `/api/v1/destinations/:slug/reviews`. The list is now paged (12 by default).
- Run `npm run seed:destinations` to add the new details to existing destinations; it fills only missing fields.

## v2.0.0 (in progress): Phase 4, accounts

- React screens for forgot password, reset, email verification, profile and preferences, account settings and administration.
- Profile: photo, personal details, travel style, interests, pace, budget, currency and preferred destinations. Preferences drive "Picked for you" on the dashboard and the planner's starting pace.
- Settings: change email (re-verification, notice to the old address), change password, sign out other devices, delete account. Deletion is refused while the account hosts stays or has upcoming bookings.
- "Keep me signed in" on login.
- Roles: guest, user and admin, enforced on the server. Admins manage users (role, suspend, delete), destinations, stays and reviews. Make the first admin with `npm run make-admin -- <email>`.
- Sessions now carry a version number, so a password change, reset or suspension ends older sessions with any session store.
- `npm run seed:destinations` now only adds missing destinations, so admin edits are kept.
- Accounts that used Google sign-in before this change count as having a password; use "Forgot password" to set one.

## v2.0.0 (in progress): Phase 3, UI/UX redesign

- New design system for the React app: ink-teal, coral and sand palette in light and dark, Fraunces and Plus Jakarta Sans, spacing, radius and shadow tokens, buttons, fields, cards, modal, toasts, skeletons, responsive navigation.
- New screens at `/app`: home, explore, destination guide, dashboard and the WanderAI planner.
- **WanderAI is a preview.** It arranges a destination's listed highlights into days by rule; no AI model is connected until Phase 7.
- "Trending places" is an editorial order, not measured popularity. Daily costs are rough estimates. Destination ratings and reviews come from real reviews of stays in the same country.
- API: `GET /api/v1/destinations`, `GET /api/v1/destinations/:slug`, `POST /api/v1/destinations/:slug/save`, `GET /api/v1/me/dashboard`.
- 18 destinations, added with `npm run seed:destinations` (adds or updates only; deletes nothing).
- Server-rendered pages use the same palette and link to the new screens when the client is built.

## v2.0.0 (in progress): Phase 2, restructure

* Backend moved to `server/` and split into feature modules; business logic moved out of controllers into services.
* New React client in `client/` (served at `/app`) with sign up, log in, log out and a protected dashboard.
* New JSON API under `/api/v1` with one error shape.
* Data models for destinations, trips, itinerary days, expenses and posts (no screens yet).
* ESLint, Prettier, EditorConfig, npm workspaces; CI now lints and builds the client.
* **Security:** Google sign-in replaces the password and ends the sessions of an account that had never verified its email.
* **Fixed:** static files no longer count towards the rate limit; the two failing tests.
* **Requires Node 22.22 or newer.**

## v1.1.0: audit fixes, security and performance (branch `v1.1`)

Everything below has an automated test (106 server tests, 27 browser tests) unless marked otherwise.
Brief item numbers refer to "Wanderlust: Upgrade Brief", section 1.

### Fixed (brief §1)
* **#1 http:// URLs**: `trust proxy` + `BASE_URL`; canonical, `og:url`, sitemap `<loc>`s and robots `Sitemap:` are now https.
* **#2 Pagination a11y**: visible "Previous/Next" text, `aria-label`, `rel=prev/next`, `aria-current`, disabled ends, `<link rel="prev|next">`.
* **#3-#5 Query hygiene**: invalid `page`, unknown `category`/`sort`, negative/non-numeric prices and `min > max` are **301-redirected to the normalised URL** (min/max swapped). Canonical keeps the page number.
* **#6 Search**: multi-word, partial-word and category matching; on zero results a typo-tolerant **"Did you mean"**, popular stays and category links. (No Atlas Search needed; see "Not done".)
* **#7 OG/Twitter images** on every page (branded 1200x630 default, per-listing photo on detail pages).
* **#8 Structured data**: `WebSite`+`SearchAction`, `LodgingBusiness` (`aggregateRating`, `offers`, geo, amenities), `BreadcrumbList`.
* **#9 Private pages**: `X-Robots-Tag: noindex`, 302 to `/login?next=…`, login returns you there; `next` is validated (no open redirects).
* **#10 Hero search** now has dates + guests; they filter by real availability and pre-fill the booking box.
* **#11 Gallery**: 1-10 photos per listing; grid (desktop), swipe carousel (mobile), fullscreen lightbox with keyboard navigation; **migration** `npm run migrate:images` (idempotent; legacy listings keep working without it).
* **#12 Scroll-reveal** no longer hides content: visible by default, only below-the-fold blocks animate, 3 s fail-safe, hero never animated, respects reduced motion.
* **#13 Currency**: per-listing base currency + INR/USD/EUR switcher with cached live rates and fallback; realistic prices.
* **#14 Seeder** rewritten: 8 hosts and 13 guests with names/bios/join dates, 37 stays (incl. 8 in India), amenities, multi-photo galleries, 100+ unique reviews with varied ratings/dates, each backed by a completed stay.
* **#15 Auth**: log in with username **or** email (case-insensitive), password reset by emailed single-use hashed token (1 h), optional email verification.
* **#16 Avatars**: upload (Cloudinary/disk) with coloured-initials fallback, profile page.
* **#17 "New" badge** now means "no reviews yet" (documented in the card tooltip); detail page says "No reviews yet".
* **#18 Images**: `srcset`/`sizes`, WebP/AVIF via `auto=format`, explicit dimensions, only the first card eager, hero `fetchpriority=high`.
* **#19 Leaflet** (JS, CSS, tiles) loads only when a map is opened. Esri attribution included.
* **#20 Map API**: `/api/listings/map?bbox=…` returns only visible markers (2dsphere index), clustered with `leaflet.markercluster`.
* **#21 Delivery**: content-hashed asset URLs with 1-year immutable caching, self-hosted subset fonts, compression, Vercel cache headers.
* **#22 Vercel**: cached Mongo connection, session store reuses it, 503 page when the DB is unreachable, uploads degrade gracefully without Cloudinary.

### Security (brief §2)
* **Removed the hard-coded session-secret fallback.** Production now refuses to start without `SESSION_SECRET`; `SESSION_SECRET_PREVIOUS` supports rotation.
* **Firebase sign-in no longer trusts unverified emails** (it could previously log someone into another user's account).
* CSP tightened: no inline event handlers (`script-src-attr 'none'`), Google Fonts removed. `Referrer-Policy: same-origin`.
* Account lockout with exponential back-off; rate limits on login, signup, password reset, verification, reviews and bookings.
* `$`-key sanitising, strict ObjectId validation on every route, magic-byte image checks, upload count/size limits, 5xx errors never leak internals.

### Behaviour changes to know about
* **Reviews require a completed stay** (confirmed booking whose check-out date has passed).
* Edit form no longer pre-fills an image URL; the gallery editor handles remove/cover/add.
* Booking pages show prices in the visitor's chosen currency; trips show each booking in its own currency.
* Colour tokens: text-bearing coral uses darker AA-safe variants (`--btn-bg`, `--accent-text`); the bright brand coral is reserved for decoration.

### Quality gates (measured locally, production build, mobile emulation, throttled)
* axe (WCAG 2.2 AA): **0 violations** on all public and logged-in pages, light and dark.
* Lighthouse: Performance 93-99, Accessibility 100, Best Practices 100, SEO 100 (login 66 by design: `noindex`).
* No horizontal scroll and no console errors at 320 / 375 / 768 / 1024 / 1440 px.

### Not done in this phase (still open)
* §3 features (calendar, payments, host dashboard, wishlists, messaging, i18n, PWA, admin panel, AI): **not started**; the brief orders them after v1.1.
* §6 tooling: ESLint/Prettier/Husky, pino, Sentry, Lighthouse-in-CI. A GitHub Actions workflow for tests exists but has **not been run**.
* CSS/JS are served unminified (≈15 KB gzipped CSS); a build step would save a few KB.
* In-memory rate-limit counters are per serverless instance; use a shared store (e.g. Upstash Redis) for hard guarantees on Vercel.
* Text search is regex-based; at larger scale move to MongoDB Atlas Search with fuzzy matching.
* Lighthouse was not run against the live Vercel URL.

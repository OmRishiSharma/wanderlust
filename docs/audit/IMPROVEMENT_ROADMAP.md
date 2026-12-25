# Wanderlust: improvement roadmap (Phase 1)

Issue numbers refer to [TECHNICAL_ISSUES.md](TECHNICAL_ISSUES.md).

## Step 0: stabilise before Phase 2

| # | Task | Issues |
|---|---|---|
| 1 | Commit the v1.1 work and push the branch | |
| 2 | Disable Firebase Email/Password sign-up, or confirm it is already off; confirm `SESSION_SECRET` in Vercel | S1, S3 |
| 3 | Fix Google account linking, with a test | S2 |
| 4 | Make all tests pass; move the rate limiter after static files | B1, B2 |
| 5 | Fix listing deletion and image links | B4, B3 |
| 6 | Merge to `main`, deploy, check the live site | S1 |

**Done when:** all tests pass, the live site runs v1.1, and there is a tag (for example `v1.1.0`) to return to.

## Keep, rework, remove

| Keep and reuse | Rework | Remove or park |
|---|---|---|
| Express 5, MongoDB, Mongoose | Listing model ideas into a Destination model | `script.js`, unused helpers |
| Authentication, sessions, security middleware | UI and navigation | `_legacy/` (after a backup) |
| Search, filter, pagination utilities | Profile into profile plus preferences and dashboard | One-off migrations (once run) |
| Maps, geocoding, currency, uploads, mail | Reviews, so they can attach to destinations | Host and booking screens, if you choose so |
| Test harness, accessibility tests, CI | Privacy and Terms | |

## Decisions needed from you

### 1. What happens to stays and bookings?

**Recommendation:** park them. Keep the code and tests, remove "Become a host" from the main navigation, and build destinations and trips beside them. Later, a trip can include a saved stay. This keeps working, tested features without letting them steer the new design.

Also note the name clash: today's `/trips` page means bookings. In 2.0 "Trips" should mean travel plans, so bookings move under it or are renamed.

### 2. Which frontend?

| Option | For | Against |
|---|---|---|
| A. Keep EJS and vanilla JS | Least work, already fast | Itinerary editing, AI chat and collaboration become hard to maintain |
| **B. Express API plus React (Vite)** | Reuses the backend; suits interactive screens; strong portfolio value | Every page is rebuilt; public pages need a plan for SEO |
| C. Next.js | React with server rendering | Largest rewrite, much of the backend moves |

**Recommendation: B.** Move one module at a time, keeping EJS pages running until each replacement is ready. If you want the shortest path to a finished project, choose A.

## Phase plan adjusted to this codebase

| Phase | Starting point | Main work | Done when |
|---|---|---|---|
| 1. Audit | | These four documents | You have reviewed them and made the two decisions |
| 2. Architecture | Controllers with little service layer | Module folders, REST API, data models for Destination, Trip, ItineraryDay, Activity, Expense, Post; linter and formatter | Existing tests pass on the new structure |
| 3. UI/UX system | CSS tokens and themes exist | Tokens, components, page layouts, navigation | Core components built and accessible |
| 4. Auth and profiles | **Mostly built** | Preferences, dashboard, account deletion | Preferences saved and used |
| 5. Discovery | Search utilities exist | Destination data, search, filters, recommendations | Users can find and save destinations |
| 6. Trips and itineraries | New | Trip and day planner | Create, edit, reorder and save a trip |
| 7. WanderAI | New | AI itinerary generation saved into trips; usage limits and cost cap | A generated plan can be edited like a manual one |
| 8. Maps and tools | Maps and currency exist | Weather, routes on the trip map | Weather and map show for a trip |
| 9. Budget | Currency conversion exists | Budgets, expenses, summaries | Totals are correct across currencies |
| 10. Community | Reviews exist | Blogs, shared itineraries, collaboration, moderation | Two users can share a trip with permissions |
| 11. Testing | Strong suite exists | Fill gaps, performance (P1), security review | Tests pass in CI |
| 12. Deployment | Vercel set up | Production settings, monitoring, portfolio write-up | Live, documented, demo account works |

## Risks

| Risk | Mitigation |
|---|---|
| The 2.0 scope is large | Deliver one module at a time, keeping `main` deployable |
| Vercel functions are limited to 15 s in `vercel.json`; AI generation can be slower | Stream responses or raise the limit; decide in Phase 2 |
| AI, weather and places APIs cost money or have limits | Choose providers in Phase 2; cache and rate limit |
| Destination content has to come from somewhere | Pick a data source and check its licence before Phase 5 |
| Live collaboration does not suit serverless | Start with refresh-based sharing |

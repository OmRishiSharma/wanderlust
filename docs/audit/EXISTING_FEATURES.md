# Wanderlust: feature inventory (Phase 1)

Status refers to the local `v1.1` branch, not the live site.

- **Working:** behaves as intended. Retain and improve.
- **Incomplete:** partly built. Complete.
- **Broken:** does not function correctly. Fix.
- **Unnecessary:** adds no value. Consider removing.

"Tests" means automated tests exercise it. Features that need an outside service are marked, because those services were not contacted.

The last column says what the feature becomes in Wanderlust 2.0. These are recommendations for you to confirm.

## Accounts

| Feature | Status | Evidence | 2.0 |
|---|---|---|---|
| Sign up, log in (username or email), log out | Working | Tests | Keep |
| Login lockout and rate limits | Working | Tests | Keep |
| Password reset by emailed link; signs out old sessions | Working | Tests; sign-out reproduced by hand. Real email not sent | Keep |
| Email verification | Working | Tests. Real email not sent | Keep |
| Google sign-in | **Broken** (security, S2) | Takeover path reproduced with a stubbed Google check | Fix, keep |
| Profile: name, bio, avatar | Working | Tests. Cloudinary not contacted | Extend with preferences |
| Roles (user, admin) | Incomplete | Admin can edit and delete, but has no admin screens | Keep |
| Dashboard | Incomplete | Only separate Trips, Favourites and Profile pages | Build |
| Delete own account | Incomplete | Not built | Build |

## Discovery

| Feature | Status | Evidence | 2.0 |
|---|---|---|---|
| Home page: search, categories, top rated, newest | Working | Tests | Redesign around destinations |
| Search, filters, sorting, pagination, clean URLs | Working | Tests (one stale sort assertion, B1) | Reuse for destinations |
| "Did you mean" suggestions | Working | Tests | Reuse |
| Availability filter by dates and guests | Working | Tests | Stays only |
| Map view with clustering | Working | Tests | Reuse |
| Favourites | Working | Tests | Becomes "saved destinations" |
| Personal recommendations | Incomplete | Only "highest rated"; nothing personal | Build |

## Stays and bookings

| Feature | Status | Evidence | 2.0 |
|---|---|---|---|
| Listing page: gallery, lightbox, host, amenities | Working | Tests | Reuse the gallery and layout |
| Create, edit, delete listings; photo upload | Working | Tests. Cloudinary not contacted | Your decision (see roadmap) |
| Paste an image link | **Broken** for most hosts (B3) | Reproduced: link saved, then blocked by the security policy | Fix |
| Booking with double-booking protection | Working | Tests, including concurrency | Your decision |
| Trips page and cancellation | Working | Tests | Name is reused by Trip Management |
| Deleting a listing with future bookings | **Broken** (B4) | Reproduced: guest bookings vanish | Fix |
| Reviews after a completed stay | Working | Tests | Reuse for destinations |
| Payments | Incomplete | Not built; the page says it is a demo | Out of scope |
| Availability calendar | Incomplete | Home page mentions one; only date inputs exist (B5) | Build or reword |

## Tools and platform

| Feature | Status | Evidence | 2.0 |
|---|---|---|---|
| Currency switcher (INR, USD, EUR) | Working | Tests; live rate fetch not tested | Extend for budgets |
| Listing location map | Working, but see B6 | Tests | Reuse |
| Light and dark themes, toasts, confirm dialog | Working | Tests | Carry into the design system |
| SEO: sitemap, robots, structured data, social images | Working | Tests | Adapt |
| Privacy and Terms pages | **Broken** content (B7) | Privacy page describes services that are not used | Rewrite |
| Health check | Working | Tests and live request | Keep |
| Demo data seeder and migrations | Working | Seeder ran in browser tests | Replace for new models |

## Unnecessary

| Item | Why |
|---|---|
| `public/js/script.js` | No template loads it |
| `_legacy/` | Old copy of the app, ignored by git. Keep a backup elsewhere if you want one |
| `seeds/migrate-images.js`, `seeds/backfill-slots.js` | One-off migrations. Remove once your real database is migrated |
| `hasConflict` in `utils/booking.js` | Used only by its own test |

## Not built (needed for 2.0)

Destinations, trips, itineraries, AI assistant, weather, budgets and expenses, travel blogs, shared itineraries, collaboration, notifications, admin panel.

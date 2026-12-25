# Development guide

## Setup

Needs Node 22.22 or newer and MongoDB running locally (or an Atlas connection string).

```bash
npm install                 # installs server and client
cp .env.example .env        # set MONGO_URL and SESSION_SECRET
npm run seed                # WIPES listings, reviews and bookings in that database
npm run dev                 # Express on :8080, React on http://localhost:5173/app/
```

## Before every commit

```bash
npm run lint
npm test                    # server and client
npm run build:client
npm run test:e2e            # first time: npx playwright install chromium
```

## Code standards

- **Layers:** controllers handle HTTP, services hold rules and database work, models hold schemas. A service never receives `req` or `res`.
- **Modules:** a module may call another module's service or model. It does not call another module's controller, except where `listings.routes.js` mounts review and booking actions under a listing URL.
- **Validation:** every request body goes through a Joi schema in the module's `x.validation.js`.
- **Errors:** throw `ExpressError(status, message)`; the central handler formats it. Never send your own error JSON from `/api/v1`.
- **Access control:** `requireAuth` for the API, `isLoggedIn` for pages, a guard for ownership. Hiding a button in React is not access control.
- **Configuration:** read `process.env` only in `server/src/config`. Add new names to `.env.example`. Anything prefixed `VITE_` is public.
- **Client:** call the server through `services/apiClient.js`. Reusable pieces go in `components/`, feature logic in `features/<name>/`.
- **Formatting:** `npm run format -- <files you changed>`. The older code has not been reformatted, so don't run it on the whole repository in a feature commit.

## Naming

| Thing | Style | Example |
|---|---|---|
| Server files | `name.role.js` | `trips.service.js` |
| React components | PascalCase `.jsx` | `TripCard.jsx` |
| Hooks | `useName.js` | `useSubmit.js` |
| Folders | lowercase with hyphens | `ai-assistant` |
| Variables, functions | camelCase | `bookStay` |
| Constants | UPPER_SNAKE | `MAX_NIGHTS` |

## Git

- `main` stays deployable. Work on a branch: `feat/trip-crud`, `fix/google-linking`, `chore/lint`.
- One logical change per commit, message in the form `type: what changed` (`feat`, `fix`, `refactor`, `test`, `docs`, `chore`).
- Merge through a pull request so CI runs.

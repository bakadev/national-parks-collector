# National Parks Collector

A personal site for collecting the 63 U.S. National Parks: an illustrated map, patch badges, milestones and live NPS info, with optional Google sign-in to keep a collection in Postgres. Next.js (App Router) with shadcn/ui, built as a standalone Docker image.

## Run it

- Node 24 is required (`nvm use`; Node 22 breaks Vitest).
- `npm ci`
- `docker compose up -d db`: the dev Postgres on host port 5434 (`NPC_DB_PORT` to change it), with `parks`, `parks_test` and `parks_e2e` databases. An older volume missing `parks_e2e`: `docker compose exec db createdb -U parks parks_e2e`
- `npm run dev -- -p <port>`: dev server (applies migrations at startup)
- `npm test` (needs the dev database), `npm run lint`, `npm run typecheck`
- After changing `src/server/db/schema.ts`: `npm run db:generate` and commit the new `drizzle/` migration
- `npm run build`, then `npm start` (`PORT` and `HOSTNAME` from the environment)
- `npm run test:e2e`: builds and serves the standalone app on `E2E_PORT` (default 3217) against `E2E_DATABASE_URL` (default the `parks_e2e` database), signing in through a test-only route, never Google. One-time: `npx playwright install chromium webkit`
- Docker dev: `NPC_PORT=3100 docker compose up --build`
- `npm run gen:outlines`: rebuilds the park outlines in `src/data/park-outlines.generated.json` from the NPS API (needs `NPS_API_KEY` locally; commit the output)
- `NPS_DEBUG=1` logs one line per NPS call (no key, no URL)

## Environment

Put these in `.env.local` (gitignored). All are server-only; never prefix them with `NEXT_PUBLIC_`.

| Name | Needed for | Example |
|---|---|---|
| `DATABASE_URL` | the app | `postgres://parks:parks@localhost:5434/parks` |
| `BETTER_AUTH_SECRET` | sign-in (32+ random characters) | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | sign-in: the site's origin | `http://localhost:3100` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in | from Google Auth Platform |
| `TEST_DATABASE_URL` | `npm test` | `postgres://parks:parks@localhost:5434/parks_test` |
| `NPS_API_KEY` | optional: live park info | |

Docker dev (`compose.yaml`) sets `DATABASE_URL` itself. `E2E_AUTH=1` enables a test-only sign-in route; only the test configs set it.

## Where things live

- `docs/HANDOFF.md`: status, decisions, deviations log, backlog
- `docs/deployment.md`: putting it on the VPS (local-only file, gitignored because it names the server)
- `design/canvas/`: the approved mockups (see its README)
- `docs/superpowers/`: the spec and the build plan

## Data model

- The 63 parks are a fixed manifest in `src/data/parks.ts`.
- A guest's collection lives in the browser's localStorage (`parks-collector:v1`). Signing in with Google merges it into the account, stored in Postgres (Drizzle schema in `src/server/db/`, migrations in `drizzle/`, applied at startup). Both sit behind a `CollectionStore` interface.
- A signed-in user can turn on a live share link, `/c/{code}`.
- `NPS_API_KEY` is optional. With it, park pages show live alerts and details from the NPS API (server-side only); without it, everything else works unchanged.

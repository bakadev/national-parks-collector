# National Parks Collector

A personal site for collecting the 63 U.S. National Parks: an illustrated map, patch badges, milestones and live NPS info. Next.js + shadcn/ui, Dockerized, deployed to a VPS by GitHub Actions on push to `main`.

**Start here:** `docs/HANDOFF.md`. It covers the current status, the decisions already made, how to run everything, the deviations log and the backlog. The original spec and build plan are in `docs/superpowers/` for history; where the build differs from them, the deviations log is right.

## Run

- Node 24 is required (`nvm use`). The tests fail to start on Node 22.
- Tests need Postgres: `docker compose up -d db` first (host port 5434, override with `NPC_DB_PORT`). Put `TEST_DATABASE_URL=postgres://parks:parks@localhost:5434/parks_test` in `.env.local`. `E2E_DATABASE_URL` (default `postgres://parks:parks@localhost:5434/parks_e2e`) is the database `npm run test:e2e` runs the server against; the standalone server migrates it at startup. `*.db.test.ts` files run in their own Vitest project (node, serial) against that database.
- After changing `src/server/db/schema.ts`, run `npm run db:generate` and commit the new `drizzle/` migration. The server applies migrations at startup.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:e2e` (port from `E2E_PORT`, default 3217).
- Dev in Docker: `NPC_PORT=3100 docker compose up --build`. Ports 3000-3002 are often taken on the owner's machine.
- `NPS_DEBUG=1` logs one line per NPS API call (status and timing, never the key).

## Rules

- `NPS_API_KEY` lives in `.env.local` (gitignored). Use it only in server code, never commit or print it, and never use `NEXT_PUBLIC_`.
- The map, collection and milestones must work without the NPS key.
- The approved visuals are the mockups in `design/canvas/` (see their README), plus the later decisions recorded in `docs/HANDOFF.md`. Match them.
- Work test-first. Keep tests, lint, typecheck and build green before each commit.
- A push to `main` deploys. Don't push, touch the VPS, DNS or the proxy, or generate art without the owner's go-ahead.
- `docs/deployment.md` and `design/generated/` are local-only and gitignored. Don't commit them. The app's art is the processed copies in `public/`.
- Log any decision or deviation in `docs/HANDOFF.md` → Deviations log. Ideas that aren't scheduled go in its Backlog.

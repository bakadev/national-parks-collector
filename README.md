# National Parks Collector

A personal site for collecting the 63 U.S. National Parks: an illustrated map, patch badges, milestones and live NPS info. Next.js (App Router) with shadcn/ui, built as a standalone Docker image.

## Run it

- Node 24 is required (`nvm use`; Node 22 breaks Vitest).
- `npm ci`
- `npm run dev -- -p <port>`: dev server
- `npm test`, `npm run lint`, `npm run typecheck`
- `npm run build`, then `npm start` (`PORT` and `HOSTNAME` from the environment)
- `npm run test:e2e`: builds and serves the standalone app on `E2E_PORT` (default 3217). One-time: `npx playwright install chromium webkit`
- Docker dev: `NPC_PORT=3100 docker compose up --build`
- `NPS_DEBUG=1` logs one line per NPS call (no key, no URL)

## Where things live

- `docs/HANDOFF.md`: status, decisions, deviations log, backlog
- `docs/deployment.md`: putting it on the VPS (local-only file, gitignored because it names the server)
- `design/canvas/`: the approved mockups (see its README)
- `docs/superpowers/`: the spec and the build plan

## Data model

- The 63 parks are a fixed manifest in `src/data/parks.ts`.
- Your collection lives in the browser's localStorage (`parks-collector:v1`), behind a `CollectionStore` interface. There is no sign-in and no server-side data.
- `NPS_API_KEY` is optional. With it, park pages show live alerts and details from the NPS API (server-side only); without it, everything else works unchanged.

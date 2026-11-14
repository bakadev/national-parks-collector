# National Parks Collector

A personal site for collecting the 63 U.S. National Parks: an illustrated map, patch badges, milestones and live NPS info. Next.js + shadcn/ui, Dockerized, deployed to a VPS.

**Start here:** `docs/HANDOFF.md`. It covers the project status, what to read, the decisions already made, and how to work. The build plan is `docs/superpowers/plans/2026-11-14-national-parks-collector.md`.

## Rules

- Follow the plan's tasks in order: test-first, one commit per task.
- `NPS_API_KEY` lives in `.env.local` (gitignored). Use it only in server code, never commit it, and never use `NEXT_PUBLIC_`.
- The map, collection and milestones must work without the NPS key or network.
- The approved visuals are the mockups in `design/canvas/` (see their README). Match them.
- Don't push, create repos, touch the VPS, or generate art without the owner's go-ahead.
- Log any deviation from the plan in `docs/HANDOFF.md` → Deviations log.

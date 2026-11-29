# Live Task Board

> Lightweight shared board synced via `.brain/` on `main` (replaces separate lock files).
> Format: `[ ]` todo, `[~] @<id> Task (active/folder/, shared-hub-file)` in progress, `[x] @<id>` done.
> **Collision check**: Always list active folders and shared hub files (`API_CONTRACT.ts`, `package.json`, root router/layout, DB schema) in parentheses on your `[~]` task. Warn the user before editing a path listed on another teammate's active `[~]` task.

## Now (Active Sprint)

- [x] `@aanjneya` Drop IMC Charity Challenge briefs, minutes & rubric into `challenge/`
- [x] `@aanjneya` Lock final project direction & approve `.brain/GOAL.md` (`.brain/GOAL.md`, `.brain/DECISIONS.md`)
- [x] `@aanjneya` Write `.brain/ARCHITECTURE.md` & `API_CONTRACT.ts` + domain types
- [x] `@aanjneya` Build FastAPI backend (`backend/`, `data/`, `.env.example`) — Stochastic LP solver, FRED/Open-Meteo/HDX signals, tickets, waiver brief
- [x] `@aanjneya` Light-mode minimal UI + time-lapse Leaflet map + animated NGO shipping arcs (`frontend/`)
- [x] `@slava` Connect backend API (frontend/)
- [x] `@slava` Command Center UI redesign (frontend/)
- [x] Write `.brain/DEMO_SCRIPT.md` (Part C)
- [x] `@slava` Consistent Earmarked/Flexible plan views (API_CONTRACT.ts, backend/, frontend/)
- [x] `@aanjneya` Redesign dashboard for NGO operations view & replace WhatsApp links with Contact Info (frontend/)
- [ ] Record 30s demo video & finalize 6 minimal slides (`02:40` pitch)
- [ ] Ship Walking Skeleton to live cloud URL (Hour 1.5 target)

## Next

- [ ] _Add vertical slices here once the challenge is chosen_

## Done

- [x] `@aanjneya` Initialize 4-person hackathon repo, `second-brain` skill, `AGENTS.md`, and symlinks
- [x] `@aanjneya` Harden hackathon infra: 3-way `brain-push.sh`, `.githooks/pre-push`, `verify.sh`, `setup.sh`, `@AGENTS.md`, zero-intervention brain sync
- [x] `@aanjneya` Reconfigure repo for 2-person (`aanjneya`, `slava`) direct-to-`main` workflow

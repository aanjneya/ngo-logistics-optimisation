# Decisions

> Lightweight Architecture Decision Record (ADR) log for **start-hack-titans**.
> Append a short entry only when it saves teammates >15 minutes or settles a real trade-off.

## Template

```markdown
### [HH:MM] <Decision Title> (by <aanjneya|slava>)
- **Context**: Why this decision was needed.
- **Decision**: What we chose.
- **Trade-offs**: What we gave up or need to watch out for.
```

---

## Log

### Initial Setup
- **Context**: 4-person hackathon team (`aanjneya`, `daksh`, `jivi`, `tim`) collaborating with multiple coding agents.
- **Decision**: Use `.brain/` pushed automatically to `main` via `scripts/brain-push.sh` (temporary worktree) with 2-tier context loading, `.brain/TASKS.md` lightweight ownership, `API_CONTRACT.ts`, and `MOCK_MODE=true`.
- **Trade-offs**: Dropping lock files relies on `.brain/TASKS.md` + feature-folder isolation + table communication instead of hard locks.

### Pre-Kickoff Infrastructure Hardening (by aanjneya)
- **Context**: SWOT review identified silent-clobber risk in `brain-push.sh`, prompt-only guardrails, Windows symlink risk, doc tax, and Hour-18 branch divergence risk.
- **Decision**:
  1. Upgraded `scripts/brain-push.sh` to 3-way `git merge-file` + safe post-push local snapshot restore + auto-ID detection (`git config hackathon.teammate`).
  2. Added `.githooks/pre-push` (fast-passes `.brain/` & `challenge/`, verifies code on `main`, blocks `.env` & >25MB, has `ALLOW_MAIN_PUSH=1` escape hatch), stack-agnostic `scripts/verify.sh`, and `scripts/setup.sh`.
  3. Replaced `CLAUDE.md` symlink with `@AGENTS.md`, added `.claude/settings.json` allowlist for zero-intervention brain sync, collapsed live docs to 3-file core + 3h staleness guard, and added 2–3h rolling merge cadence.
- **Trade-offs**: `.githooks/pre-push` requires each teammate to run `./scripts/setup.sh <id>` once; Antigravity/Codex users click "Always allow `./scripts/brain-push.sh`" once for zero-prompt auto-sync.

### Switch to 2-Person Direct-to-Main Workflow (by aanjneya)
- **Context**: Team size is 2 (`aanjneya`, `slava`) and personal branches add unnecessary merge overhead.
- **Decision**: Both teammates work directly on `main` (`git pull --rebase origin main` before pushing). `setup.sh`, `brain-push.sh`, `AGENTS.md`, `SKILL.md`, and `.brain/` updated for `aanjneya` and `slava`.
- **Trade-offs**: Relies on `.brain/TASKS.md` path ownership + `git pull --rebase` before pushing to avoid stepping on each other on `main`.

### [17:14] Quantitative & Domain Rigor Upgrade (by aanjneya — GOAL UPDATE PENDING)
- **Context**: Deep domain & OR review identified 4 key gaps in a naive deterministic global prototype: "acting in vain" false-alarm risk, oil pass-through inaccuracy, WFP incumbent overlap (DOTS/Optimus/HungerMap LIVE), and earmarking/timeline/geographic dilution.
- **Decision (Adopted into Architecture)**:
  1. **Two-Stage Stochastic LP + Cost-Loss Trigger ($p^*$)**: Deterministic-equivalent LP (`scipy.optimize.linprog`) balancing Stage 1 pre-positioning vs. Stage 2 shock surge/deprivation and false-alarm holding cost ($h_j$); holds cash when $p_j < p^*$.
  2. **EIA/FRED Brent (`DCOILBRENTEU`) + HDX FX**: Replaces Polymarket oil with real spot oil + FX feeding distance-scaled freight ($t_{ij}$) and bounded $\approx 0.25$ elasticity (1–2 mo lag) commodity pass-through.
  3. **Auditable ROI + Tier-2 NGO Positioning**: Grounded in pre-filtered real WFP HDX market CSVs + BCG/PwC/FAO/WFP benchmarks; explicitly positioned as open-data anticipatory logistics for **Tier-2 & regional NGOs** (below WFP's Palantir DOTS/Optimus).
  4. **Earmarking Opportunity Cost + Timeline Split + Deep Single Corridor**: Run LP twice (`Earmarked` vs. `Flexible`) to quantify Donor Waiver impact; separate Slow-Onset Drought (2–4 mo) vs. Sudden-Onset Shock (1–6 wk); anchor real engine on **1 deep regional corridor** (East Africa / Kenya recommended) with multi-region & UN Clusters as schema-level toggles.
- **Trade-offs**: Pre-filter WFP HDX 2026 CSV (42.7 MB) once into a lightweight corridor JSON/CSV snapshot so runtime stays <200ms and `MOCK_MODE=true` is rock-solid.

### [02:05] Final Pitch Structure, Minimal Light UI & Scope Lock (by aanjneya)
- **Context**: Voice & chat alignment for Pitch #2 out of 35 teams (2:40 runtime inside 3:00 slot, minimal slides, pre-recorded 30s demo video).
- **Decisions**:
  1. **Pitch & Narrative**: Open on **Black Screen (0:00–0:25)** with the 3-siblings / 1-banana story (human dignity) → **Scale** (`UNDER 5 / MORE THAN AIDS + MALARIA + TB`) → **Pain** → **Solution (A+B: Predict 4 Weeks Early + Swap Expiring Surplus)** → **How We Do It (FastAPI + SciPy + Open-Meteo + Brent + WFP)** → **30s Video Demo** → **Close (`€1 → €1.48 OF FOOD`)**.
  2. **Scope Boundaries**: Keep `regulation-tl` (grant clause citation checks) and `titans-procurement-intel` (agentic chaser pattern) strictly as conceptual/Phase-2 pitch points—do **not** import external pipelines. Keep Medicine, Hygiene, and Blood Banks as the scalability pitch line.
  3. **Frontend Hero & UX**: Switched default hero corridor to **North India (`south_asia_up_bihar`)** with **World** and **Kenya** 1-click toggles; clean **light-mode UI** with standard OpenStreetMap tiles, 4-week time-lapse playback (`Today` → `Week +4`), animated NGO shipping arcs, and collapsible advanced sliders.
- **Trade-offs**: Pre-recording the 30s demo eliminates venue Wi-Fi/UI risk while leaving 20s buffer for slow emotional delivery.

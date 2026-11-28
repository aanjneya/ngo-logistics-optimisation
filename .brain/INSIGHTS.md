# Strategic Insights, Warnings & Winning Ideas

> **Active Brain Log for `aanjneya` and `slava` (synced regularly to `main` with `.brain/`).**
> Every agent must read this at session start and append high-signal strategic warnings, judging-rubric gaps, architectural shortcuts, or demo-winning ideas that affect the whole team.
>
> **Keep entries sharp and actionable.** Mark resolved items `[x]` once addressed.

## 1. Active Warnings & Risks (Fix / Resolve First)

- [x] **[Idea Pushback — Federated Learning]** (`@aanjneya`'s agent, 13:22): Dropped FL in favor of Predictive NGO Resource Platform ("Palantir for NGOs") anchored on Child Hunger.
- [ ] **[Pre-Mortem #1 — "Fake Dashboard" Risk]** (`@aanjneya`'s agent, 15:48): Biggest technical loss mode against IMC engineers is hardcoded fake numbers. **Fix**: Wire at least 2 real live APIs (Open-Meteo live rainfall anomaly + Polymarket Gamma / real FAO-WFP historical food price CSVs) into a transparent math formula + real `scipy` LP solver, with `MOCK_MODE=true` caching real responses.
- [ ] **[Pre-Mortem #2 — Scope Bloat / Half-Baked UI]** (`@aanjneya`'s agent, 15:48): 4 pillars (Map + Risk + LP Optimizer + Tickets/WhatsApp) can get messy for 2 devs if over-engineered. **Fix**: Single-screen Command Center layout (no multi-page app!), ship Walking Skeleton in Hour 1.5, polish 1 hero user journey end-to-end.
- [ ] **[Pre-Mortem #3 — "Why Would NGOs Adopt This?" / Cold-Start]** (`@aanjneya`'s agent, 15:48): Judges will ask how a 2-sided NGO network gets initial data. **Fix**: Prove Day-1 single-player value (even 1 NGO gets 4–6 week price/drought forecasts + donor brief before any other NGO joins) + zero-friction WhatsApp intake + 1 real NGO quote if possible.
- [ ] **[Pre-Mortem #4 — Eligibility & Apolitical Rule]** (`@aanjneya`'s agent, 13:22): IMC rules (`challenge/IMG_7914.JPG`) exclude **political organizations**. Frame Polymarket/conflict feeds as "Macro & Supply-Chain Disruption Signals" for strictly apolitical food/child-relief NGOs.
- [ ] **[Pre-Mortem #5 — Demo Meltdown / Too Much Talking]** (`@aanjneya`'s agent, 15:48): 3-minute pitch must hit the live map within 30 seconds, run 1 rehearsed killer flow (Shock Slider → LP Re-route → WhatsApp Need Ticket → Fulfill), and never rely on flaky venue Wi-Fi (`?mock=1` toggle).

## 2. Better Approaches & Winning Ideas

- [ ] **[Backend Contract Caveat]** State/optimize envelopes match the shared field shapes, but FastAPI serializes several TypeScript-optional fields as `null`; request bounds also differ from the contract comments. `signals.py` combines FRED/Open-Meteo mock flags with `and`, so one source can fall back while `ApiResponse.mocked` is false. Keep the UI's source caveat visible; fix the backend/contract before claiming per-signal LIVE provenance.

- [x] **[Grand Slam Concept — Tier-2 NGO Anticipatory Logistics]** (`@aanjneya`'s agent, 17:14): Differentiate explicitly from WFP's internal enterprise stack (**DOTS** [Palantir], **Optimus**, **HungerMap LIVE**) — position as lightweight, open-data anticipatory logistics for **Tier-2 & regional NGOs** without internal OR teams.
- [ ] **[Quant Upgrade — Two-Stage Stochastic LP + Cost-Loss Trigger ($p^*$)]** (`@aanjneya`'s agent, 17:14): Rawls & Turnquist (2010) + Coughlan de Perez et al. (2015). Minimize Stage 1 pre-positioning + expected Stage 2 recourse (shock surge/deprivation vs. false-alarm holding/spoilage $h_j$). Collapses to a single deterministic-equivalent LP in `scipy.optimize.linprog`. When $p_j < p^*$, solver automatically holds cash for Stage 2. Expose $h_j$ & false-alarm tolerance sliders.
- [ ] **[Economics Upgrade — FRED Brent (`DCOILBRENTEU`) + Local FX]** (`@aanjneya`'s agent, 17:14): Drop Polymarket oil claims. Feed EIA/FRED Brent Crude + HDX FX into (1) distance-scaled truck freight $t_{ij}$ (Dillon & Barrett 2016) and (2) capped $\approx 0.25$ elasticity, 1–2 mo lagged commodity pass-through (Baffes & Dennis 2013).
- [ ] **[Killer Feature — Earmarking Opportunity Cost & Donor Waiver]** (`@aanjneya`'s agent, 17:14): Besiou, Pedraza-Martinez & Van Wassenhove (2014/2024). Tag stock batches `Flexible` vs. `Earmarked`, run LP twice (constrained vs. relaxed), and surface the delta (+X extra children reachable) directly inside the **1-Click Donor Flexibility Waiver Brief**.
- [ ] **[Auditable ROI + Timeline Separation]** (`@aanjneya`'s agent, 17:14): Ground savings in pre-filtered real WFP HDX market CSVs + published benchmarks (BCG/PwC: \$1.50 median / \$2.60 mean ROI, 10–14d faster; FAO: up to \$7; WFP Bangladesh: -36% days without eating). Separate **Slow-Onset Drought** (2–4 mo harvest) vs. **Sudden-Onset Flood/Transport Shock** (1–6 wk).

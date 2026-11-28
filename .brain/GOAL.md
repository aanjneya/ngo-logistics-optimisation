# Project Goal & Alignment

> **Living North Star for `aanjneya` and `slava` (synced regularly to `main` with `.brain/`).**
> Every agent MUST read this file before starting work and keep it aligned with where the team is heading.

## Agent Protection Rule (READ CAREFULLY)
- **Never overwrite or delete** existing items in this file unless the team is intentionally and completely changing that specific thing.
- **Never edit `.brain/GOAL.md` silently or bundled with code changes** (so a teammate never clicks "Allow" without noticing).
- Whenever `.brain/GOAL.md` should be changed, refined, or pivoted — or if a prompt contradicts it:
  1. **STOP** before editing `.brain/GOAL.md`.
  2. Send a **separate, dedicated chat message** starting with `⚠️ GOAL CHANGE PROPOSAL — EXPLICIT APPROVAL REQUIRED` showing the exact **BEFORE → AFTER** diff and a 1-line **Why**.
  3. Wait for the user's **explicit chat reply** approving the change before modifying `.brain/GOAL.md` and running `./scripts/brain-push.sh`.

---

## 1. Core Goal (What We Are Building)

- **Problem**: Tier-2 and regional child-nutrition/humanitarian NGOs lack access to WFP's internal enterprise tools (Palantir DOTS, Optimus, HungerMap LIVE). They operate reactively and in silos—procuring aid *after* droughts, floods, or fuel/FX shocks spike staple prices—while earmarked donor restrictions block cross-NGO reallocation, causing overlapping coverage in some districts and severe child-hunger shortages in others.
- **Solution (1–2 sentences)**: A lightweight, open-data anticipatory logistics platform ("Palantir for Tier-2 NGOs") that fuses Open-Meteo hazard signals, EIA/FRED Brent Crude (`DCOILBRENTEU`), local FX, and WFP HDX staple prices into a **Two-Stage Stochastic LP** with Cost-Loss triggers ($p^*$) to optimize aid pre-positioning, quantify Earmarking Opportunity Cost, and coordinate inter-NGO Need Tickets via WhatsApp.
- **Target User**: Apolitical Tier-2 and regional humanitarian, child-nutrition, and disaster-relief NGOs operating without internal operations research teams or proprietary enterprise licenses.
- **Why It Wins (Judge Hook)**: Speaks IMC's quant-optimization DNA (two-stage stochastic LP, $p^*$ break-even triggers, bounded oil/FX freight pass-through, auditable HDX + BCG/PwC/FAO/WFP ROI) while delivering an undeniable human story and zero-friction WhatsApp field coordination.

## 2. Must-Have Scope (For the Demo)

1. **Deep Single-Corridor Command Map**: Anchored on **East Africa / Kenya** (real road distances, WFP HDX historical maize/wheat/rice prices, Open-Meteo feeds), with **Multi-Region** & **UN Aid Clusters** (`Food & Nutrition` primary + `Medicine` & `Hygiene`) as schema-level extensibility toggles.
2. **Two-Stage Stochastic LP + Cost-Loss Trigger ($p^*$)**: Deterministic-equivalent `scipy.optimize.linprog` balancing Stage 1 pre-positioning vs. Stage 2 shock surge/deprivation & false-alarm holding cost ($h_j$), holding cash when $p_j < p^*$. Interactive sliders for Shock, Holding Cost ($h_j$), False-Alarm Tolerance, and **Slow-Onset Drought (2–4 mo)** vs. **Sudden-Onset Shock (1–6 wk)** timeline mode.
3. **Real Economic Signal Engine**: EIA/FRED Brent Crude (`DCOILBRENTEU`) + HDX FX → distance-scaled truck freight ($t_{ij}$) + bounded $\approx 0.25$ elasticity (1–2 mo lag) commodity pass-through, backed by `MOCK_MODE=true` cached real responses.
4. **Earmarking Opportunity Cost + Auditable ROI + Donor Waiver Brief**: Dual LP run (`Earmarked` vs. `Flexible`) quantifying extra children reachable if geographic restrictions lift, grounded in observed WFP HDX price spikes + published BCG/PwC/FAO/WFP benchmarks.
5. **Inter-NGO Need-Ticket & WhatsApp Handoff Loop**: Need tickets (dashboard or AI-parsed WhatsApp/SMS) auto-matched to surplus NGOs with 1-click `wa.me` handoff + live demo preview.

## 3. Explicit Non-Goals (Do NOT Build)

- No federated learning / hospital ML training.
- No custom real-time chat server, WebSockets, WhatsApp Business API approval, auth/login, or billing/admin settings.
- No political advocacy features or beneficiary PII storage (district-level anonymized capacity only).

## 4. Direction & Alignment Log

| Time | By | Direction Update / Alignment Note |
| :--- | :--- | :--- |
| Init | `aanjneya` | Initialized living goal & alignment file for START Hack Munich. |
| 15:48 | `aanjneya` | Locked IMC Charity Challenge direction: Global Developing Regions "Palantir for NGOs" anchored on Child Hunger + UN Aid Clusters (Food/Medicine/Hygiene) + LP Pre-Positioning Optimizer + Need-Ticket/WhatsApp handoff. |
| 17:17 | `aanjneya` | Upgraded to Tier-2 NGO positioning (below WFP DOTS/Optimus), Two-Stage Stochastic LP + $p^*$ cost-loss trigger, FRED Brent + HDX FX transport/elasticity model, Earmarking Opportunity Cost dual-run, auditable HDX/BCG/FAO ROI, and deep single-corridor anchor (East Africa / Kenya). |

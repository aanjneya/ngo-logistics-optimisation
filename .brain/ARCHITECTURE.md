# Architecture

> Shared system architecture for **start-hack-titans** (Aanjneya, Slava).
> Write once at Hour 1–2 and update only on major structural changes.

## System Overview

**AegisAid** ("Palantir for Tier-2 NGOs") is a single-screen anticipatory humanitarian logistics command center anchored on the **East Africa / Kenya** corridor (with schema-level extensibility for **North India** and **UN Aid Clusters**: `food`, `medicine`, `hygiene`).

1. **Signal Ingestion (`backend/signals/`)**: Pulls Open-Meteo rainfall/flood anomalies, EIA/FRED Brent Crude (`DCOILBRENTEU`), local FX, and pre-filtered WFP HDX food price snapshots into a unified district risk state (`slow_drought_2_4m` vs. `sudden_shock_1_6w`).
2. **Two-Stage Stochastic LP Solver (`backend/solver/`)**: Deterministic-equivalent `scipy.optimize.linprog` balancing Stage 1 pre-positioning against Stage 2 shock surge/deprivation and false-alarm holding cost ($h_j$), holding cash when $p_j < p^*$. Runs twice (`Earmarked` vs. `Flexible`) to compute **Earmarking Opportunity Cost**.
3. **Need-Ticket & WhatsApp Loop (`backend/tickets/`)**: Parses field WhatsApp/SMS messages into Need Tickets, auto-matches to optimal surplus hubs, and generates `wa.me` handoff links.
4. **Command Center UI (`frontend/`)**: Next.js + MapLibre/Leaflet dark-mode tactical map, interactive Shock / $h_j$ / False-Alarm sliders, Auditable ROI HUD, 1-Click Donor Waiver Brief, and WhatsApp intake/handoff drawer.

## Tech Stack

- **Frontend**: Next.js (App Router, TypeScript, Tailwind CSS) + Leaflet / MapLibre GL + Recharts
- **Backend / API**: Python FastAPI + `scipy.optimize.linprog` + `numpy` + `httpx`
- **Data / Storage**: Pre-filtered WFP HDX corridor JSON/CSV (`data/`) + in-memory ticket store (no heavy DB)
- **External APIs / AI**: Open-Meteo (no key), FRED (`DCOILBRENTEU` CSV/API), WFP HDX Food Prices & FX, optional OpenAI/Anthropic for WhatsApp intake parsing — **all** wrapped with `MOCK_MODE=true` + `?mock=1` runtime toggle
- **Deploy Target**: Vercel (Frontend) + Render/Railway/Fly.io (FastAPI) from `main` by Hour 1.5

## Directory Layout

```text
.
├── .brain/                       # Shared hackathon brain
├── challenge/                    # IMC brief, rubric, minutes
├── data/                         # Pre-filtered WFP HDX + FRED/Open-Meteo cached snapshots
├── backend/                      # FastAPI + scipy stochastic LP + signals + tickets
├── frontend/                     # Next.js Command Center UI
├── API_CONTRACT.ts               # Shared TypeScript API contract (source of truth)
└── scripts/                      # setup.sh, verify.sh, brain-push.sh
```

## Service Boundaries & Data Flow

- `GET /api/health` → `{ status, mockMode, timestamp }`
- `GET /api/corridor/state?corridor=...&cluster=...&timeline=...&mock=1` → Districts, Warehouses, Need Tickets, Signal Provenance
- `POST /api/optimize` → Runs Two-Stage Stochastic LP twice (`Earmarked` vs. `Flexible`) and returns dispatch routes, $p^*$ decisions, auditable ROI, and Earmarking Opportunity Cost
- `POST /api/tickets/parse` & `POST /api/tickets/:id/fulfill` → AI/regex WhatsApp intake parsing, auto-matching, `wa.me` URL, and map state update
- `POST /api/brief/waiver` → Generates 1-Click Donor Flexibility Waiver Brief with exact LP delta & BCG/PwC/FAO/WFP citations

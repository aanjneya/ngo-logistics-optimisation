# AegisAid — 3-Minute IMC Pitch & Demo Script

> **Mission**: Score 30/30 across **Impact /10**, **Technical /10**, and **Presentation /10**.
> **Core Rule**: Lead 90% with **Child Hunger / Food** (razor-sharp emotional + quant wedge); use **Medicine, Hygiene & Blood Banks** as the 15-second **Scalability** punchline.

---

## 1. The Hook & 4-Beat Narrative Bridge (0:00 – 0:40)
- **Beat 1 — Child Nutrition Urgency**: Half of all under-5 deaths are tied to malnutrition (> AIDS, malaria, TB combined), 45M children are wasted, and **two-thirds live outside declared emergencies**. They don't starve because the world lacks food—they starve because aid arrives **months after** droughts and price spikes hit, missing the first 1,000-day window.
- **Beat 2 — The Local NGO Bottleneck (Akkerman et al. 2023)**: WFP runs enterprise tools like Palantir DOTS, Optimus, and HungerMap LIVE for mega-emergencies—and Ushahidi or Food Rescue Hero react after the fact. Meanwhile, Tier-2 food banks and local charities have no IT, no incentive to share data, and even treat incoming food as a **liability** if it spoils before they can move it.
- **Beat 3 — Intelligence → Network ("Capital moves globally, food moves locally")**: AegisAid gives local NGOs **Day-1 single-player value** (free early-warning alerts + stochastic LP pre-positioning 2–4 months early), then connects them intra-corridor over WhatsApp to offload expiring surplus liabilities and unlock earmarked donor stock.
- **Beat 4 — IMC Bridge**: *"60–80% of humanitarian spend is supply chain. Combining predictive pre-positioning ($1.48/$1) with a local NGO network turns every €1M IMC donates into €1.48M of child nutrition delivered."*

## 2. Live Demo Flow (0:40 – 2:15)
1. **Beat 1 — Auditable Signals & Corridor Map (0:40 – 1:00)**:
   - Open the **Kenya Corridor** command map (East Africa anchor, backed by real WFP HDX staple prices, Open-Meteo rainfall anomalies, and live EIA/FRED Brent Crude `DCOILBRENTEU` + FX feeding distance-scaled truck freight & bounded `0.25` food elasticity).
2. **Beat 2 — Two-Stage Stochastic LP & Cost-Loss Trigger $p^*$ (1:00 – 1:30)**:
   - Drag the **Shock** and **Holding Cost ($h_j$)** sliders.
   - Point out the quant safeguard: districts below their break-even threshold ($p < p^*$, e.g. Kisumu & Kilifi) **automatically hold Stage 2 cash** instead of risking spoilage (*"acting in vain"*), while high-risk districts (Turkana, Mandera, Wajir) fire **early procurement & pre-positioning** — delivering **$1.48 saved per $1** (matching BCG/PwC's $1.50 median ROI).
3. **Beat 3 — Earmarking Opportunity Cost & Donor Waiver (1:30 – 1:55)**:
   - Highlight the dual-LP run (`Earmarked` vs. `Flexible`): lifting geographic restrictions unlocks **+2,963 extra children fed ($23.5k saved)** with zero extra budget.
   - Click **Generate Donor Flexibility Waiver Brief** — shows auditable BCG/PwC, FAO, and WFP Bangladesh citations ready to send to foundations.
4. **Beat 4 — Zero-Friction WhatsApp Field Loop (1:55 – 2:15)**:
   - Submit a casual field WhatsApp message (*"Urgent: Wajir clinic needs 6,500 kg rice before floods"*) → auto-parsed into a Need Ticket, matched to the nearest surplus hub, 1-click `wa.me` handoff & fulfill.

## 3. Scalability Beat: Medicine, Hygiene & Blood Banks (2:15 – 2:45)
- Click the **`Medicine`** and **`Hygiene`** UN Aid Cluster pills live on the map (and note the **South Asia / North India** corridor toggle).
- **Exact Pitch Line**:
  > *"We start with Child Nutrition because food price shocks are predictable weeks ahead. Because our solver is commodity-agnostic and explicitly prices spoilage ($h_j$), it already extends to **Essential Medicines** and **Women's & Child Hygiene Kits** — and as a regulated Phase-2 module for licensed transfusion centers, to **ultra-short-shelf-life Blood & Platelet Reserves** (where platelets expire in 5 days and dengue/flood surges are forecastable)."*

## 4. Close (2:45 – 3:00)
- *"Zero PII, open data, real two-stage stochastic optimization, WhatsApp-first for grassroots charities — feeding thousands more children with every euro already donated."*

---

## Backup Plan (3-Layer Demo Safety)
- **Layer 1**: Deployed cloud URL from `main`.
- **Layer 2**: Instant offline fallback via `?mock=1` (`MOCK` badge visible).
- **Layer 3**: Tag `demo-safe` + 60s backup screen recording 60 min before submission.

---

## 5. Final 2:40 Pitch & 30s Video Blueprint (Locked 02:05)

### Slide Deck (6 Minimal Slides + Black Screen + 30s Video)
| Time | Slide | On-Screen Text | Core Beat |
| :--- | :--- | :--- | :--- |
| **0:00–0:25** | **Black Screen** | *(Completely black)* | 40°C India, 3 siblings sharing 1 banana → human dignity. |
| **0:25–0:40** | **1. Scale** | `UNDER 5` / `MORE THAN AIDS + MALARIA + TB` | Under-5 malnutrition mortality > AIDS + malaria + TB combined. |
| **0:40–1:00** | **2. Pain** | `TOO LATE.` / `TOO EXPENSIVE.` / `GOING TO WASTE.` | Buying after 35%+ wheat/monsoon spikes; surplus expiring in silos 80 km from empty clinics. |
| **1:00–1:20** | **3. Solution (A+B)** | `PREDICT 4 WEEKS EARLY.` / `SWAP SURPLUS BEFORE IT SPOILS.` | Tier-2 NGOs (no Palantir license): early shock forecast + shared surplus-swapping network. |
| **1:20–1:40** | **4. How We Do It** | `WEATHER + OIL + WFP` → `SCIPY OPTIMIZER` → `PRE-POSITION OR HOLD CASH` | FastAPI + SciPy fuses Open-Meteo, Brent freight & WFP prices; holds cash below $p^*$ to avoid false alarms. |
| **1:40–2:10** | **5. Demo Video** | *(Full-screen 30s pre-recorded video)* | World → North India → Play Time-Lapse (`Today` → `Week +4`) → Lucknow/Patna arcs fire → **1.39× / +9,032 kids** → Kenya toggle → NGO Network WhatsApp Parse & Fulfill. |
| **2:10–2:40** | **6. Close** | `€1 → €1.48 OF FOOD.` / `AEGISAID` | IMC quant-allocation bridge + BCG/PwC $1.50 median ROI. |
| *(Q&A)* | **7. Appendix** | `SCIPY STOCHASTIC LP · P* · HDX + FRED · REGULATION-TL GOVERNANCE` | Hidden backup for quant/compliance Q&A. |

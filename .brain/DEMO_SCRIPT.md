# AegisAid — 3-Minute IMC Pitch & Demo Script

> **Mission**: Score 30/30 across **Impact /10**, **Technical /10**, and **Presentation /10**.
> **Core Rule**: Lead 90% with **Child Hunger / Food** (razor-sharp emotional + quant wedge); use **Medicine, Hygiene & Blood Banks** as the 15-second **Scalability** punchline.

---

## 1. The Hook & Positioning (0:00 – 0:40)
- **Emotional Story**: Across developing regions, when rains fail or floods cut roads, staple prices (maize, wheat, rice) spike 30–50% — and children under 5 pay the price. Today, charities act *reactively* (buying grain after prices surge) and *in silos* (5 NGOs in one district, zero in the next).
- **Incumbent Positioning (Slide 2)**: *WFP already runs enterprise tools like Palantir DOTS, Optimus, and HungerMap LIVE — and tools like Ushahidi or Food Rescue Hero handle reactive crowdsourcing.* **AegisAid is open-data anticipatory logistics for Tier-2 and regional NGOs** that have no internal OR team or Palantir license.
- **IMC Bridge**: *"At IMC, you turn live signals into optimal allocation before the market moves. AegisAid brings that exact math to charities — front-running child hunger."*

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

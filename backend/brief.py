"""1-Click Donor Flexibility Waiver Brief generator with auditable citations."""

from __future__ import annotations

from .models import WaiverBriefRequest, WaiverBriefResponse
from .signals import load_raw_corridors


def generate_waiver_brief(req: WaiverBriefRequest) -> WaiverBriefResponse:
    raw = load_raw_corridors()
    corridor_label = raw["corridors"][req.corridor]["label"]
    prov = raw["provenance"]

    title = f"Anticipatory Flexibility Waiver Brief — {corridor_label}"
    summary = (
        f"Temporarily lifting geographic earmarking unlocks {req.earmarkingOpportunityCostChildren:,} "
        f"additional children reached (${req.earmarkingOpportunityCostUsd:,.0f} in avoided emergency surge cost) "
        f"at a verified {req.savingsToInvestmentRatio:.2f}x savings-to-investment ratio."
    )

    body_md = f"""# {title}

## Executive Request
We request a **temporary geographic flexibility waiver** on earmarked regional reserve stock in the **{corridor_label}** corridor. Our Two-Stage Stochastic LP optimization (Rawls & Turnquist, 2010) paired with Forecast-based Financing cost-loss triggers ($p^*$; Coughlan de Perez et al., 2015) shows that reallocating idle earmarked surplus to high-probability shortage districts before staple prices spike delivers:

- **Earmarking Opportunity Cost Recovered**: **+{req.earmarkingOpportunityCostChildren:,} additional children fed** (**${req.earmarkingOpportunityCostUsd:,.0f}** in avoided Stage 2 surge expenditure)
- **Model Savings-to-Investment Ratio**: **${req.savingsToInvestmentRatio:.2f} saved per $1.00 pre-positioned**
- **False-Alarm Safeguard**: Districts below their break-even probability threshold ($p < p^*$) automatically hold **Stage 2 cash reserves** rather than risking spoilage ("acting in vain").

## Auditable Signal & Market Provenance
- **Market Baselines**: {prov['hdxDatasetLabel']}
- **Energy & Freight Pass-Through**: EIA/FRED Brent Crude (`{prov['fredSeriesId']}`: **${prov['fredBrentUsdBbl']:.2f}/bbl** as of {prov['fredBrentDate']}) + local FX depreciation driving distance-scaled inland freight (Dillon & Barrett, 2016) and bounded $\\approx 0.25$ food elasticity (Baffes & Dennis, 2013).
- **Hazard Triggers**: Open-Meteo precipitation anomalies separated into Slow-Onset Drought (2–4 mo harvest) and Sudden-Onset Shock (1–6 wk transport/flood).

## Institutional Evidence Base
- **Emergency Preparedness Logistics ROI**: UN inter-agency studies (BCG Phase 1, 2015; PwC Phase 2, 2017) document a **$1.50 median / $2.60 mean return per $1 invested** and **10–14 days faster** response.
- **Anticipatory Action Macro ROI**: FAO documents up to **$7 in avoided losses per $1 invested**; WFP Bangladesh flood interventions achieved **36% fewer people going a day without eating** and **28% lower harmful coping**.
- **Earmarking Literature**: Humanitarian OR (Besiou, Pedraza-Martinez & Van Wassenhove, 2014/2024) demonstrates that lifting geographic earmarking during acute forecast triggers is the highest-leverage lever for Tier-2 and regional NGOs.
"""

    return WaiverBriefResponse(title=title, summary=summary, bodyMarkdown=body_md)

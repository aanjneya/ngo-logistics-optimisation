"""Economic & hazard signal engine.

Pulls:
1. EIA/FRED Brent Crude (DCOILBRENTEU) via FRED's public CSV endpoint (no key required)
2. Open-Meteo precipitation/weather feed (no key required)
3. Pre-filtered WFP HDX corridor staple prices & FX rates from data/corridors.json

Applies peer-reviewed pass-through economics:
- Baffes & Dennis (2013): bounded ~0.25 crude-to-food elasticity (1–2 mo lag)
- Dillon & Barrett (2016): oil + FX transmit primarily via distance-scaled truck freight
- Coughlan de Perez et al. (2015) / Lopez et al. (2020): cost-loss break-even trigger p*
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any

import httpx

from .config import (
    BASE_FREIGHT_USD_PER_KG_KM,
    BASELINE_BRENT_USD_BBL,
    DATA_PATH,
    MOCK_MODE,
    OIL_TO_FOOD_ELASTICITY,
    ROAD_TORTUOSITY_FACTOR,
    SURGE_FREIGHT_MULTIPLIER,
)
from .models import (
    AidCluster,
    DataProvenance,
    District,
    HazardTimeline,
    RegionCorridorId,
    SignalBreakdown,
    Warehouse,
)


@lru_cache(maxsize=1)
def load_raw_corridors() -> dict[str, Any]:
    with DATA_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def haversine_road_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance scaled by road tortuosity factor."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    km = 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(max(km * ROAD_TORTUOSITY_FACTOR, 12.0), 1)


def fetch_fred_brent_spot(use_mock: bool) -> tuple[float, str, bool]:
    """Fetch latest EIA/FRED Brent Crude (DCOILBRENTEU). Falls back to cached snapshot."""
    raw = load_raw_corridors()
    cached_val = float(raw["provenance"]["fredBrentUsdBbl"])
    cached_date = str(raw["provenance"]["fredBrentDate"])
    if use_mock:
        return cached_val, cached_date, True

    url = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DCOILBRENTEU"
    try:
        with httpx.Client(timeout=3.5) as client:
            resp = client.get(url)
            resp.raise_for_status()
            lines = [ln.strip() for ln in resp.text.splitlines() if ln.strip() and not ln.startswith("observation_date")]
            for ln in reversed(lines):
                parts = ln.split(",")
                if len(parts) == 2 and parts[1] not in ("", "."):
                    return round(float(parts[1]), 2), parts[0], False
    except Exception:
        pass
    return cached_val, cached_date, True


def fetch_open_meteo_anomaly(lat: float, lon: float, fallback_anomaly: float, use_mock: bool) -> tuple[float, bool]:
    """Fetch recent precipitation from Open-Meteo and compute anomaly vs seasonal norm."""
    if use_mock:
        return fallback_anomaly, True

    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
        "&daily=precipitation_sum&past_days=14&forecast_days=7&timezone=UTC"
    )
    try:
        with httpx.Client(timeout=3.0) as client:
            resp = client.get(url)
            resp.raise_for_status()
            precip = resp.json().get("daily", {}).get("precipitation_sum", [])
            valid = [float(x) for x in precip if x is not None]
            if valid:
                total_mm = sum(valid)
                # Expected 21-day seasonal baseline (~42mm in semi-arid corridors)
                anomaly = max(-70.0, min(80.0, round(((total_mm - 42.0) / 42.0) * 100.0, 1)))
                return anomaly, False
    except Exception:
        pass
    return fallback_anomaly, True


def compute_economic_pass_through(
    brent_usd_bbl: float,
    fx_depreciation_pct: float,
    oil_shock_pct: float = 0.0,
) -> tuple[float, float, float]:
    """Compute bounded commodity pass-through and truck freight multiplier.

    Returns:
        (effective_brent_usd, bounded_food_pass_through_pct, freight_multiplier)
    """
    effective_brent = round(brent_usd_bbl * (1.0 + oil_shock_pct / 100.0), 2)
    brent_delta_pct = ((effective_brent - BASELINE_BRENT_USD_BBL) / BASELINE_BRENT_USD_BBL) * 100.0

    # Baffes & Dennis (2013): ~0.25 long-run food price elasticity wrt crude oil (capped)
    bounded_food_pass_through_pct = round(
        max(-10.0, min(20.0, brent_delta_pct * OIL_TO_FOOD_ELASTICITY)), 2
    )

    # Dillon & Barrett (2016): fuel + FX depreciation drive inland transport spreads
    # Fuel share of truck operating cost ~42%; FX depreciation drives >50% of nominal fuel rise
    freight_multiplier = round(
        max(0.75, 1.0 + 0.42 * (brent_delta_pct / 100.0) + 0.55 * (fx_depreciation_pct / 100.0)),
        3,
    )
    return effective_brent, bounded_food_pass_through_pct, freight_multiplier


def compute_cost_loss_threshold(
    baseline_price: float,
    shock_price: float,
    normal_freight: float,
    surge_freight: float,
    holding_cost_hj: float,
    false_alarm_tolerance: float = 0.5,
) -> float:
    """Break-even probability threshold p* (Coughlan de Perez et al., 2015).

    Acting in Stage 1 saves (shock_price + surge_freight - baseline_price - normal_freight)
    when a shock occurs (prob p), but loses holding_cost_hj ("cost of acting in vain")
    when a false alarm occurs (prob 1 - p).

    Expected net benefit > 0  <=>  p * S - (1 - p) * h > 0  <=>  p > h / (S + h).
    Adjusted slightly by user's false_alarm_tolerance in [0, 1] (0.5 = risk-neutral).
    """
    gross_saving = max(0.05, (shock_price + surge_freight) - (baseline_price + normal_freight))
    neutral_p_star = holding_cost_hj / (gross_saving + holding_cost_hj)
    # Lower tolerance for false alarms raises p* (more conservative); higher tolerance lowers p*
    tolerance_shift = (0.5 - false_alarm_tolerance) * 0.22
    return round(max(0.08, min(0.85, neutral_p_star + tolerance_shift)), 3)


def build_corridor_entities(
    corridor: RegionCorridorId,
    cluster: AidCluster,
    timeline: HazardTimeline,
    mock_override: bool | None = None,
    oil_shock_pct: float = 0.0,
    holding_cost_multiplier: float = 1.0,
    false_alarm_tolerance: float = 0.5,
    warehouse_overrides: dict[str, float] | None = None,
) -> tuple[list[District], list[Warehouse], DataProvenance, bool]:
    """Build enriched District & Warehouse objects + provenance for a corridor."""
    use_mock = MOCK_MODE if mock_override is None else mock_override
    raw = load_raw_corridors()
    corridor_data = raw["corridors"][corridor]

    brent_val, brent_date, fred_mocked = fetch_fred_brent_spot(use_mock)
    fx_dep = float(corridor_data["fxDepreciationPct"])
    eff_brent, pass_through_pct, freight_mult = compute_economic_pass_through(
        brent_val, fx_dep, oil_shock_pct=oil_shock_pct
    )

    warehouses: list[Warehouse] = []
    for w in corridor_data["warehouses"]:
        if w["cluster"] != cluster:
            continue
        avail = float(w["availableKg"])
        if warehouse_overrides and w["id"] in warehouse_overrides:
            avail = max(0.0, warehouse_overrides[w["id"]])
        warehouses.append(
            Warehouse(
                id=w["id"],
                ngoName=w["ngoName"],
                hubName=w["hubName"],
                corridor=corridor,
                lat=w["lat"],
                lon=w["lon"],
                cluster=w["cluster"],
                fundingType=w["fundingType"],
                earmarkedDistrictId=w.get("earmarkedDistrictId"),
                capacityKg=float(w["capacityKg"]),
                availableKg=round(avail, 1),
                unitCostUsdKg=float(w["unitCostUsdKg"]),
            )
        )

    # Cluster demand/price scale factors so Medicine & Hygiene layers are realistic
    cluster_demand_scale = {"food": 1.0, "medicine": 0.14, "hygiene": 0.24}[cluster]
    cluster_price_scale = {"food": 1.0, "medicine": 3.4, "hygiene": 1.7}[cluster]

    districts: list[District] = []
    any_meteo_mocked = True
    for d in corridor_data["districts"]:
        # Only ping Open-Meteo for the first district in live mode to keep latency crisp,
        # or per-district with fast timeout.
        anomaly, meteo_mocked = fetch_open_meteo_anomaly(
            d["lat"], d["lon"], float(d["rainfallAnomalyPct"]), use_mock
        )
        any_meteo_mocked = any_meteo_mocked and meteo_mocked

        base_price = round(float(d["baselineStaplePriceUsdKg"]) * cluster_price_scale, 3)
        # Apply bounded oil elasticity pass-through to shock price
        eff_shock_mult = round(float(d["shockPriceMultiplier"]) * (1.0 + pass_through_pct / 100.0), 3)
        shock_price = base_price * eff_shock_mult
        holding_hj = round(float(d["holdingCostHjUsdKg"]) * cluster_price_scale * holding_cost_multiplier, 3)

        # Average distance from nearest warehouse for p* calculation
        if warehouses:
            min_dist = min(haversine_road_km(w.lat, w.lon, d["lat"], d["lon"]) for w in warehouses)
        else:
            min_dist = 350.0
        normal_freight = min_dist * BASE_FREIGHT_USD_PER_KG_KM * freight_mult
        surge_freight = normal_freight * SURGE_FREIGHT_MULTIPLIER

        p_star = compute_cost_loss_threshold(
            baseline_price=base_price,
            shock_price=shock_price,
            normal_freight=normal_freight,
            surge_freight=surge_freight,
            holding_cost_hj=holding_hj,
            false_alarm_tolerance=false_alarm_tolerance,
        )

        # Lag is 2 months in slow-onset drought levels, 1 month in sudden-onset differences
        lag_months = 2 if timeline == "slow_drought_2_4m" else 1

        districts.append(
            District(
                id=d["id"],
                name=d["name"],
                corridor=corridor,
                lat=d["lat"],
                lon=d["lon"],
                childrenUnder5AtRisk=int(d["childrenUnder5AtRisk"]),
                baselineDemandKg=round(float(d["baselineDemandKg"]) * cluster_demand_scale, 1),
                baselineStaplePriceUsdKg=base_price,
                shockPriceMultiplier=eff_shock_mult,
                droughtProb=float(d["droughtProb"]),
                suddenShockProb=float(d["suddenShockProb"]),
                holdingCostHjUsdKg=holding_hj,
                deprivationPenaltyMUsdKg=round(float(d["deprivationPenaltyMUsdKg"]) * cluster_price_scale, 2),
                costLossThresholdPStar=p_star,
                signalBreakdown=SignalBreakdown(
                    rainfallAnomalyPct=anomaly,
                    brentCrudeUsdBbl=eff_brent,
                    brentElasticityPassThroughPct=pass_through_pct,
                    fxDepreciationPct=fx_dep,
                    freightMultiplier=freight_mult,
                    lagMonths=lag_months,
                ),
            )
        )

    provenance = DataProvenance(
        fredSeriesId="DCOILBRENTEU",
        fredBrentDate=brent_date,
        fredBrentUsdBbl=eff_brent,
        hdxDatasetLabel=raw["provenance"]["hdxDatasetLabel"],
        openMeteoUpdatedAt=(
            raw["provenance"]["openMeteoUpdatedAt"]
            if use_mock
            else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        ),
    )

    is_mocked = use_mock or (fred_mocked and any_meteo_mocked)
    return districts, warehouses, provenance, is_mocked

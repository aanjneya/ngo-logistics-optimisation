"""Monte Carlo Backtest: Quantifying the Impact of the NGO Surplus-Sharing Network.

Compares on the exact same 2,000 correlated seasons (1,000 North India + 1,000 Kenya):
1. Reactive Baseline
2. AegisAid Single-Player (no network sharing — unused stock pays full spoilage/holding h_j)
3. AegisAid + Lateral Crisis Swaps (surplus from false-alarm districts shipped to shocked districts with unmet demand)
4. AegisAid + Full Partner Network (lateral swaps + 40% routine school-kitchen/clinic absorption before expiry)

Run:
    PYTHONPATH=. backend/.venv/bin/python -m backend.backtest_network
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np

from .backtest import _alloc_from_routes, _normal_cdf, _realized_cost
from .config import BASE_FREIGHT_USD_PER_KG_KM, SURGE_FREIGHT_MULTIPLIER
from .models import OptimizeRequest
from .signals import build_corridor_entities, haversine_road_km, load_raw_corridors
from .solver import _effective_hazard_prob, _solve_stochastic_lp

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "data" / "backtest_network_results.json"


def _apply_network_sharing(
    alloc_matrix: np.ndarray,
    shock_occurred: list[bool],
    districts,
    warehouses,
    demands: list[float],
    normal_freight: np.ndarray,
    realized_surge_unit: list[float],
    baseline_cost_no_network: float,
    baseline_fa_loss: float,
    routine_absorption_rate: float = 0.0,
) -> tuple[float, float, float]:
    """Simulate post-realization intra-corridor NGO surplus sharing before expiry.

    Returns: (new_total_cost, new_false_alarm_loss, kg_shared_across_network)
    """
    n_d = len(districts)
    surplus_kg = [0.0] * n_d
    unmet_kg = [0.0] * n_d
    avg_fa_unit = [0.0] * n_d

    for j, d in enumerate(districts):
        pre_pos = float(np.sum(alloc_matrix[:, j]))
        if shock_occurred[j]:
            unmet_kg[j] = max(0.0, demands[j] - pre_pos)
        elif pre_pos > 1e-6:
            surplus_kg[j] = pre_pos
            # Weighted average false-alarm unit cost for stock sitting in district j
            fa_num = 0.0
            for i in range(len(warehouses)):
                q = float(alloc_matrix[i, j])
                if q > 1e-6:
                    fa_num += q * (d.holdingCostHjUsdKg + 0.35 * float(normal_freight[i, j]))
            avg_fa_unit[j] = fa_num / pre_pos

    total_savings_from_network = 0.0
    fa_saved = 0.0
    kg_shared = 0.0

    # 1. Lateral crisis swaps: move false-alarm surplus to shocked districts with unmet demand
    # Sort pairs by shortest road distance (closest partner first)
    pairs = []
    for j in range(n_d):
        if surplus_kg[j] <= 1e-6:
            continue
        for k in range(n_d):
            if unmet_kg[k] <= 1e-6 or j == k:
                continue
            dkm = haversine_road_km(districts[j].lat, districts[j].lon, districts[k].lat, districts[k].lon)
            pairs.append((dkm, j, k))
    pairs.sort(key=lambda x: x[0])

    for dkm, j, k in pairs:
        if surplus_kg[j] <= 1e-6 or unmet_kg[k] <= 1e-6:
            continue
        f_mult = districts[k].signalBreakdown.freightMultiplier
        transfer_freight = dkm * BASE_FREIGHT_USD_PER_KG_KM * f_mult
        # Value gained per kg swapped: avoid Stage-2 surge in k + avoid holding/spoilage in j - transfer freight - baseline unit cost
        stage1_ref = districts[j].baselineStaplePriceUsdKg
        net_gain_per_kg = (realized_surge_unit[k] - stage1_ref) + avg_fa_unit[j] - transfer_freight
        if net_gain_per_kg <= 0:
            continue
        qty = min(surplus_kg[j], unmet_kg[k])
        surplus_kg[j] -= qty
        unmet_kg[k] -= qty
        kg_shared += qty
        total_savings_from_network += qty * net_gain_per_kg
        fa_saved += qty * avg_fa_unit[j]

    # 2. Routine partner absorption: nearby kitchens/clinics absorb near-expiry surplus locally (~45 km transfer)
    if routine_absorption_rate > 0:
        local_transfer_freight = 45.0 * BASE_FREIGHT_USD_PER_KG_KM
        for j in range(n_d):
            if surplus_kg[j] <= 1e-6:
                continue
            absorbed = surplus_kg[j] * routine_absorption_rate
            avoided_spoilage = max(0.0, avg_fa_unit[j] - local_transfer_freight)
            total_savings_from_network += absorbed * avoided_spoilage
            fa_saved += absorbed * avoided_spoilage
            kg_shared += absorbed

    new_total = max(0.0, baseline_cost_no_network - total_savings_from_network)
    new_fa = max(0.0, baseline_fa_loss - fa_saved)
    return new_total, new_fa, kg_shared


def run_network_backtest(corridor: str, n_seasons: int = 1000, seed: int = 101, rho: float = 0.55) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    raw = load_raw_corridors()
    kg_per_child = float(raw["corridors"][corridor].get("kgPerChildMonth", 15.0))
    base_d, _, _, _ = build_corridor_entities(corridor=corridor, cluster="food", timeline="slow_drought_2_4m", mock_override=True)  # type: ignore[arg-type]
    cost_per_child = max(3.0, kg_per_child * (sum(d.baselineStaplePriceUsdKg for d in base_d) / len(base_d)))

    react_c, single_c, lateral_c, fullnet_c = [], [], [], []
    single_fa, lateral_fa, fullnet_fa = [], [], []
    kg_lateral_list, kg_fullnet_list = [], []
    calm_idx = []

    for s in range(n_seasons):
        timeline = "slow_drought_2_4m" if rng.random() < 0.65 else "sudden_shock_1_6w"
        oil_shock = float(np.clip(rng.normal(0.0, 18.0), -25.0, 50.0))
        shock_delta = float(np.clip(rng.normal(5.0, 18.0), -25.0, 55.0))

        districts, warehouses, _, _ = build_corridor_entities(
            corridor=corridor,  # type: ignore[arg-type]
            cluster="food",
            timeline=timeline,  # type: ignore[arg-type]
            oil_shock_pct=oil_shock,
            mock_override=True,
        )
        n_w, n_d = len(warehouses), len(districts)
        req = OptimizeRequest(
            corridor=corridor,  # type: ignore[arg-type]
            cluster="food",
            timeline=timeline,  # type: ignore[arg-type]
            shockDeltaPct=shock_delta,
            holdingCostMultiplier=1.0,
            falseAlarmTolerance=0.5,
            oilShockPct=oil_shock,
            mock=True,
        )

        true_probs = [_effective_hazard_prob(d, req) for d in districts]
        demand_mult = max(0.6, 1.0 + (shock_delta / 100.0) * 0.55)
        demands = [round(d.baselineDemandKg * demand_mult, 1) for d in districts]

        normal_freight = np.zeros((n_w, n_d), dtype=float)
        realized_surge = []
        for j, d in enumerate(districts):
            f_mult = d.signalBreakdown.freightMultiplier
            for i, w in enumerate(warehouses):
                normal_freight[i, j] = haversine_road_km(w.lat, w.lon, d.lat, d.lon) * BASE_FREIGHT_USD_PER_KG_KM * f_mult
            min_f = float(np.min(normal_freight[:, j]))
            price_noise = float(np.clip(rng.normal(1.0, 0.12), 0.75, 1.35))
            raw_surge = d.baselineStaplePriceUsdKg * d.shockPriceMultiplier * price_noise + min_f * SURGE_FREIGHT_MULTIPLIER
            realized_surge.append(min(raw_surge, d.deprivationPenaltyMUsdKg))

        res = _solve_stochastic_lp(districts, warehouses, req, enforce_earmarking=True)
        alloc = _alloc_from_routes(res.routes, warehouses, districts)
        alloc_zero = np.zeros((n_w, n_d), dtype=float)

        common_z = float(rng.normal(0.0, 1.0))
        shock_occurred = [
            _normal_cdf(math.sqrt(rho) * common_z + math.sqrt(1.0 - rho) * float(rng.normal(0.0, 1.0))) < p
            for p in true_probs
        ]
        if sum(shock_occurred) / n_d <= 0.25:
            calm_idx.append(s)

        c_r, _, _ = _realized_cost(alloc_zero, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge)
        c_s, _, fa_s = _realized_cost(alloc, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge)
        c_lat, fa_lat, kg_lat = _apply_network_sharing(
            alloc, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge, c_s, fa_s, routine_absorption_rate=0.0
        )
        c_net, fa_net, kg_net = _apply_network_sharing(
            alloc, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge, c_s, fa_s, routine_absorption_rate=0.45
        )

        react_c.append(c_r)
        single_c.append(c_s)
        lateral_c.append(c_lat)
        fullnet_c.append(c_net)
        single_fa.append(fa_s)
        lateral_fa.append(fa_lat)
        fullnet_fa.append(fa_net)
        kg_lateral_list.append(kg_lat)
        kg_fullnet_list.append(kg_net)

    r_arr, s_arr, l_arr, f_arr = map(np.array, (react_c, single_c, lateral_c, fullnet_c))
    fa_s_arr, fa_l_arr, fa_f_arr = map(np.array, (single_fa, lateral_fa, fullnet_fa))

    return {
        "corridor": corridor,
        "seasons": n_seasons,
        "singlePlayer": {
            "meanCostUsd": round(float(np.mean(s_arr)), 0),
            "savingsVsReactivePct": round(float(np.sum(r_arr - s_arr) / np.sum(r_arr) * 100), 1),
            "winRateVsReactivePct": round(float(np.mean(s_arr <= r_arr + 1e-6) * 100), 1),
            "meanFalseAlarmLossUsd": round(float(np.mean(fa_s_arr)), 0),
            "p5TailVsReactiveUsd": round(float(np.percentile(r_arr - s_arr, 5)), 0),
            "calmMeanCostUsd": round(float(np.mean(s_arr[calm_idx])), 0),
        },
        "lateralCrisisSwapsOnly": {
            "meanCostUsd": round(float(np.mean(l_arr)), 0),
            "savingsVsReactivePct": round(float(np.sum(r_arr - l_arr) / np.sum(r_arr) * 100), 1),
            "winRateVsReactivePct": round(float(np.mean(l_arr <= r_arr + 1e-6) * 100), 1),
            "meanFalseAlarmLossUsd": round(float(np.mean(fa_l_arr)), 0),
            "falseAlarmCutVsSinglePct": round(float((1.0 - np.sum(fa_l_arr) / max(1.0, np.sum(fa_s_arr))) * 100), 1),
            "p5TailVsReactiveUsd": round(float(np.percentile(r_arr - l_arr, 5)), 0),
            "meanTonnesRescuedPerSeason": round(float(np.mean(kg_lateral_list)) / 1000.0, 1),
            "extraChildrenFromNetwork": int(round(float(np.mean(s_arr - l_arr)) / cost_per_child)),
        },
        "fullPartnerNetwork": {
            "meanCostUsd": round(float(np.mean(f_arr)), 0),
            "savingsVsReactivePct": round(float(np.sum(r_arr - f_arr) / np.sum(r_arr) * 100), 1),
            "winRateVsReactivePct": round(float(np.mean(f_arr <= r_arr + 1e-6) * 100), 1),
            "meanFalseAlarmLossUsd": round(float(np.mean(fa_f_arr)), 0),
            "falseAlarmCutVsSinglePct": round(float((1.0 - np.sum(fa_f_arr) / max(1.0, np.sum(fa_s_arr))) * 100), 1),
            "p5TailVsReactiveUsd": round(float(np.percentile(r_arr - f_arr, 5)), 0),
            "calmMeanCostUsd": round(float(np.mean(f_arr[calm_idx])), 0),
            "meanTonnesRescuedPerSeason": round(float(np.mean(kg_fullnet_list)) / 1000.0, 1),
            "extraChildrenFromNetwork": int(round(float(np.mean(s_arr - f_arr)) / cost_per_child)),
        },
    }


def main() -> None:
    out = {
        "south_asia_up_bihar": run_network_backtest("south_asia_up_bihar", n_seasons=1000, seed=101),
        "east_africa_kenya": run_network_backtest("east_africa_kenya", n_seasons=1000, seed=202),
    }
    OUT_PATH.write_text(json.dumps(out, indent=2), encoding="utf-8")
    for k, v in out.items():
        sp, lat, fn = v["singlePlayer"], v["lateralCrisisSwapsOnly"], v["fullPartnerNetwork"]
        print(f"\n=== {k} (1,000 seasons) ===")
        print(f"  Single-Player (No Network): Savings={sp['savingsVsReactivePct']}% | Win={sp['winRateVsReactivePct']}% | FA Loss=${sp['meanFalseAlarmLossUsd']:,.0f} | P5 Tail=${sp['p5TailVsReactiveUsd']:,.0f}")
        print(f"  + Lateral Crisis Swaps:     Savings={lat['savingsVsReactivePct']}% | Win={lat['winRateVsReactivePct']}% | FA Loss=${lat['meanFalseAlarmLossUsd']:,.0f} (-{lat['falseAlarmCutVsSinglePct']}%) | P5 Tail=${lat['p5TailVsReactiveUsd']:,.0f} | Rescued={lat['meanTonnesRescuedPerSeason']}t/season (+{lat['extraChildrenFromNetwork']:,} kids)")
        print(f"  + Full Partner Network:     Savings={fn['savingsVsReactivePct']}% | Win={fn['winRateVsReactivePct']}% | FA Loss=${fn['meanFalseAlarmLossUsd']:,.0f} (-{fn['falseAlarmCutVsSinglePct']}%) | P5 Tail=${fn['p5TailVsReactiveUsd']:,.0f} | Rescued={fn['meanTonnesRescuedPerSeason']}t/season (+{fn['extraChildrenFromNetwork']:,} kids)")


if __name__ == "__main__":
    main()

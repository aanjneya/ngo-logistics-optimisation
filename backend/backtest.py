"""Monte Carlo & Adversarial Stress-Test Backtest Suite for AegisAid Two-Stage Stochastic LP.

Evaluates realized out-of-sample costs across 2,000 correlated regional seasons
(1,000 North India UP & Bihar + 1,000 East Africa Kenya) plus adversarial
forecast-miscalibration and compound-shock stress tests.

Run:
    PYTHONPATH=. backend/.venv/bin/python backend/backtest.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
from scipy.optimize import linprog

from .config import BASE_FREIGHT_USD_PER_KG_KM, SURGE_FREIGHT_MULTIPLIER
from .models import OptimizeRequest
from .signals import build_corridor_entities, haversine_road_km, load_raw_corridors
from .solver import _effective_hazard_prob, _solve_stochastic_lp

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "data" / "backtest_results.json"


def _normal_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _solve_naive_always_ship(
    districts,
    warehouses,
    demands: list[float],
    dist_km: np.ndarray,
    normal_freight: np.ndarray,
    enforce_earmarking: bool = True,
) -> np.ndarray:
    """Naive strategy: greedily pre-position as much stock as possible ignoring p vs p*."""
    n_w = len(warehouses)
    n_d = len(districts)
    n_x = n_w * n_d
    # Maximize shipped kg (negative huge reward) with tie-breaking by lowest stage-1 unit cost
    c = np.zeros(n_x, dtype=float)
    bounds = []
    for i, w in enumerate(warehouses):
        for j, d in enumerate(districts):
            idx = i * n_d + j
            c[idx] = -10.0 + (w.unitCostUsdKg + normal_freight[i, j])
            if enforce_earmarking and w.fundingType == "earmarked" and w.earmarkedDistrictId != d.id:
                bounds.append((0.0, 0.0))
            else:
                bounds.append((0.0, None))

    a_ub = []
    b_ub = []
    for i, w in enumerate(warehouses):
        row = np.zeros(n_x, dtype=float)
        for j in range(n_d):
            row[i * n_d + j] = 1.0
        a_ub.append(row)
        b_ub.append(w.availableKg)
    for j in range(n_d):
        row = np.zeros(n_x, dtype=float)
        for i in range(n_w):
            row[i * n_d + j] = 1.0
        a_ub.append(row)
        b_ub.append(demands[j])

    res = linprog(c=c, A_ub=np.array(a_ub), b_ub=np.array(b_ub), bounds=bounds, method="highs")
    if not res.success or res.x is None:
        return np.zeros((n_w, n_d), dtype=float)
    return res.x.reshape((n_w, n_d))


def _realized_cost(
    alloc_matrix: np.ndarray,
    shock_occurred: list[bool],
    districts,
    warehouses,
    demands: list[float],
    normal_freight: np.ndarray,
    realized_surge_unit: list[float],
) -> tuple[float, float, float]:
    """Compute exact realized cost (USD), stage-1 spend (USD), and false-alarm loss (USD)."""
    n_w, n_d = alloc_matrix.shape
    total_cost = 0.0
    stage1_spend = 0.0
    false_alarm_loss = 0.0

    for j, d in enumerate(districts):
        pre_pos_kg = float(np.sum(alloc_matrix[:, j]))
        for i, w in enumerate(warehouses):
            qty = float(alloc_matrix[i, j])
            if qty <= 1e-6:
                continue
            unit_freight = float(normal_freight[i, j])
            stage1_unit = w.unitCostUsdKg + unit_freight
            stage1_spend += qty * stage1_unit
            if shock_occurred[j]:
                total_cost += qty * stage1_unit
            else:
                # False alarm: holding/spoilage + 35% return/redistribution freight
                fa_cost = qty * (d.holdingCostHjUsdKg + 0.35 * unit_freight)
                total_cost += fa_cost
                false_alarm_loss += fa_cost

        if shock_occurred[j]:
            unmet_kg = max(0.0, demands[j] - pre_pos_kg)
            total_cost += unmet_kg * realized_surge_unit[j]

    return total_cost, stage1_spend, false_alarm_loss


def _alloc_from_routes(routes, warehouses, districts) -> np.ndarray:
    w_idx = {w.id: i for i, w in enumerate(warehouses)}
    d_idx = {d.id: j for j, d in enumerate(districts)}
    mat = np.zeros((len(warehouses), len(districts)), dtype=float)
    for r in routes:
        if r.fromWarehouseId in w_idx and r.toDistrictId in d_idx:
            mat[w_idx[r.fromWarehouseId], d_idx[r.toDistrictId]] += r.quantityKg
    return mat


def run_corridor_backtest(
    corridor: str,
    n_seasons: int = 1000,
    seed: int = 42,
    prob_bias: float = 0.0,
    prob_noise_std: float = 0.0,
    fixed_oil_shock_pct: float | None = None,
    fixed_shock_delta_pct: float | None = None,
    rho: float = 0.55,
) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    raw = load_raw_corridors()
    kg_per_child_month = float(raw["corridors"][corridor].get("kgPerChildMonth", 15.0))

    # Load base state (mocked=True for deterministic reproducible offline runs)
    base_districts, _, _, _ = build_corridor_entities(
        corridor=corridor,  # type: ignore[arg-type]
        cluster="food",
        timeline="slow_drought_2_4m",
        mock_override=True,
    )
    avg_unit = sum(d.baselineStaplePriceUsdKg for d in base_districts) / len(base_districts)
    cost_per_child = max(3.0, kg_per_child_month * avg_unit)

    reactive_costs = []
    naive_costs = []
    aegis_earmarked_costs = []
    aegis_flexible_costs = []
    aegis_earmarked_s1 = []
    aegis_flexible_s1 = []
    aegis_fa_losses = []
    naive_fa_losses = []
    regime_tags = []  # "calm", "moderate", "severe"

    for s in range(n_seasons):
        timeline = "slow_drought_2_4m" if rng.random() < 0.65 else "sudden_shock_1_6w"
        oil_shock = (
            fixed_oil_shock_pct
            if fixed_oil_shock_pct is not None
            else float(np.clip(rng.normal(0.0, 18.0), -25.0, 50.0))
        )
        shock_delta = (
            fixed_shock_delta_pct
            if fixed_shock_delta_pct is not None
            else float(np.clip(rng.normal(5.0, 18.0), -25.0, 55.0))
        )

        districts, warehouses, _, _ = build_corridor_entities(
            corridor=corridor,  # type: ignore[arg-type]
            cluster="food",
            timeline=timeline,  # type: ignore[arg-type]
            oil_shock_pct=oil_shock,
            mock_override=True,
        )
        n_w, n_d = len(warehouses), len(districts)

        req_true = OptimizeRequest(
            corridor=corridor,  # type: ignore[arg-type]
            cluster="food",
            timeline=timeline,  # type: ignore[arg-type]
            shockDeltaPct=shock_delta,
            holdingCostMultiplier=1.0,
            falseAlarmTolerance=0.5,
            oilShockPct=oil_shock,
            mock=True,
        )

        # True underlying shock probabilities
        true_probs = [_effective_hazard_prob(d, req_true) for d in districts]
        demand_mult = max(0.6, 1.0 + (shock_delta / 100.0) * 0.55)
        demands = [round(d.baselineDemandKg * demand_mult, 1) for d in districts]

        # Build freight and realized surge cost (with +-12% real-world market price noise)
        dist_km = np.zeros((n_w, n_d), dtype=float)
        normal_freight = np.zeros((n_w, n_d), dtype=float)
        realized_surge_unit = []
        for j, d in enumerate(districts):
            f_mult = d.signalBreakdown.freightMultiplier
            for i, w in enumerate(warehouses):
                dkm = haversine_road_km(w.lat, w.lon, d.lat, d.lon)
                dist_km[i, j] = dkm
                normal_freight[i, j] = dkm * BASE_FREIGHT_USD_PER_KG_KM * f_mult
            min_f = float(np.min(normal_freight[:, j]))
            price_noise = float(np.clip(rng.normal(1.0, 0.12), 0.75, 1.35))
            raw_surge = d.baselineStaplePriceUsdKg * d.shockPriceMultiplier * price_noise + min_f * SURGE_FREIGHT_MULTIPLIER
            realized_surge_unit.append(min(raw_surge, d.deprivationPenaltyMUsdKg))

        # Apply forecast bias/noise to the districts seen by the solver (testing miscalibration)
        solver_districts = []
        for j, d in enumerate(districts):
            d_copy = d.model_copy(deep=True)
            noise = float(rng.normal(0.0, prob_noise_std)) if prob_noise_std > 0 else 0.0
            if timeline == "slow_drought_2_4m":
                d_copy.droughtProb = float(np.clip(d.droughtProb + prob_bias + noise, 0.03, 0.97))
            else:
                d_copy.suddenShockProb = float(np.clip(d.suddenShockProb + prob_bias + noise, 0.03, 0.97))
            solver_districts.append(d_copy)

        # Solve Stage-1 plans BEFORE realizing the season shock
        res_earmarked = _solve_stochastic_lp(solver_districts, warehouses, req_true, enforce_earmarking=True)
        res_flexible = _solve_stochastic_lp(solver_districts, warehouses, req_true, enforce_earmarking=False)

        alloc_earmarked = _alloc_from_routes(res_earmarked.routes, warehouses, districts)
        alloc_flexible = _alloc_from_routes(res_flexible.routes, warehouses, districts)
        alloc_naive = _solve_naive_always_ship(districts, warehouses, demands, dist_km, normal_freight, True)
        alloc_zero = np.zeros((n_w, n_d), dtype=float)

        # Realize spatially correlated regional shock outcomes (Gaussian copula, rho=0.55)
        common_z = float(rng.normal(0.0, 1.0))
        shock_occurred: list[bool] = []
        for p_true in true_probs:
            z_j = math.sqrt(rho) * common_z + math.sqrt(1.0 - rho) * float(rng.normal(0.0, 1.0))
            u_j = _normal_cdf(z_j)
            shock_occurred.append(u_j < p_true)

        frac_hit = sum(shock_occurred) / n_d
        if frac_hit <= 0.25:
            regime_tags.append("calm")
        elif frac_hit <= 0.65:
            regime_tags.append("moderate")
        else:
            regime_tags.append("severe")

        c_react, _, _ = _realized_cost(alloc_zero, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge_unit)
        c_naive, _, fa_naive = _realized_cost(alloc_naive, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge_unit)
        c_earm, s1_earm, fa_earm = _realized_cost(alloc_earmarked, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge_unit)
        c_flex, s1_flex, _ = _realized_cost(alloc_flexible, shock_occurred, districts, warehouses, demands, normal_freight, realized_surge_unit)

        reactive_costs.append(c_react)
        naive_costs.append(c_naive)
        aegis_earmarked_costs.append(c_earm)
        aegis_flexible_costs.append(c_flex)
        aegis_earmarked_s1.append(s1_earm)
        aegis_flexible_s1.append(s1_flex)
        aegis_fa_losses.append(fa_earm)
        naive_fa_losses.append(fa_naive)

    r_arr = np.array(reactive_costs)
    n_arr = np.array(naive_costs)
    e_arr = np.array(aegis_earmarked_costs)
    f_arr = np.array(aegis_flexible_costs)
    s1_e = np.array(aegis_earmarked_s1)
    s1_f = np.array(aegis_flexible_s1)
    fa_e = np.array(aegis_fa_losses)
    fa_n = np.array(naive_fa_losses)

    sav_earm = r_arr - e_arr
    sav_flex = r_arr - f_arr
    earm_opp = e_arr - f_arr

    # Portfolio-level Return per $1 Stage-1 invested (total realized savings / total stage1 spend + 1)
    roi_earm = 1.0 + float(np.sum(sav_earm)) / max(1.0, float(np.sum(s1_e)))
    roi_flex = 1.0 + float(np.sum(sav_flex)) / max(1.0, float(np.sum(s1_f)))

    # Regime breakdown
    regimes = {}
    for tag in ("calm", "moderate", "severe"):
        idx = [i for i, t in enumerate(regime_tags) if t == tag]
        if not idx:
            continue
        regimes[tag] = {
            "seasons": len(idx),
            "meanReactiveUsd": round(float(np.mean(r_arr[idx])), 0),
            "meanNaiveAlwaysShipUsd": round(float(np.mean(n_arr[idx])), 0),
            "meanAegisEarmarkedUsd": round(float(np.mean(e_arr[idx])), 0),
            "meanAegisFlexibleUsd": round(float(np.mean(f_arr[idx])), 0),
            "aegisBeatsNaivePct": round(float(np.mean(e_arr[idx] <= n_arr[idx] + 1e-6) * 100), 1),
            "aegisBeatsReactivePct": round(float(np.mean(e_arr[idx] <= r_arr[idx] + 1e-6) * 100), 1),
        }

    # Tail risk (5th percentile savings vs reactive; negative = worst-case false-alarm net cost)
    p5_sav_earm = float(np.percentile(sav_earm, 5))
    cvar5_earm = float(np.mean(sav_earm[sav_earm <= p5_sav_earm]))
    p5_sav_naive = float(np.percentile(r_arr - n_arr, 5))

    return {
        "corridor": corridor,
        "seasons": n_seasons,
        "spatialCorrelationRho": rho,
        "meanReactiveCostUsd": round(float(np.mean(r_arr)), 0),
        "meanNaiveAlwaysShipCostUsd": round(float(np.mean(n_arr)), 0),
        "meanAegisEarmarkedCostUsd": round(float(np.mean(e_arr)), 0),
        "meanAegisFlexibleCostUsd": round(float(np.mean(f_arr)), 0),
        "meanSavingsEarmarkedUsd": round(float(np.mean(sav_earm)), 0),
        "meanSavingsEarmarkedPct": round(float(np.sum(sav_earm) / max(1.0, np.sum(r_arr)) * 100), 1),
        "meanSavingsFlexibleUsd": round(float(np.mean(sav_flex)), 0),
        "meanSavingsFlexiblePct": round(float(np.sum(sav_flex) / max(1.0, np.sum(r_arr)) * 100), 1),
        "portfolioRoiEarmarked": round(roi_earm, 2),
        "portfolioRoiFlexible": round(roi_flex, 2),
        "winRateVsReactivePct": round(float(np.mean(e_arr <= r_arr + 1e-6) * 100), 1),
        "winRateFlexibleVsReactivePct": round(float(np.mean(f_arr <= r_arr + 1e-6) * 100), 1),
        "winRateVsNaiveAlwaysShipPct": round(float(np.mean(e_arr <= n_arr + 1e-6) * 100), 1),
        "meanExtraChildrenEarmarked": int(round(float(np.mean(sav_earm)) / cost_per_child)),
        "meanExtraChildrenFlexible": int(round(float(np.mean(sav_flex)) / cost_per_child)),
        "meanEarmarkingOppCostChildren": int(round(float(np.mean(earm_opp)) / cost_per_child)),
        "meanFalseAlarmLossAegisUsd": round(float(np.mean(fa_e)), 0),
        "meanFalseAlarmLossNaiveUsd": round(float(np.mean(fa_n)), 0),
        "falseAlarmLossReductionPct": round(float((1.0 - np.sum(fa_e) / max(1.0, np.sum(fa_n))) * 100), 1),
        "p5TailNetSavingsAegisUsd": round(p5_sav_earm, 0),
        "cvar5TailNetSavingsAegisUsd": round(cvar5_earm, 0),
        "p5TailNetSavingsNaiveUsd": round(p5_sav_naive, 0),
        "regimes": regimes,
    }


def main() -> None:
    print("Running 2,000-season Monte Carlo backtests + 2,000 adversarial stress tests...")
    results: dict[str, Any] = {
        "methodology": {
            "solver": "Two-Stage Stochastic LP (scipy.optimize.linprog, HiGHS)",
            "spatialCorrelationRho": 0.55,
            "priceNoiseStdPct": 12.0,
            "oilShockStdPct": 18.0,
            "totalSimulatedCorridorSeasons": 4000,
        },
        "corridors": {
            "south_asia_up_bihar": run_corridor_backtest("south_asia_up_bihar", n_seasons=1000, seed=101),
            "east_africa_kenya": run_corridor_backtest("east_africa_kenya", n_seasons=1000, seed=202),
        },
        "stressTests": {
            "overconfident_forecast_plus15pct": run_corridor_backtest(
                "south_asia_up_bihar", n_seasons=500, seed=303, prob_bias=0.15
            ),
            "underconfident_forecast_minus15pct": run_corridor_backtest(
                "south_asia_up_bihar", n_seasons=500, seed=404, prob_bias=-0.15
            ),
            "noisy_forecast_std20pct": run_corridor_backtest(
                "south_asia_up_bihar", n_seasons=500, seed=505, prob_noise_std=0.20
            ),
            "compound_crisis_oil35_drought25": run_corridor_backtest(
                "east_africa_kenya",
                n_seasons=500,
                seed=606,
                fixed_oil_shock_pct=35.0,
                fixed_shock_delta_pct=25.0,
            ),
        },
    }

    OUT_PATH.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"\nSaved full results to {OUT_PATH}\n")

    for name, r in results["corridors"].items():
        print(f"=== {name} ({r['seasons']} seasons, rho={r['spatialCorrelationRho']}) ===")
        print(
            f"  Reactive: ${r['meanReactiveCostUsd']:,.0f} | Naive Always-Ship: ${r['meanNaiveAlwaysShipCostUsd']:,.0f} | "
            f"Aegis Earmarked: ${r['meanAegisEarmarkedCostUsd']:,.0f} (-{r['meanSavingsEarmarkedPct']}%) | "
            f"Aegis Flexible: ${r['meanAegisFlexibleCostUsd']:,.0f} (-{r['meanSavingsFlexiblePct']}%)"
        )
        print(
            f"  Portfolio ROI: {r['portfolioRoiEarmarked']}x (Earmarked) / {r['portfolioRoiFlexible']}x (Flexible) | "
            f"Win vs Reactive: {r['winRateVsReactivePct']}% | Win vs Naive: {r['winRateVsNaiveAlwaysShipPct']}%"
        )
        print(
            f"  Extra children/season: +{r['meanExtraChildrenEarmarked']:,} (Earmarked) / +{r['meanExtraChildrenFlexible']:,} (Flexible) | "
            f"Earmarking Opp Cost: +{r['meanEarmarkingOppCostChildren']:,} kids"
        )
        print(
            f"  False-alarm loss: Aegis ${r['meanFalseAlarmLossAegisUsd']:,.0f} vs Naive ${r['meanFalseAlarmLossNaiveUsd']:,.0f} "
            f"(-{r['falseAlarmLossReductionPct']}%) | P5 tail vs Reactive: Aegis ${r['p5TailNetSavingsAegisUsd']:,.0f} vs Naive ${r['p5TailNetSavingsNaiveUsd']:,.0f}"
        )
        for reg, rv in r["regimes"].items():
            print(
                f"    [{reg:8s} n={rv['seasons']:3d}] React=${rv['meanReactiveUsd']:,.0f} Naive=${rv['meanNaiveAlwaysShipUsd']:,.0f} "
                f"Aegis=${rv['meanAegisEarmarkedUsd']:,.0f} Flex=${rv['meanAegisFlexibleUsd']:,.0f} "
                f"(Aegis<=Naive: {rv['aegisBeatsNaivePct']}%, Aegis<=React: {rv['aegisBeatsReactivePct']}%)"
            )

    print("\n=== ADVERSARIAL STRESS TESTS (500 seasons each) ===")
    for name, r in results["stressTests"].items():
        print(
            f"  {name:36s}: Savings={r['meanSavingsEarmarkedPct']:5.1f}% | "
            f"ROI={r['portfolioRoiEarmarked']:.2f}x | WinVsReact={r['winRateVsReactivePct']:5.1f}% | "
            f"P5 Tail=${r['p5TailNetSavingsAegisUsd']:,.0f}"
        )


if __name__ == "__main__":
    main()

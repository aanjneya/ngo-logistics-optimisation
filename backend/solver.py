"""Two-Stage Stochastic Linear Program + Cost-Loss Trigger + Earmarking Dual-Run.

References:
- Rawls & Turnquist (2010): Two-stage stochastic humanitarian pre-positioning
- Coughlan de Perez et al. (2015); Lopez et al. (2020): Forecast-based Financing cost-loss trigger p*
- Besiou, Pedraza-Martinez, & Van Wassenhove (2014, 2024): Earmarked vs. flexible funding constraints
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.optimize import linprog

from .config import BASE_FREIGHT_USD_PER_KG_KM, SURGE_FREIGHT_MULTIPLIER
from .models import (
    Benchmarks,
    DataProvenance,
    DispatchRoute,
    District,
    DistrictDecision,
    OptimizeRequest,
    OptimizeResponse,
    SolverMetrics,
    Warehouse,
)
from .signals import haversine_road_km, load_raw_corridors


@dataclass
class _SingleRunResult:
    routes: list[DispatchRoute]
    decisions: list[DistrictDecision]
    stage1_spend_usd: float
    expected_stage2_recourse_usd: float
    total_stochastic_cost_usd: float
    reactive_baseline_cost_usd: float


def _effective_hazard_prob(district: District, req: OptimizeRequest) -> float:
    base_p = district.droughtProb if req.timeline == "slow_drought_2_4m" else district.suddenShockProb
    # Shock slider shifts effective crisis probability smoothly within [0.05, 0.96]
    shifted = base_p + (req.shockDeltaPct / 100.0) * 0.45
    return round(max(0.05, min(0.96, shifted)), 3)


def _solve_stochastic_lp(
    districts: list[District],
    warehouses: list[Warehouse],
    req: OptimizeRequest,
    enforce_earmarking: bool,
) -> _SingleRunResult:
    n_w = len(warehouses)
    n_d = len(districts)
    if n_w == 0 or n_d == 0:
        return _SingleRunResult([], [], 0.0, 0.0, 0.0, 0.0)

    # Decision vector z = [x_{0,0}, ..., x_{n_w-1, n_d-1}, y_0, ..., y_{n_d-1}]
    # x_{ij} >= 0 : Stage 1 pre-positioned quantity (kg) from warehouse i to district j
    # y_j >= 0    : Stage 2 unmet crisis demand (kg) procured via emergency surge if shock occurs
    n_x = n_w * n_d
    n_vars = n_x + n_d

    # Risk-attitude multiplier on false-alarm holding cost from falseAlarmTolerance in [0,1]
    # 0.5 -> 1.0x (risk-neutral), 0.0 -> 1.5x (conservative), 1.0 -> 0.5x (aggressive)
    fa_penalty_mult = 1.5 - req.falseAlarmTolerance

    # Demand scaling from shock slider
    demand_mult = max(0.6, 1.0 + (req.shockDeltaPct / 100.0) * 0.55)

    probs = [_effective_hazard_prob(d, req) for d in districts]
    demands = [round(d.baselineDemandKg * demand_mult, 1) for d in districts]

    dist_km = np.zeros((n_w, n_d), dtype=float)
    normal_freight = np.zeros((n_w, n_d), dtype=float)
    surge_unit_cost = np.zeros(n_d, dtype=float)
    p_stars = np.zeros(n_d, dtype=float)

    for j, d in enumerate(districts):
        f_mult = d.signalBreakdown.freightMultiplier
        for i, w in enumerate(warehouses):
            dkm = haversine_road_km(w.lat, w.lon, d.lat, d.lon)
            dist_km[i, j] = dkm
            normal_freight[i, j] = dkm * BASE_FREIGHT_USD_PER_KG_KM * f_mult

        # Stage 2 emergency surge cost per kg in district j (capped by deprivation penalty M)
        min_freight_j = float(np.min(normal_freight[:, j]))
        surge_freight_j = min_freight_j * SURGE_FREIGHT_MULTIPLIER
        raw_surge_j = d.baselineStaplePriceUsdKg * d.shockPriceMultiplier + surge_freight_j
        surge_unit_cost[j] = min(raw_surge_j, d.deprivationPenaltyMUsdKg)

        # Transparent break-even p* for district j using lowest-cost feasible warehouse
        best_stage1_unit = min(warehouses[i].unitCostUsdKg + normal_freight[i, j] for i in range(n_w))
        gross_saving = max(0.04, surge_unit_cost[j] - best_stage1_unit)
        eff_holding = (d.holdingCostHjUsdKg + 0.35 * min_freight_j) * fa_penalty_mult
        p_stars[j] = round(max(0.05, min(0.92, eff_holding / (gross_saving + eff_holding))), 3)

    # Objective coefficients c
    c = np.zeros(n_vars, dtype=float)
    bounds: list[tuple[float, float | None]] = []

    for i, w in enumerate(warehouses):
        for j, d in enumerate(districts):
            idx = i * n_d + j
            p_j = probs[j]
            stage1_unit = w.unitCostUsdKg + normal_freight[i, j]
            false_alarm_unit = (d.holdingCostHjUsdKg + 0.35 * normal_freight[i, j]) * fa_penalty_mult
            # Expected cost per kg pre-positioned:
            #   p_j * (c_0 + t_ij) + (1 - p_j) * (h_j + 0.35 * t_ij)
            c[idx] = p_j * stage1_unit + (1.0 - p_j) * false_alarm_unit

            # Earmarking hard constraint: earmarked stock can only route to earmarkedDistrictId
            if enforce_earmarking and w.fundingType == "earmarked" and w.earmarkedDistrictId != d.id:
                bounds.append((0.0, 0.0))
            else:
                bounds.append((0.0, None))

    for j in range(n_d):
        c[n_x + j] = probs[j] * surge_unit_cost[j]
        bounds.append((0.0, None))

    # Inequality constraints A_ub @ z <= b_ub
    # 1. Warehouse capacity: sum_j x_{ij} <= availableKg_i
    # 2. District demand coverage (in shock scenario): -sum_i x_{ij} - y_j <= -D_j
    # 3. No over-prepositioning beyond demand: sum_i x_{ij} <= D_j
    a_ub_rows = []
    b_ub_vals = []

    for i, w in enumerate(warehouses):
        row = np.zeros(n_vars, dtype=float)
        for j in range(n_d):
            row[i * n_d + j] = 1.0
        a_ub_rows.append(row)
        b_ub_vals.append(w.availableKg)

    for j in range(n_d):
        # Demand satisfaction: sum_i x_{ij} + y_j >= D_j  <=>  -sum_i x_{ij} - y_j <= -D_j
        row_cov = np.zeros(n_vars, dtype=float)
        for i in range(n_w):
            row_cov[i * n_d + j] = -1.0
        row_cov[n_x + j] = -1.0
        a_ub_rows.append(row_cov)
        b_ub_vals.append(-demands[j])

        # Cap pre-positioning at demand: sum_i x_{ij} <= D_j
        row_cap = np.zeros(n_vars, dtype=float)
        for i in range(n_w):
            row_cap[i * n_d + j] = 1.0
        a_ub_rows.append(row_cap)
        b_ub_vals.append(demands[j])

    res = linprog(
        c=c,
        A_ub=np.array(a_ub_rows, dtype=float),
        b_ub=np.array(b_ub_vals, dtype=float),
        bounds=bounds,
        method="highs",
    )

    if not res.success or res.x is None:
        # Fallback: pure Stage 2 reactive cash reserve
        sol = np.zeros(n_vars, dtype=float)
        for j in range(n_d):
            sol[n_x + j] = demands[j]
    else:
        sol = res.x

    routes: list[DispatchRoute] = []
    stage1_spend = 0.0
    expected_stage2 = 0.0
    reactive_baseline = 0.0

    for i, w in enumerate(warehouses):
        for j, d in enumerate(districts):
            qty = float(sol[i * n_d + j])
            if qty > 1.0:
                unit_freight = float(normal_freight[i, j])
                stage1_unit = w.unitCostUsdKg + unit_freight
                stage1_spend += qty * stage1_unit
                # Expected net savings on this route vs reactive Stage 2
                p_j = probs[j]
                fa_unit = (d.holdingCostHjUsdKg + 0.35 * unit_freight) * fa_penalty_mult
                expected_route_savings = qty * (p_j * (surge_unit_cost[j] - stage1_unit) - (1.0 - p_j) * fa_unit)
                routes.append(
                    DispatchRoute(
                        fromWarehouseId=w.id,
                        fromHubName=w.hubName,
                        toDistrictId=d.id,
                        toDistrictName=d.name,
                        fromLat=w.lat,
                        fromLon=w.lon,
                        toLat=d.lat,
                        toLon=d.lon,
                        quantityKg=round(qty, 1),
                        distanceKm=float(dist_km[i, j]),
                        unitFreightUsdKg=round(unit_freight, 4),
                        fundingType=w.fundingType,
                        expectedSavingsUsd=round(max(0.0, expected_route_savings), 2),
                    )
                )

    decisions: list[DistrictDecision] = []
    for j, d in enumerate(districts):
        pre_pos_kg = float(sum(sol[i * n_d + j] for i in range(n_w)))
        unmet_kg = float(sol[n_x + j])
        p_j = probs[j]
        stage2_cash = p_j * unmet_kg * float(surge_unit_cost[j])
        expected_stage2 += stage2_cash
        reactive_baseline += p_j * demands[j] * float(surge_unit_cost[j])

        if pre_pos_kg > 1.0:
            action = "pre_position_grain"
        elif p_j <= p_stars[j]:
            action = "hold_stage2_cash"
        else:
            action = "blocked_no_usable_stock"
        decisions.append(
            DistrictDecision(
                districtId=d.id,
                districtName=d.name,
                hazardProb=p_j,
                pStar=float(p_stars[j]),
                action=action,
                prePositionedKg=round(pre_pos_kg, 1),
                stage2CashReserveUsd=round(stage2_cash, 2),
                expectedUnmetKg=round(unmet_kg, 1),
            )
        )

    total_stochastic = float(np.dot(c, sol))
    return _SingleRunResult(
        routes=sorted(routes, key=lambda r: r.quantityKg, reverse=True),
        decisions=decisions,
        stage1_spend_usd=round(stage1_spend, 2),
        expected_stage2_recourse_usd=round(expected_stage2, 2),
        total_stochastic_cost_usd=round(total_stochastic, 2),
        reactive_baseline_cost_usd=round(reactive_baseline, 2),
    )


def run_dual_optimization(
    districts: list[District],
    warehouses: list[Warehouse],
    provenance: DataProvenance,
    req: OptimizeRequest,
) -> OptimizeResponse:
    """Run Two-Stage Stochastic LP twice (Earmarked vs. Relaxed) to quantify Earmarking Opportunity Cost."""
    raw = load_raw_corridors()
    kg_per_child_month = float(raw["corridors"][req.corridor].get("kgPerChildMonth", 15.0))
    avg_unit_cost = (
        sum(d.baselineStaplePriceUsdKg for d in districts) / len(districts) if districts else 0.50
    )
    cost_per_child_month = max(3.0, kg_per_child_month * avg_unit_cost)

    # Run A: Constrained (earmarking rules enforced)
    constrained = _solve_stochastic_lp(districts, warehouses, req, enforce_earmarking=True)
    # Run B: Relaxed (donor earmarking lifted across corridor)
    relaxed = _solve_stochastic_lp(districts, warehouses, req, enforce_earmarking=False)

    # Earmarking Opportunity Cost = delta between Constrained (A) and Relaxed (B)
    earmark_opp_usd = round(max(0.0, constrained.total_stochastic_cost_usd - relaxed.total_stochastic_cost_usd), 2)
    earmark_opp_children = int(round(earmark_opp_usd / cost_per_child_month))

    def metrics_for(run: _SingleRunResult) -> SolverMetrics:
        net_savings = max(0.0, run.reactive_baseline_cost_usd - run.total_stochastic_cost_usd)
        sir = 1.0 + net_savings / run.stage1_spend_usd if run.stage1_spend_usd > 0 else 1.0
        return SolverMetrics(
            stage1SpendUsd=run.stage1_spend_usd,
            expectedStage2RecourseUsd=run.expected_stage2_recourse_usd,
            totalStochasticCostUsd=run.total_stochastic_cost_usd,
            reactiveBaselineCostUsd=run.reactive_baseline_cost_usd,
            savingsToInvestmentRatio=round(sir, 2),
            extraChildrenFed=int(round(net_savings / cost_per_child_month)),
            earmarkingOpportunityCostChildren=earmark_opp_children,
            earmarkingOpportunityCostUsd=earmark_opp_usd,
            benchmarks=Benchmarks(),
        )

    metrics = metrics_for(constrained)
    relaxed_metrics = metrics_for(relaxed)

    return OptimizeResponse(
        routes=constrained.routes,
        relaxedRoutes=relaxed.routes,
        decisions=constrained.decisions,
        relaxedDecisions=relaxed.decisions,
        metrics=metrics,
        relaxedMetrics=relaxed_metrics,
        provenance=provenance,
    )

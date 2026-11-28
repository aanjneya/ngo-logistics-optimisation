"""Pytest suite verifying Two-Stage Stochastic LP, economic pass-through, and FastAPI routes."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.main import app
from backend.signals import compute_economic_pass_through
from backend.tickets import ticket_store

client = TestClient(app)


def test_health_and_mock_override() -> None:
    r = client.get("/api/health?mock=true")
    assert r.status_code == 200
    body = r.json()
    assert body["ok"] is True
    assert body["data"]["status"] == "ok"
    assert body["data"]["mockMode"] is True


def test_corridor_state_east_africa_and_clusters() -> None:
    for cluster in ("food", "medicine", "hygiene"):
        r = client.get(f"/api/corridor/state?corridor=east_africa_kenya&cluster={cluster}&mock=true")
        assert r.status_code == 200
        data = r.json()["data"]
        assert data["corridor"] == "east_africa_kenya"
        assert data["cluster"] == cluster
        assert len(data["districts"]) >= 5
        assert len(data["warehouses"]) >= 2
        assert data["provenance"]["fredSeriesId"] == "DCOILBRENTEU"


def test_oil_and_fx_bounded_pass_through() -> None:
    eff_brent, pass_through, freight_mult = compute_economic_pass_through(
        brent_usd_bbl=91.80, fx_depreciation_pct=8.4, oil_shock_pct=20.0
    )
    assert eff_brent > 105.0
    # Bounded by Baffes & Dennis (~0.25 elasticity, never 1:1 with crude jump)
    assert 0.0 < pass_through <= 20.0
    assert freight_mult > 1.10


def test_stochastic_lp_invariants_and_earmarking_opportunity_cost() -> None:
    # Base run
    base_resp = client.post(
        "/api/optimize",
        json={
            "corridor": "east_africa_kenya",
            "cluster": "food",
            "timeline": "slow_drought_2_4m",
            "shockDeltaPct": 0.0,
            "holdingCostMultiplier": 1.0,
            "falseAlarmTolerance": 0.5,
            "oilShockPct": 0.0,
            "mock": True,
        },
    )
    assert base_resp.status_code == 200
    base = base_resp.json()["data"]
    metrics = base["metrics"]

    # 1. Anticipatory stochastic cost must not exceed pure reactive baseline
    assert metrics["totalStochasticCostUsd"] <= metrics["reactiveBaselineCostUsd"] + 1e-2
    # 2. Earmarking opportunity cost must be strictly non-negative (relaxation <= constrained)
    assert metrics["earmarkingOpportunityCostUsd"] >= 0.0
    assert metrics["earmarkingOpportunityCostChildren"] >= 0
    # 3. Low-probability districts (e.g. Kisumu droughtProb=0.19 < p*) should hold cash
    decisions = {d["districtId"]: d for d in base["decisions"]}
    assert decisions["ke_kisumu"]["action"] == "hold_stage2_cash"
    assert decisions["ke_turkana"]["action"] == "pre_position_grain"

    # 4. Higher holding cost (acting in vain penalty) raises p* and reduces anticipatory ROI
    high_h_resp = client.post(
        "/api/optimize",
        json={
            "corridor": "east_africa_kenya",
            "cluster": "food",
            "timeline": "slow_drought_2_4m",
            "shockDeltaPct": 0.0,
            "holdingCostMultiplier": 2.5,
            "falseAlarmTolerance": 0.1,
            "oilShockPct": 0.0,
            "mock": True,
        },
    )
    assert high_h_resp.status_code == 200
    high_h = high_h_resp.json()["data"]
    assert high_h["metrics"]["savingsToInvestmentRatio"] < metrics["savingsToInvestmentRatio"]
    high_h_decisions = {d["districtId"]: d for d in high_h["decisions"]}
    assert high_h_decisions["ke_turkana"]["pStar"] > decisions["ke_turkana"]["pStar"]

    # 5. Extreme false-alarm penalty + lower shock probability flips districts to Stage 2 cash
    conservative_resp = client.post(
        "/api/optimize",
        json={
            "corridor": "east_africa_kenya",
            "cluster": "food",
            "timeline": "slow_drought_2_4m",
            "shockDeltaPct": -30.0,
            "holdingCostMultiplier": 3.0,
            "falseAlarmTolerance": 0.0,
            "oilShockPct": 0.0,
            "mock": True,
        },
    )
    assert conservative_resp.status_code == 200
    cons = conservative_resp.json()["data"]
    assert cons["metrics"]["stage1SpendUsd"] < metrics["stage1SpendUsd"]


def test_relaxed_run_decisions_metrics_and_three_district_states() -> None:
    request = {
        "corridor": "east_africa_kenya",
        "cluster": "food",
        "timeline": "slow_drought_2_4m",
        "shockDeltaPct": 15,
        "holdingCostMultiplier": 1,
        "falseAlarmTolerance": 0.5,
        "oilShockPct": 10,
        "mock": True,
    }

    def optimize(payload: dict) -> dict:
        response = client.post("/api/optimize", json=payload)
        assert response.status_code == 200
        return response.json()["data"]

    base = optimize(request)
    constrained = {item["districtName"].split(" (")[0]: item for item in base["decisions"]}
    relaxed = {item["districtName"].split(" (")[0]: item for item in base["relaxedDecisions"]}
    assert constrained["Garissa"]["prePositionedKg"] <= 1
    assert constrained["Garissa"]["hazardProb"] > constrained["Garissa"]["pStar"]
    assert constrained["Garissa"]["action"] == "blocked_no_usable_stock"
    assert relaxed["Garissa"]["prePositionedKg"] > 1
    assert relaxed["Garissa"]["action"] == "pre_position_grain"
    assert base["metrics"]["totalStochasticCostUsd"] != base["relaxedMetrics"]["totalStochasticCostUsd"]
    assert base["relaxedMetrics"]["extraChildrenFed"] >= base["metrics"]["extraChildrenFed"]

    low_storage = optimize({**request, "holdingCostMultiplier": 0.5})
    standard_storage = optimize({**request, "holdingCostMultiplier": 1})
    low_kilifi = next(item for item in low_storage["relaxedDecisions"] if item["districtId"] == "ke_kilifi")
    standard_kilifi = next(item for item in standard_storage["relaxedDecisions"] if item["districtId"] == "ke_kilifi")
    assert low_kilifi["action"] == "pre_position_grain"
    assert low_kilifi["prePositionedKg"] > 1
    assert standard_kilifi["action"] == "hold_stage2_cash"
    assert standard_kilifi["prePositionedKg"] <= 1


def test_ticket_whatsapp_parse_and_fulfill() -> None:
    ticket_store.reset()
    r = client.post(
        "/api/tickets/parse",
        json={
            "corridor": "east_africa_kenya",
            "rawText": "Urgent: Wajir clinic needs 6,500 kg rice immediately before road floods!",
            "ngoName": "Wajir Child Relief",
        },
    )
    assert r.status_code == 200
    data = r.json()["data"]
    ticket = data["ticket"]
    assert data["parsedFields"]["item"] == "Rice"
    assert data["parsedFields"]["quantityKg"] == 6500.0
    assert data["parsedFields"]["urgency"] == "critical"
    assert ticket["whatsappUrl"].startswith("https://wa.me/?text=")

    # Fulfill ticket and verify status transitions to fulfilled
    f_resp = client.post("/api/tickets/fulfill", json={"ticketId": ticket["id"]})
    assert f_resp.status_code == 200
    assert f_resp.json()["data"]["status"] == "fulfilled"


def test_donor_waiver_brief() -> None:
    r = client.post(
        "/api/brief/waiver",
        json={
            "corridor": "east_africa_kenya",
            "earmarkingOpportunityCostChildren": 2150,
            "earmarkingOpportunityCostUsd": 18400.0,
            "savingsToInvestmentRatio": 1.64,
        },
    )
    assert r.status_code == 200
    brief = r.json()["data"]
    assert "2,150" in brief["bodyMarkdown"]
    assert "DCOILBRENTEU" in brief["bodyMarkdown"]
    assert "BCG" in brief["bodyMarkdown"]

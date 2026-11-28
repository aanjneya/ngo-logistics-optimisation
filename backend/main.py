"""AegisAid FastAPI application implementing API_CONTRACT.ts."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from .brief import generate_waiver_brief
from .config import MOCK_MODE
from .models import (
    AidCluster,
    ApiResponse,
    CorridorStateResponse,
    FulfillTicketRequest,
    HazardTimeline,
    HealthCheckResponse,
    NeedTicket,
    OptimizeRequest,
    OptimizeResponse,
    ParseTicketRequest,
    ParseTicketResponse,
    RegionCorridorId,
    WaiverBriefRequest,
    WaiverBriefResponse,
)
from .signals import build_corridor_entities
from .solver import run_dual_optimization
from .tickets import ticket_store

app = FastAPI(
    title="AegisAid — Anticipatory Logistics API for Tier-2 NGOs",
    version="1.0.0",
    description="Two-Stage Stochastic LP, Cost-Loss Triggers (p*), FRED Brent/FX Freight Engine, and Inter-NGO WhatsApp Coordination.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=ApiResponse[HealthCheckResponse])
def health_check(mock: Optional[bool] = Query(default=None)) -> ApiResponse[HealthCheckResponse]:
    effective_mock = MOCK_MODE if mock is None else mock
    return ApiResponse(
        ok=True,
        mocked=effective_mock,
        data=HealthCheckResponse(
            status="ok",
            mockMode=effective_mock,
            timestamp=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        ),
    )


@app.get("/api/corridor/state", response_model=ApiResponse[CorridorStateResponse])
def get_corridor_state(
    corridor: RegionCorridorId = Query(default="east_africa_kenya"),
    cluster: AidCluster = Query(default="food"),
    timeline: HazardTimeline = Query(default="sudden_shock_1_6w"),
    mock: Optional[bool] = Query(default=None),
) -> ApiResponse[CorridorStateResponse]:
    districts, warehouses, provenance, is_mocked = build_corridor_entities(
        corridor=corridor,
        cluster=cluster,
        timeline=timeline,
        mock_override=mock,
        warehouse_overrides=ticket_store.get_warehouse_overrides(),
    )
    tickets = ticket_store.list_tickets(corridor, cluster=cluster)
    return ApiResponse(
        ok=True,
        mocked=is_mocked,
        data=CorridorStateResponse(
            corridor=corridor,
            cluster=cluster,
            timeline=timeline,
            districts=districts,
            warehouses=warehouses,
            tickets=tickets,
            provenance=provenance,
        ),
    )


@app.post("/api/optimize", response_model=ApiResponse[OptimizeResponse])
def optimize_corridor(req: OptimizeRequest) -> ApiResponse[OptimizeResponse]:
    districts, warehouses, provenance, is_mocked = build_corridor_entities(
        corridor=req.corridor,
        cluster=req.cluster,
        timeline=req.timeline,
        mock_override=req.mock,
        oil_shock_pct=req.oilShockPct,
        holding_cost_multiplier=req.holdingCostMultiplier,
        false_alarm_tolerance=req.falseAlarmTolerance,
        warehouse_overrides=ticket_store.get_warehouse_overrides(),
    )
    result = run_dual_optimization(districts, warehouses, provenance, req)
    return ApiResponse(ok=True, mocked=is_mocked, data=result)


@app.post("/api/tickets/parse", response_model=ApiResponse[ParseTicketResponse])
def parse_ticket(req: ParseTicketRequest) -> ApiResponse[ParseTicketResponse]:
    # Build all warehouses across clusters for the corridor so cross-cluster parsing matches accurately
    districts, food_wh, _, is_mocked = build_corridor_entities(
        corridor=req.corridor,
        cluster="food",
        timeline="sudden_shock_1_6w",
        mock_override=True,
        warehouse_overrides=ticket_store.get_warehouse_overrides(),
    )
    _, med_wh, _, _ = build_corridor_entities(
        corridor=req.corridor,
        cluster="medicine",
        timeline="sudden_shock_1_6w",
        mock_override=True,
        warehouse_overrides=ticket_store.get_warehouse_overrides(),
    )
    _, wash_wh, _, _ = build_corridor_entities(
        corridor=req.corridor,
        cluster="hygiene",
        timeline="sudden_shock_1_6w",
        mock_override=True,
        warehouse_overrides=ticket_store.get_warehouse_overrides(),
    )
    all_wh = food_wh + med_wh + wash_wh
    parsed = ticket_store.parse_and_create(req, districts, all_wh)
    return ApiResponse(ok=True, mocked=is_mocked, data=parsed)


@app.post("/api/tickets/fulfill", response_model=ApiResponse[NeedTicket])
def fulfill_ticket(req: FulfillTicketRequest) -> ApiResponse[NeedTicket]:
    updated = ticket_store.fulfill_ticket(req.ticketId, warehouse_id=req.warehouseId)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Ticket '{req.ticketId}' not found")
    return ApiResponse(ok=True, mocked=MOCK_MODE, data=updated)


@app.post("/api/brief/waiver", response_model=ApiResponse[WaiverBriefResponse])
def create_waiver_brief(req: WaiverBriefRequest) -> ApiResponse[WaiverBriefResponse]:
    brief = generate_waiver_brief(req)
    return ApiResponse(ok=True, mocked=MOCK_MODE, data=brief)

"""Pydantic v2 models mirroring API_CONTRACT.ts 1:1."""

from __future__ import annotations

from typing import Generic, Literal, Optional, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")

RegionCorridorId = Literal["east_africa_kenya", "south_asia_up_bihar"]
AidCluster = Literal["food", "medicine", "hygiene"]
HazardTimeline = Literal["slow_drought_2_4m", "sudden_shock_1_6w"]
StockFundingType = Literal["flexible", "earmarked"]
TicketStatus = Literal["open", "matched", "fulfilled"]
TicketUrgency = Literal["critical", "high", "normal"]


class ApiError(BaseModel):
    code: str
    message: str
    details: Optional[dict] = None


class ApiResponse(BaseModel, Generic[T]):
    ok: bool = True
    data: Optional[T] = None
    error: Optional[ApiError] = None
    mocked: bool = False


class HealthCheckResponse(BaseModel):
    status: Literal["ok", "degraded"]
    mockMode: bool
    timestamp: str


class SignalBreakdown(BaseModel):
    rainfallAnomalyPct: float
    brentCrudeUsdBbl: float
    brentElasticityPassThroughPct: float
    fxDepreciationPct: float
    freightMultiplier: float
    lagMonths: int


class District(BaseModel):
    id: str
    name: str
    corridor: RegionCorridorId
    lat: float
    lon: float
    childrenUnder5AtRisk: int
    baselineDemandKg: float
    baselineStaplePriceUsdKg: float
    shockPriceMultiplier: float
    droughtProb: float
    suddenShockProb: float
    holdingCostHjUsdKg: float
    deprivationPenaltyMUsdKg: float
    costLossThresholdPStar: float
    signalBreakdown: SignalBreakdown


class Warehouse(BaseModel):
    id: str
    ngoName: str
    hubName: str
    corridor: RegionCorridorId
    lat: float
    lon: float
    cluster: AidCluster
    fundingType: StockFundingType
    earmarkedDistrictId: Optional[str] = None
    capacityKg: float
    availableKg: float
    unitCostUsdKg: float


class NeedTicket(BaseModel):
    id: str
    ngoName: str
    districtId: str
    cluster: AidCluster
    item: str
    quantityKg: float
    urgency: TicketUrgency
    status: TicketStatus
    matchedWarehouseId: Optional[str] = None
    whatsappUrl: str
    rawIntakeText: Optional[str] = None
    createdAt: str


class DataProvenance(BaseModel):
    fredSeriesId: Literal["DCOILBRENTEU"] = "DCOILBRENTEU"
    fredBrentDate: str
    fredBrentUsdBbl: float
    hdxDatasetLabel: str
    openMeteoUpdatedAt: str


class CorridorStateResponse(BaseModel):
    corridor: RegionCorridorId
    cluster: AidCluster
    timeline: HazardTimeline
    districts: list[District]
    warehouses: list[Warehouse]
    tickets: list[NeedTicket]
    provenance: DataProvenance


class OptimizeRequest(BaseModel):
    corridor: RegionCorridorId = "east_africa_kenya"
    cluster: AidCluster = "food"
    timeline: HazardTimeline = "sudden_shock_1_6w"
    shockDeltaPct: float = Field(default=0.0, ge=-30.0, le=80.0)
    holdingCostMultiplier: float = Field(default=1.0, ge=0.25, le=3.0)
    falseAlarmTolerance: float = Field(default=0.5, ge=0.0, le=1.0)
    oilShockPct: float = Field(default=0.0, ge=-30.0, le=80.0)
    mock: Optional[bool] = None


class DispatchRoute(BaseModel):
    fromWarehouseId: str
    fromHubName: str
    toDistrictId: str
    toDistrictName: str
    fromLat: float
    fromLon: float
    toLat: float
    toLon: float
    quantityKg: float
    distanceKm: float
    unitFreightUsdKg: float
    fundingType: StockFundingType
    expectedSavingsUsd: float


class DistrictDecision(BaseModel):
    districtId: str
    districtName: str
    hazardProb: float
    pStar: float
    action: Literal["pre_position_grain", "hold_stage2_cash", "blocked_no_usable_stock"]
    prePositionedKg: float
    stage2CashReserveUsd: float
    expectedUnmetKg: float


class Benchmarks(BaseModel):
    bcgPwcMedianRoi: str = "$1.50 median / $2.60 mean per $1 (BCG 2015 / PwC 2017; 10–14 days faster)"
    faoHouseholdRoi: str = "Up to $7 household benefits per $1 (FAO); up to $34 over 20 yrs (WFP)"
    wfpBangladeshOutcome: str = "36% fewer people going a day without eating; -28% harmful coping (WFP Bangladesh)"


class SolverMetrics(BaseModel):
    stage1SpendUsd: float
    expectedStage2RecourseUsd: float
    totalStochasticCostUsd: float
    reactiveBaselineCostUsd: float
    savingsToInvestmentRatio: float
    extraChildrenFed: int
    earmarkingOpportunityCostChildren: int
    earmarkingOpportunityCostUsd: float
    benchmarks: Benchmarks = Field(default_factory=Benchmarks)


class OptimizeResponse(BaseModel):
    routes: list[DispatchRoute]
    relaxedRoutes: list[DispatchRoute]
    decisions: list[DistrictDecision]
    metrics: SolverMetrics
    relaxedDecisions: list[DistrictDecision]
    relaxedMetrics: SolverMetrics
    provenance: DataProvenance


class ParseTicketRequest(BaseModel):
    corridor: RegionCorridorId = "east_africa_kenya"
    rawText: str = Field(..., min_length=3, max_length=1000)
    ngoName: Optional[str] = None


class ParsedTicketFields(BaseModel):
    districtName: str
    item: str
    quantityKg: float
    cluster: AidCluster
    urgency: TicketUrgency


class ParseTicketResponse(BaseModel):
    ticket: NeedTicket
    parsedFields: ParsedTicketFields


class FulfillTicketRequest(BaseModel):
    ticketId: str
    warehouseId: Optional[str] = None


class WaiverBriefRequest(BaseModel):
    corridor: RegionCorridorId = "east_africa_kenya"
    earmarkingOpportunityCostChildren: int = Field(..., ge=0)
    earmarkingOpportunityCostUsd: float = Field(..., ge=0.0)
    savingsToInvestmentRatio: float = Field(..., ge=0.0)


class WaiverBriefResponse(BaseModel):
    title: str
    summary: str
    bodyMarkdown: str

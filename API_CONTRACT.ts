/**
 * API_CONTRACT.ts
 *
 * Single source of truth for shared API endpoints, request/response payloads,
 * and domain types across frontend (Next.js) and backend (FastAPI).
 *
 * Rule: Update this contract FIRST before implementing or changing integrations.
 */

export type RegionCorridorId = 'east_africa_kenya' | 'south_asia_up_bihar';
export type AidCluster = 'food' | 'medicine' | 'hygiene';
export type HazardTimeline = 'slow_drought_2_4m' | 'sudden_shock_1_6w';
export type StockFundingType = 'flexible' | 'earmarked';
export type TicketStatus = 'open' | 'matched' | 'fulfilled';
export type TicketUrgency = 'critical' | 'high' | 'normal';

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: ApiError;
  mocked?: boolean;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  mockMode: boolean;
  timestamp: string;
}

export interface SignalBreakdown {
  rainfallAnomalyPct: number;        // Open-Meteo 30d/90d precipitation anomaly
  brentCrudeUsdBbl: number;          // FRED DCOILBRENTEU spot price
  brentElasticityPassThroughPct: number; // Bounded ~0.25 elasticity, 1-2 mo lag
  fxDepreciationPct: number;         // Local currency vs USD (HDX FX)
  freightMultiplier: number;         // Distance-scaled truck freight multiplier
  lagMonths: number;                 // 1-2 months in differences/levels
}

export interface District {
  id: string;
  name: string;
  corridor: RegionCorridorId;
  lat: number;
  lon: number;
  childrenUnder5AtRisk: number;
  baselineDemandKg: number;
  baselineStaplePriceUsdKg: number;  // WFP HDX observed market price
  shockPriceMultiplier: number;      // e.g. 1.38 during historical shock
  droughtProb: number;               // Slow-onset (2-4 mo) probability [0,1]
  suddenShockProb: number;           // Sudden-onset (1-6 wk) probability [0,1]
  holdingCostHjUsdKg: number;        // Cost of acting in vain (spoilage/storage)
  deprivationPenaltyMUsdKg: number;  // Unfed child emergency penalty M
  costLossThresholdPStar: number;    // Break-even trigger p*
  signalBreakdown: SignalBreakdown;
}

export interface Warehouse {
  id: string;
  ngoName: string;
  hubName: string;
  corridor: RegionCorridorId;
  lat: number;
  lon: number;
  cluster: AidCluster;
  fundingType: StockFundingType;
  earmarkedDistrictId?: string;      // Present if fundingType === 'earmarked'
  capacityKg: number;
  availableKg: number;
  unitCostUsdKg: number;
}

export interface NeedTicket {
  id: string;
  ngoName: string;
  districtId: string;
  cluster: AidCluster;
  item: string;
  quantityKg: number;
  urgency: TicketUrgency;
  status: TicketStatus;
  matchedWarehouseId?: string;
  whatsappUrl: string;               // Pre-filled wa.me link
  rawIntakeText?: string;
  createdAt: string;
}

export interface DataProvenance {
  fredSeriesId: 'DCOILBRENTEU';
  fredBrentDate: string;
  fredBrentUsdBbl: number;
  hdxDatasetLabel: string;
  openMeteoUpdatedAt: string;
}

export interface CorridorStateResponse {
  corridor: RegionCorridorId;
  cluster: AidCluster;
  timeline: HazardTimeline;
  districts: District[];
  warehouses: Warehouse[];
  tickets: NeedTicket[];
  provenance: DataProvenance;
}

export interface OptimizeRequest {
  corridor: RegionCorridorId;
  cluster: AidCluster;
  timeline: HazardTimeline;
  shockDeltaPct: number;             // Interactive slider (-20 to +60)
  holdingCostMultiplier: number;     // Interactive h_j multiplier (0.5 to 2.0)
  falseAlarmTolerance: number;       // 0.0 to 1.0
  oilShockPct: number;               // Brent shock delta %
  mock?: boolean;
}

export interface DispatchRoute {
  fromWarehouseId: string;
  fromHubName: string;
  toDistrictId: string;
  toDistrictName: string;
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  quantityKg: number;
  distanceKm: number;
  unitFreightUsdKg: number;
  fundingType: StockFundingType;
  expectedSavingsUsd: number;
}

export interface DistrictDecision {
  districtId: string;
  districtName: string;
  hazardProb: number;
  pStar: number;
  /** `pre_position_grain` means quantity > 1 kg; otherwise the decision is hold cash below p* or blocked stock above p*. */
  action: 'pre_position_grain' | 'hold_stage2_cash' | 'blocked_no_usable_stock';
  prePositionedKg: number;
  stage2CashReserveUsd: number;
  expectedUnmetKg: number;
}

export interface SolverMetrics {
  stage1SpendUsd: number;
  expectedStage2RecourseUsd: number;
  totalStochasticCostUsd: number;
  reactiveBaselineCostUsd: number;
  savingsToInvestmentRatio: number;  // e.g. 1.72 ($1.72 saved per $1)
  extraChildrenFed: number;
  earmarkingOpportunityCostChildren: number;
  earmarkingOpportunityCostUsd: number;
  benchmarks: {
    bcgPwcMedianRoi: string;         // "$1.50 median / $2.60 mean (BCG/PwC)"
    faoHouseholdRoi: string;         // "Up to $7 per $1 (FAO)"
    wfpBangladeshOutcome: string;    // "-36% days without eating (WFP)"
  };
}

export interface OptimizeResponse {
  routes: DispatchRoute[];
  relaxedRoutes: DispatchRoute[];    // Unconstrained (earmarking lifted)
  decisions: DistrictDecision[];
  metrics: SolverMetrics;
  relaxedDecisions: DistrictDecision[];
  relaxedMetrics: SolverMetrics;    // Metrics for relaxedRoutes/relaxedDecisions; opportunity-cost fields compare both runs.
  provenance: DataProvenance;
}

export interface ParseTicketRequest {
  corridor: RegionCorridorId;
  rawText: string;
  ngoName?: string;
}

export interface ParseTicketResponse {
  ticket: NeedTicket;
  parsedFields: {
    districtName: string;
    item: string;
    quantityKg: number;
    cluster: AidCluster;
    urgency: TicketUrgency;
  };
}

export interface WaiverBriefRequest {
  corridor: RegionCorridorId;
  earmarkingOpportunityCostChildren: number;
  earmarkingOpportunityCostUsd: number;
  savingsToInvestmentRatio: number;
}

export interface WaiverBriefResponse {
  title: string;
  summary: string;
  bodyMarkdown: string;
}

/**
 * Route registry — keep endpoint paths and HTTP methods in sync here.
 */
export const API_ROUTES = {
  HEALTH: '/api/health',
  CORRIDOR_STATE: '/api/corridor/state',
  OPTIMIZE: '/api/optimize',
  TICKETS_PARSE: '/api/tickets/parse',
  TICKETS_FULFILL: '/api/tickets/fulfill',
  WAIVER_BRIEF: '/api/brief/waiver',
} as const;

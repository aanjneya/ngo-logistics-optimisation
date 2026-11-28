import type {
  CorridorStateResponse,
  DispatchRoute,
  OptimizeRequest,
  OptimizeResponse,
} from '../../../API_CONTRACT';

/** Illustrative demo data only; these values are not sourced from WFP, FRED, or Open-Meteo. */
export const corridorFixture: CorridorStateResponse = {
  corridor: 'east_africa_kenya',
  cluster: 'food',
  timeline: 'slow_drought_2_4m',
  districts: [
    {
      id: 'turkana',
      name: 'Turkana',
      corridor: 'east_africa_kenya',
      lat: 3.12,
      lon: 35.6,
      childrenUnder5AtRisk: 42000,
      baselineDemandKg: 92000,
      baselineStaplePriceUsdKg: 0.74,
      shockPriceMultiplier: 1.32,
      droughtProb: 0.72,
      suddenShockProb: 0.31,
      holdingCostHjUsdKg: 0.08,
      deprivationPenaltyMUsdKg: 3.4,
      costLossThresholdPStar: 0.42,
      signalBreakdown: {
        rainfallAnomalyPct: -38,
        brentCrudeUsdBbl: 81.2,
        brentElasticityPassThroughPct: 8.5,
        fxDepreciationPct: 4.1,
        freightMultiplier: 1.16,
        lagMonths: 2,
      },
    },
    {
      id: 'marsabit',
      name: 'Marsabit',
      corridor: 'east_africa_kenya',
      lat: 2.33,
      lon: 37.99,
      childrenUnder5AtRisk: 27000,
      baselineDemandKg: 61000,
      baselineStaplePriceUsdKg: 0.69,
      shockPriceMultiplier: 1.24,
      droughtProb: 0.61,
      suddenShockProb: 0.24,
      holdingCostHjUsdKg: 0.07,
      deprivationPenaltyMUsdKg: 3.1,
      costLossThresholdPStar: 0.39,
      signalBreakdown: {
        rainfallAnomalyPct: -27,
        brentCrudeUsdBbl: 81.2,
        brentElasticityPassThroughPct: 7.1,
        fxDepreciationPct: 4.1,
        freightMultiplier: 1.12,
        lagMonths: 2,
      },
    },
    {
      id: 'mandera',
      name: 'Mandera',
      corridor: 'east_africa_kenya',
      lat: 3.94,
      lon: 41.86,
      childrenUnder5AtRisk: 19000,
      baselineDemandKg: 44000,
      baselineStaplePriceUsdKg: 0.78,
      shockPriceMultiplier: 1.19,
      droughtProb: 0.54,
      suddenShockProb: 0.28,
      holdingCostHjUsdKg: 0.09,
      deprivationPenaltyMUsdKg: 3.2,
      costLossThresholdPStar: 0.44,
      signalBreakdown: {
        rainfallAnomalyPct: -21,
        brentCrudeUsdBbl: 81.2,
        brentElasticityPassThroughPct: 6.8,
        fxDepreciationPct: 4.1,
        freightMultiplier: 1.21,
        lagMonths: 2,
      },
    },
  ],
  warehouses: [
    {
      id: 'lodwar-hub',
      ngoName: 'Northern Relief Network',
      hubName: 'Lodwar hub',
      corridor: 'east_africa_kenya',
      lat: 3.12,
      lon: 35.6,
      cluster: 'food',
      fundingType: 'flexible',
      capacityKg: 180000,
      availableKg: 126000,
      unitCostUsdKg: 0.52,
    },
    {
      id: 'isiolo-hub',
      ngoName: 'Community Nutrition Alliance',
      hubName: 'Isiolo hub',
      corridor: 'east_africa_kenya',
      lat: 0.35,
      lon: 37.58,
      cluster: 'food',
      fundingType: 'earmarked',
      earmarkedDistrictId: 'marsabit',
      capacityKg: 90000,
      availableKg: 54000,
      unitCostUsdKg: 0.49,
    },
  ],
  tickets: [],
  provenance: {
    fredSeriesId: 'DCOILBRENTEU',
    fredBrentDate: 'Illustrative snapshot',
    fredBrentUsdBbl: 81.2,
    hdxDatasetLabel: 'Illustrative corridor values (not an HDX extract)',
    openMeteoUpdatedAt: 'Illustrative snapshot',
  },
};

const baseRoutes: DispatchRoute[] = [
  {
    fromWarehouseId: 'lodwar-hub',
    fromHubName: 'Lodwar hub',
    toDistrictId: 'turkana',
    toDistrictName: 'Turkana',
    fromLat: 3.12,
    fromLon: 35.6,
    toLat: 3.12,
    toLon: 35.6,
    quantityKg: 52000,
    distanceKm: 24,
    unitFreightUsdKg: 0.08,
    fundingType: 'flexible',
    expectedSavingsUsd: 42000,
  },
  {
    fromWarehouseId: 'isiolo-hub',
    fromHubName: 'Isiolo hub',
    toDistrictId: 'marsabit',
    toDistrictName: 'Marsabit',
    fromLat: 0.35,
    fromLon: 37.58,
    toLat: 2.33,
    toLon: 37.99,
    quantityKg: 36000,
    distanceKm: 218,
    unitFreightUsdKg: 0.12,
    fundingType: 'earmarked',
    expectedSavingsUsd: 27000,
  },
];

/** Deterministic placeholder response, not a solver. Slider inputs gently scale plan quantities and costs. */
export function optimizeFixture(request: OptimizeRequest): OptimizeResponse {
  const probabilityFactor = 0.8 + request.falseAlarmTolerance * 0.35;
  const priceFactor = 1 + request.shockDeltaPct / 150;
  const holdingFactor = 1 / request.holdingCostMultiplier;
  const oilFactor = 1 + request.oilShockPct * 0.001;
  const scale = Math.max(0.35, Math.min(1.7, probabilityFactor * priceFactor * holdingFactor * oilFactor));
  const routes = baseRoutes.map((route) => ({ ...route, quantityKg: Math.round(route.quantityKg * scale) }));
  const relaxedRoutes = routes.map((route) => ({ ...route, fundingType: 'flexible' as const }));
  const baseline = Math.round(310000 * priceFactor * oilFactor);
  const stage1 = Math.round(114000 * scale);
  const recourse = Math.round(82000 / Math.max(0.6, scale));

  return {
    routes,
    relaxedRoutes,
    decisions: corridorFixture.districts.map((district) => {
      const hazardProb = request.timeline === 'slow_drought_2_4m' ? district.droughtProb : district.suddenShockProb;
      const threshold = Math.min(0.95, Math.max(0.05, district.costLossThresholdPStar + (request.falseAlarmTolerance - 0.5) * 0.15));
      const prePosition = hazardProb >= threshold;
      return {
        districtId: district.id,
        districtName: district.name,
        hazardProb,
        pStar: threshold,
        action: prePosition ? 'pre_position_grain' : 'hold_stage2_cash',
        prePositionedKg: prePosition ? Math.round(district.baselineDemandKg * scale * 0.38) : 0,
        stage2CashReserveUsd: prePosition ? 0 : Math.round(district.baselineDemandKg * district.baselineStaplePriceUsdKg),
        expectedUnmetKg: Math.round(district.baselineDemandKg * Math.max(0, 0.24 - scale * 0.08)),
      };
    }),
    metrics: {
      stage1SpendUsd: stage1,
      expectedStage2RecourseUsd: recourse,
      totalStochasticCostUsd: stage1 + recourse,
      reactiveBaselineCostUsd: baseline,
      savingsToInvestmentRatio: Number((1 + Math.max(0, baseline - stage1 - recourse) / Math.max(1, stage1)).toFixed(2)),
      extraChildrenFed: Math.round(18000 * scale),
      earmarkingOpportunityCostChildren: Math.round(2100 * Math.max(0.4, scale)),
      earmarkingOpportunityCostUsd: Math.round(16800 * Math.max(0.4, scale)),
      benchmarks: {
        bcgPwcMedianRoi: '$1.50 median / $2.60 mean (BCG/PwC)',
        faoHouseholdRoi: 'Up to $7 per $1 (FAO)',
        wfpBangladeshOutcome: '-36% days without eating (WFP)',
      },
    },
    provenance: corridorFixture.provenance,
  };
}

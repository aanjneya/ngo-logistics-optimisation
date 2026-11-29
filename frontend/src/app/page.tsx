'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  FileCheck2,
  Globe2,
  MessageSquare,
  Pause,
  Play,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import type {
  AidCluster,
  CorridorStateResponse,
  HazardTimeline,
  OptimizeResponse,
  RegionCorridorId,
  WaiverBriefResponse,
} from '../../../API_CONTRACT';
import {
  createWaiverBrief,
  fulfillTicket,
  getCorridorState,
  isRuntimeMock,
  optimize,
  parseTicket,
} from '../lib/api';
import type { MapCameraMode } from '../components/CorridorMap';
import WaiverModal from '../components/WaiverModal';
import TicketsDrawer from '../components/TicketsDrawer';

const CorridorMap = dynamic(() => import('../components/CorridorMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-xs text-slate-500">
      Loading map…
    </div>
  ),
});

const WEEK_LABELS = ['Today', 'Week +1', 'Week +2', 'Week +3', 'Week +4'];

export default function HomePage() {
  const [corridor, setCorridor] = useState<RegionCorridorId>('south_asia_up_bihar');
  const [cameraMode, setCameraMode] = useState<MapCameraMode>('south_asia_up_bihar');
  const [cluster, setCluster] = useState<AidCluster>('food');
  const [timeline, setTimeline] = useState<HazardTimeline>('slow_drought_2_4m');

  // Time-lapse & optional advanced sliders
  const [weekIndex, setWeekIndex] = useState<number>(4);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [shockDeltaPct, setShockDeltaPct] = useState<number>(15);
  const [holdingCostMultiplier, setHoldingCostMultiplier] = useState<number>(1.0);
  const [falseAlarmTolerance, setFalseAlarmTolerance] = useState<number>(0.5);
  const [oilShockPct, setOilShockPct] = useState<number>(0);
  const [showWaiverRoutes, setShowWaiverRoutes] = useState<boolean>(false);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  // API state
  const [corridorState, setCorridorState] = useState<CorridorStateResponse | null>(null);
  const [optData, setOptData] = useState<OptimizeResponse | null>(null);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string | null>(null);
  const [forceMock] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isRuntimeMock(window.location.search) : false,
  );
  const [loading, setLoading] = useState<boolean>(true);

  // Modals / drawers
  const [showTickets, setShowTickets] = useState<boolean>(false);
  const [showWaiverModal, setShowWaiverModal] = useState<boolean>(false);
  const [waiverBrief, setWaiverBrief] = useState<WaiverBriefResponse | null>(null);
  const [waiverLoading, setWaiverLoading] = useState<boolean>(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshCorridor = useCallback(async () => {
    const res = await getCorridorState(corridor, cluster, timeline, forceMock);
    if (res.response.data) {
      setCorridorState(res.response.data);
      setSelectedDistrictId((prev) =>
        res.response.data?.districts.some((d) => d.id === prev)
          ? prev
          : res.response.data?.districts[0]?.id ?? null,
      );
    }
    setLoading(false);
  }, [corridor, cluster, timeline, forceMock]);

  useEffect(() => {
    let active = true;
    getCorridorState(corridor, cluster, timeline, forceMock).then((res) => {
      if (!active) return;
      if (res.response.data) {
        setCorridorState(res.response.data);
        setSelectedDistrictId((prev) =>
          res.response.data?.districts.some((d) => d.id === prev)
            ? prev
            : res.response.data?.districts[0]?.id ?? null,
        );
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [corridor, cluster, timeline, forceMock]);

  useEffect(() => {
    let active = true;
    const effectiveShock = Math.round(-20 + (weekIndex / 4) * (shockDeltaPct + 20));
    optimize(
      {
        corridor,
        cluster,
        timeline,
        shockDeltaPct: effectiveShock,
        holdingCostMultiplier,
        falseAlarmTolerance,
        oilShockPct,
        mock: forceMock ? true : undefined,
      },
      forceMock,
    ).then((res) => {
      if (!active) return;
      if (res.response.data) {
        setOptData(res.response.data);
      }
    });
    return () => {
      active = false;
    };
  }, [
    corridor,
    cluster,
    timeline,
    weekIndex,
    shockDeltaPct,
    holdingCostMultiplier,
    falseAlarmTolerance,
    oilShockPct,
    forceMock,
  ]);

  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setWeekIndex((prev) => {
        if (prev >= 4) {
          setIsPlaying(false);
          return 4;
        }
        return prev + 1;
      });
    }, 1150);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying]);

  const handlePlayTimelapse = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    setCameraMode(corridor);
    setWeekIndex(0);
    setIsPlaying(true);
  };

  const handleOpenWaiver = async () => {
    setShowWaiverModal(true);
    setShowWaiverRoutes(true);
    if (!optData) return;
    setWaiverLoading(true);
    try {
      const res = await createWaiverBrief(
        {
          corridor,
          earmarkingOpportunityCostChildren: optData.metrics.earmarkingOpportunityCostChildren,
          earmarkingOpportunityCostUsd: optData.metrics.earmarkingOpportunityCostUsd,
          savingsToInvestmentRatio: optData.metrics.savingsToInvestmentRatio,
        },
        forceMock,
      );
      setWaiverBrief(res.response.data ?? null);
    } finally {
      setWaiverLoading(false);
    }
  };

  const handleParseTicket = async (rawText: string) => {
    await parseTicket({ corridor, rawText }, forceMock);
    await refreshCorridor();
  };

  const handleFulfillTicket = async (ticketId: string, warehouseId?: string) => {
    await fulfillTicket(ticketId, warehouseId, forceMock);
    await refreshCorridor();
  };

  const selectedDistrict = useMemo(
    () => corridorState?.districts.find((d) => d.id === selectedDistrictId) ?? corridorState?.districts[0] ?? null,
    [corridorState, selectedDistrictId],
  );

  const selectedDecision = useMemo(
    () => optData?.decisions.find((d) => d.districtId === selectedDistrict?.id) ?? null,
    [optData, selectedDistrict],
  );

  const metrics = optData?.metrics;
  const activeRouteCount = weekIndex >= 1 ? optData?.routes.length ?? 0 : 0;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      {/* Clean Minimal Top Bar */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-sm font-bold text-white">
            A
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900">AegisAid</span>
        </div>

        {/* Region Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setCameraMode('world')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition ${
              cameraMode === 'world' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            World
          </button>
          <button
            type="button"
            onClick={() => {
              setCorridor('south_asia_up_bihar');
              setCameraMode('south_asia_up_bihar');
            }}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              cameraMode === 'south_asia_up_bihar'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            North India
          </button>
          <button
            type="button"
            onClick={() => {
              setCorridor('east_africa_kenya');
              setCameraMode('east_africa_kenya');
            }}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              cameraMode === 'east_africa_kenya'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kenya
          </button>
        </div>

        {/* Right Quick Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTickets(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            NGO Network ({corridorState?.tickets.length ?? 0})
          </button>
        </div>
      </header>

      {/* Main 2-Column Minimal Layout (Hero Map + Clean Right Panel) */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Hero Map */}
        <main className="relative flex-1 bg-slate-200">
          <CorridorMap
            cameraMode={cameraMode}
            corridor={corridor}
            districts={corridorState?.districts ?? []}
            warehouses={corridorState?.warehouses ?? []}
            routes={optData?.routes ?? []}
            relaxedRoutes={optData?.relaxedRoutes ?? []}
            decisions={optData?.decisions ?? []}
            weekIndex={weekIndex}
            showWaiverRoutes={showWaiverRoutes}
            selectedDistrictId={selectedDistrictId}
            onSelectDistrict={(id) => setSelectedDistrictId(id)}
            onSelectCorridor={(c) => {
              setCorridor(c);
              setCameraMode(c);
            }}
          />

          {/* Clean Floating Legend Pill (Top-Left) */}
          <div className="pointer-events-none absolute left-4 top-4 z-[400] flex items-center gap-3 rounded-full border border-slate-200 bg-white/95 px-4 py-1.5 text-xs font-medium text-slate-700 shadow-md backdrop-blur-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Critical
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Elevated
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Hold Cash
            </span>
            <span className="inline-flex items-center gap-1.5 border-l border-slate-200 pl-3 text-blue-700">
              <Truck className="h-3.5 w-3.5" /> {activeRouteCount} NGO shipments
            </span>
          </div>

          {/* Sleek Floating Time-Lapse Control Bar (Bottom-Center) */}
          <div className="absolute bottom-5 left-1/2 z-[400] flex w-[min(92%,560px)] -translate-x-1/2 items-center gap-4 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-sm">
            <button
              type="button"
              onClick={handlePlayTimelapse}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-600"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play Time-Lapse'}
            </button>

            <div className="flex-1">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-800">{WEEK_LABELS[weekIndex]}</span>
                <span className="text-slate-500">4-Week Forecast</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={1}
                value={weekIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setWeekIndex(Number(e.target.value));
                }}
                className="aegis-slider"
                aria-label="Forecast week time-lapse"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setTimeline((t) => (t === 'slow_drought_2_4m' ? 'sudden_shock_1_6w' : 'slow_drought_2_4m'))
              }
              className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              {timeline === 'slow_drought_2_4m' ? 'Drought' : 'Flood'}
            </button>
          </div>
        </main>

        {/* Clean, Uncluttered Right Panel */}
        <aside className="z-10 flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l border-slate-200 bg-white p-5">
          {/* 1. Hero Impact Card */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
              Anticipatory Impact
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-3xl font-extrabold text-slate-900">
                {loading || !metrics ? '—' : `${metrics.savingsToInvestmentRatio.toFixed(2)}×`}
              </span>
              <span className="text-xs font-medium text-emerald-700">return per $1</span>
            </div>
            <div className="mt-2 text-xs text-slate-700">
              <strong className="font-mono text-sm text-emerald-800">
                +{metrics ? metrics.extraChildrenFed.toLocaleString() : '0'}
              </strong>{' '}
              extra children fed on same budget
            </div>
            <div className="mt-3 flex justify-between border-t border-emerald-200/80 pt-2 text-[11px] text-slate-600">
              <span>Reactive: ${metrics ? Math.round(metrics.reactiveBaselineCostUsd / 1000) : 0}k</span>
              <span className="font-semibold text-emerald-800">
                AegisAid: ${metrics ? Math.round(metrics.totalStochasticCostUsd / 1000) : 0}k
              </span>
            </div>
          </div>

          {/* 2. Selected District Card */}
          {selectedDistrict && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Selected District
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{selectedDistrict.name}</h3>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    selectedDecision?.action === 'pre_position_grain' && weekIndex >= 1
                      ? 'bg-red-100 text-red-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {selectedDecision?.action === 'pre_position_grain' && weekIndex >= 1
                    ? 'Pre-Position'
                    : 'Hold Cash'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-white p-2 shadow-2xs">
                  <div className="text-[10px] text-slate-500">Rainfall Anomaly</div>
                  <div className="font-mono font-bold text-slate-900">
                    {selectedDistrict.signalBreakdown.rainfallAnomalyPct > 0 ? '+' : ''}
                    {selectedDistrict.signalBreakdown.rainfallAnomalyPct}%
                  </div>
                </div>
                <div className="rounded-lg bg-white p-2 shadow-2xs">
                  <div className="text-[10px] text-slate-500">Staple Price Spike</div>
                  <div className="font-mono font-bold text-amber-700">
                    ${selectedDistrict.baselineStaplePriceUsdKg.toFixed(2)} → $
                    {(selectedDistrict.baselineStaplePriceUsdKg * selectedDistrict.shockPriceMultiplier).toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. Compact District List */}
          <div className="flex-1 space-y-1.5 overflow-y-auto">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Corridor Districts
            </div>
            {(optData?.decisions ?? []).map((dec) => {
              const isPrePos = dec.action === 'pre_position_grain' && weekIndex >= 1;
              return (
                <button
                  key={dec.districtId}
                  type="button"
                  onClick={() => {
                    setSelectedDistrictId(dec.districtId);
                    setCameraMode(corridor);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                    selectedDistrictId === dec.districtId
                      ? 'border-blue-300 bg-blue-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className="font-medium text-slate-800">{dec.districtName}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      isPrePos ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {isPrePos ? `${Math.round(dec.prePositionedKg / 1000)}t SHIP` : 'HOLD CASH'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Clean Footer Actions + Collapsible Advanced Drawer */}
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={handleOpenWaiver}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Donor Waiver (+{metrics ? metrics.earmarkingOpportunityCostChildren.toLocaleString() : '0'} kids)
            </button>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              <SlidersHorizontal className="h-3 w-3" />
              {showAdvanced ? 'Hide Advanced Controls' : 'Advanced Controls & Clusters'}
            </button>

            {showAdvanced && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex gap-1">
                  {(['food', 'medicine', 'hygiene'] as AidCluster[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCluster(c)}
                      className={`flex-1 rounded-lg py-1 text-[10px] font-semibold uppercase ${
                        cluster === c ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Shock Severity</span>
                    <span className="font-mono">+{shockDeltaPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={-25}
                    max={60}
                    step={5}
                    value={shockDeltaPct}
                    onChange={(e) => setShockDeltaPct(Number(e.target.value))}
                    className="aegis-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Spoilage Cost (hⱼ)</span>
                    <span className="font-mono">{holdingCostMultiplier.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.1}
                    value={holdingCostMultiplier}
                    onChange={(e) => setHoldingCostMultiplier(Number(e.target.value))}
                    className="aegis-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>False-Alarm Tolerance</span>
                    <span className="font-mono">{Math.round(falseAlarmTolerance * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={falseAlarmTolerance}
                    onChange={(e) => setFalseAlarmTolerance(Number(e.target.value))}
                    className="aegis-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Brent Oil Shock</span>
                    <span className="font-mono">{oilShockPct >= 0 ? `+${oilShockPct}%` : `${oilShockPct}%`}</span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={50}
                    step={5}
                    value={oilShockPct}
                    onChange={(e) => setOilShockPct(Number(e.target.value))}
                    className="aegis-slider"
                  />
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {showWaiverModal && (
        <WaiverModal
          brief={waiverBrief}
          loading={waiverLoading}
          onClose={() => setShowWaiverModal(false)}
        />
      )}

      {showTickets && (
        <TicketsDrawer
          corridor={corridor}
          tickets={corridorState?.tickets ?? []}
          warehouses={corridorState?.warehouses ?? []}
          onClose={() => setShowTickets(false)}
          onParseTicket={handleParseTicket}
          onFulfillTicket={handleFulfillTicket}
        />
      )}
    </div>
  );
}

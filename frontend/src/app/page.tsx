'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ClipboardList,
  CloudRain,
  FileText,
  Globe2,
  Mail,
  Pause,
  Phone,
  Play,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import type {
  AidCluster,
  CorridorStateResponse,
  DistrictDecision,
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
import { getCorridorDeskContact, getWarehouseContact } from '../lib/contacts';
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

const CLUSTER_LABELS: Record<AidCluster, string> = {
  food: 'Food',
  medicine: 'Medicine',
  hygiene: 'Hygiene',
};

function formatTonnes(kg: number): string {
  if (kg >= 1000) {
    const t = kg / 1000;
    return `${t >= 10 ? Math.round(t) : t.toFixed(1)} t`;
  }
  return `${Math.round(kg).toLocaleString()} kg`;
}

function getWeatherLabel(rainfallAnomalyPct: number): string {
  if (rainfallAnomalyPct <= -25) return `Severe dry spell (${rainfallAnomalyPct}%)`;
  if (rainfallAnomalyPct <= -10) return `Below-normal rain (${rainfallAnomalyPct}%)`;
  if (rainfallAnomalyPct >= 25) return `Flood risk (+${rainfallAnomalyPct}%)`;
  if (rainfallAnomalyPct >= 10) return `Above-normal rain (+${rainfallAnomalyPct}%)`;
  return `Near-normal rain (${rainfallAnomalyPct > 0 ? '+' : ''}${rainfallAnomalyPct}%)`;
}

function getDecisionRank(dec: DistrictDecision, weekIndex: number): number {
  if (dec.action === 'pre_position_grain' && weekIndex >= 1) return 0;
  if (dec.action === 'blocked_no_usable_stock' && weekIndex >= 1) return 1;
  return 2;
}

export default function HomePage() {
  const [corridor, setCorridor] = useState<RegionCorridorId>('south_asia_up_bihar');
  const [cameraMode, setCameraMode] = useState<MapCameraMode>('south_asia_up_bihar');
  const [cluster, setCluster] = useState<AidCluster>('food');
  const [timeline, setTimeline] = useState<HazardTimeline>('slow_drought_2_4m');

  // 4-week forecast time-lapse
  const [weekIndex, setWeekIndex] = useState<number>(4);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showWaiverRoutes, setShowWaiverRoutes] = useState<boolean>(false);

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
    const effectiveShock = Math.round(-20 + (weekIndex / 4) * 35);
    optimize(
      {
        corridor,
        cluster,
        timeline,
        shockDeltaPct: effectiveShock,
        holdingCostMultiplier: 1.0,
        falseAlarmTolerance: 0.5,
        oilShockPct: 0,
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
  }, [corridor, cluster, timeline, weekIndex, forceMock]);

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
    () =>
      corridorState?.districts.find((d) => d.id === selectedDistrictId) ??
      corridorState?.districts[0] ??
      null,
    [corridorState, selectedDistrictId],
  );

  const selectedDecision = useMemo(
    () => optData?.decisions.find((d) => d.districtId === selectedDistrict?.id) ?? null,
    [optData, selectedDistrict],
  );

  const incomingRoutes = useMemo(() => {
    if (!selectedDistrict || !optData || weekIndex < 1) return [];
    return optData.routes.filter((r) => r.toDistrictId === selectedDistrict.id);
  }, [optData, selectedDistrict, weekIndex]);

  const warehouseMap = useMemo(
    () => new Map((corridorState?.warehouses ?? []).map((w) => [w.id, w])),
    [corridorState],
  );

  const primaryContact = useMemo(() => {
    const firstRoute = incomingRoutes[0];
    if (firstRoute) {
      const wh = warehouseMap.get(firstRoute.fromWarehouseId);
      return getWarehouseContact(firstRoute.fromWarehouseId, wh?.ngoName, wh?.hubName, corridor);
    }
    const firstWh = corridorState?.warehouses[0];
    if (firstWh) {
      return getWarehouseContact(firstWh.id, firstWh.ngoName, firstWh.hubName, corridor);
    }
    return getCorridorDeskContact(corridor);
  }, [incomingRoutes, warehouseMap, corridorState, corridor]);

  const sortedDecisions = useMemo(() => {
    const list = [...(optData?.decisions ?? [])];
    return list.sort((a, b) => getDecisionRank(a, weekIndex) - getDecisionRank(b, weekIndex));
  }, [optData, weekIndex]);

  const urgentCount = useMemo(
    () =>
      (optData?.decisions ?? []).filter(
        (d) => d.action === 'pre_position_grain' && weekIndex >= 1,
      ).length,
    [optData, weekIndex],
  );

  const totalDispatchKg = useMemo(
    () =>
      weekIndex >= 1
        ? (optData?.routes ?? []).reduce((sum, r) => sum + r.quantityKg, 0)
        : 0,
    [optData, weekIndex],
  );

  const openRequestCount = useMemo(
    () => (corridorState?.tickets ?? []).filter((t) => t.status !== 'fulfilled').length,
    [corridorState],
  );

  const activeRouteCount = weekIndex >= 1 ? optData?.routes.length ?? 0 : 0;
  const isSelectedUrgent =
    selectedDecision?.action === 'pre_position_grain' && weekIndex >= 1;
  const isSelectedBlocked =
    selectedDecision?.action === 'blocked_no_usable_stock' && weekIndex >= 1;
  const reallocationKids = optData?.metrics.earmarkingOpportunityCostChildren ?? 0;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      {/* Clean NGO Operations Top Bar */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-sm font-bold text-white">
            A
          </div>
          <div className="leading-tight">
            <span className="text-base font-bold tracking-tight text-slate-900">AegisAid</span>
            <span className="ml-2 hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 sm:inline">
              NGO Field Desk
            </span>
          </div>
        </div>

        {/* Region + Aid Type Controls */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setCameraMode('world')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                cameraMode === 'world'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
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
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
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
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                cameraMode === 'east_africa_kenya'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kenya
            </button>
          </div>

          <div className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 md:flex">
            {(['food', 'medicine', 'hygiene'] as AidCluster[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCluster(c)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  cluster === c
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {CLUSTER_LABELS[c]}
              </button>
            ))}
          </div>
        </div>

        {/* Partner Requests Action */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTickets(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition hover:bg-blue-100"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Partner Requests
            {openRequestCount > 0 && (
              <span className="rounded-full bg-blue-700 px-1.5 py-0.2 text-[10px] font-bold text-white">
                {openRequestCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main 2-Column Operations Layout */}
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

          {/* Clean Operational Legend Pill (Top-Left) */}
          <div className="pointer-events-none absolute left-4 top-4 z-[400] flex items-center gap-3 rounded-full border border-slate-200 bg-white/95 px-4 py-1.5 text-xs font-medium text-slate-700 shadow-md backdrop-blur-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Dispatch Needed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Watchlist
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Monitor
            </span>
            <span className="inline-flex items-center gap-1.5 border-l border-slate-200 pl-3 text-blue-700">
              <Truck className="h-3.5 w-3.5" /> {activeRouteCount} planned deliveries
            </span>
          </div>

          {/* 4-Week Outlook Time-Lapse Bar (Bottom-Center) */}
          <div className="absolute bottom-5 left-1/2 z-[400] flex w-[min(92%,560px)] -translate-x-1/2 items-center gap-4 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-xl backdrop-blur-sm">
            <button
              type="button"
              onClick={handlePlayTimelapse}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-600"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pause' : 'Play Outlook'}
            </button>

            <div className="flex-1">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-800">{WEEK_LABELS[weekIndex]}</span>
                <span className="text-slate-500">4-Week Field Outlook</span>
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
                aria-label="Forecast week outlook"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setTimeline((t) =>
                  t === 'slow_drought_2_4m' ? 'sudden_shock_1_6w' : 'slow_drought_2_4m',
                )
              }
              className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              {timeline === 'slow_drought_2_4m' ? 'Drought' : 'Flood'}
            </button>
          </div>
        </main>

        {/* Right Operations Panel — Built for NGO Coordinators */}
        <aside className="z-10 flex w-96 shrink-0 flex-col gap-4 overflow-y-auto border-l border-slate-200 bg-white p-5">
          {/* 1. Simple Operational Status Strip */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Action Needed
              </div>
              <div className="mt-0.5 font-semibold text-slate-900">
                {loading
                  ? 'Checking corridor…'
                  : urgentCount > 0
                    ? `${urgentCount} of ${corridorState?.districts.length ?? 0} districts need stock`
                    : 'No urgent dispatches today'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Planned Volume
              </div>
              <div className="mt-0.5 font-semibold text-blue-700">
                {totalDispatchKg > 0 ? formatTonnes(totalDispatchKg) : 'Standby'}
              </div>
            </div>
          </div>

          {/* 2. Selected District Action Brief */}
          {selectedDistrict && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    District Brief
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{selectedDistrict.name}</h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    isSelectedUrgent
                      ? 'bg-red-100 text-red-700'
                      : isSelectedBlocked
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {isSelectedUrgent
                    ? 'Dispatch Now'
                    : isSelectedBlocked
                      ? 'Stock Restricted'
                      : 'Monitor'}
                </span>
              </div>

              {/* Plain-English Guidance */}
              <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                {isSelectedUrgent && selectedDecision
                  ? `Pre-position ${formatTonnes(selectedDecision.prePositionedKg)} of ${CLUSTER_LABELS[cluster].toLowerCase()} supplies before local market prices climb.`
                  : isSelectedBlocked
                    ? 'Risk is rising here, but nearby partner stock is restricted by donor earmarking. Request a reallocation waiver below.'
                    : 'Conditions are currently manageable. Hold local funds ready and check back next week rather than shipping early.'}
              </p>

              {/* Only the 3 Field Facts Helpful to an NGO */}
              <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    Children under 5 at risk
                  </span>
                  <span className="font-semibold text-slate-900">
                    {selectedDistrict.childrenUnder5AtRisk.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
                    Expected local price
                  </span>
                  <span className="font-semibold text-amber-800">
                    ${selectedDistrict.baselineStaplePriceUsdKg.toFixed(2)} → $
                    {(
                      selectedDistrict.baselineStaplePriceUsdKg *
                      selectedDistrict.shockPriceMultiplier
                    ).toFixed(2)}
                    /kg
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <CloudRain className="h-3.5 w-3.5 text-blue-500" />
                    Weather outlook
                  </span>
                  <span className="font-medium text-slate-800">
                    {getWeatherLabel(selectedDistrict.signalBreakdown.rainfallAnomalyPct)}
                  </span>
                </div>
              </div>

              {/* Incoming Deliveries to this District */}
              {incomingRoutes.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Recommended Deliveries
                  </div>
                  <div className="space-y-1.5">
                    {incomingRoutes.map((route) => (
                      <div
                        key={`${route.fromWarehouseId}-${route.toDistrictId}`}
                        className="flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/60 px-2.5 py-1.5 text-xs"
                      >
                        <span className="font-medium text-slate-800">{route.fromHubName}</span>
                        <span className="font-semibold text-blue-800">
                          {formatTonnes(route.quantityKg)} · {Math.round(route.distanceKm)} km
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Contact Info Section (Email + Phone, no WhatsApp links) */}
              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Contact Info
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 text-xs">
                  <div className="font-semibold text-slate-900">{primaryContact.organization}</div>
                  <div className="text-[11px] text-slate-500">{primaryContact.role}</div>
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <a
                        href={`mailto:${primaryContact.email}`}
                        className="truncate text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        {primaryContact.email}
                      </a>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <a
                        href={`tel:${primaryContact.phone.replace(/\s+/g, '')}`}
                        className="text-[11px] font-medium text-slate-800 hover:underline"
                      >
                        {primaryContact.phone}
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. Priority District List */}
          <div className="flex-1 space-y-1.5 overflow-y-auto">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Districts by Priority
            </div>
            {sortedDecisions.map((dec) => {
              const isPrePos = dec.action === 'pre_position_grain' && weekIndex >= 1;
              const isBlocked = dec.action === 'blocked_no_usable_stock' && weekIndex >= 1;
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
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      isPrePos
                        ? 'bg-red-100 text-red-700'
                        : isBlocked
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {isPrePos
                      ? `Ship ${formatTonnes(dec.prePositionedKg)}`
                      : isBlocked
                        ? 'Restricted'
                        : 'Monitor'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 4. Practical Donor Reallocation Action */}
          {reallocationKids > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <button
                type="button"
                onClick={handleOpenWaiver}
                className="flex w-full items-center justify-between rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-left transition hover:bg-violet-100"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-violet-700" />
                  <div>
                    <div className="text-xs font-semibold text-violet-900">
                      Request Donor Reallocation
                    </div>
                    <div className="text-[11px] text-violet-700">
                      Unlock restricted stock for ~{reallocationKids.toLocaleString()} more children
                    </div>
                  </div>
                </div>
              </button>
            </div>
          )}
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

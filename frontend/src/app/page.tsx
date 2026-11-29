'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CorridorStateResponse, DistrictDecision, HazardTimeline, OptimizeResponse, WaiverBriefResponse } from '../../../API_CONTRACT';
import { createWaiverBrief, getCorridorState, isRuntimeMock, optimize } from '../lib/api';
import OfflineCorridorMap from '../components/OfflineCorridorMap';
import WaiverModal from '../components/WaiverModal';

const CORRIDOR = 'east_africa_kenya' as const;
const INITIAL_INPUTS = { shockDeltaPct: 15, holdingCostMultiplier: 1, falseAlarmTolerance: 0.5, oilShockPct: 0 };
const money = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;
const quantity = (value: number) => `${Math.round(value).toLocaleString('en-US')} kg`;

function actionLabel(decision?: DistrictDecision): string {
  if (!decision) return 'Waiting for plan';
  if (decision.action === 'pre_position_grain') return 'Buy now';
  if (decision.action === 'blocked_no_usable_stock') return 'Blocked: no usable stock';
  return 'Hold cash';
}

function actionTone(decision?: DistrictDecision): string {
  if (decision?.action === 'blocked_no_usable_stock') return 'border-rose-200 bg-rose-50 text-rose-800';
  if (decision?.action === 'pre_position_grain') return 'border-amber-200 bg-amber-50 text-amber-900';
  return 'border-stone-200 bg-stone-100 text-stone-700';
}

export default function HomePage() {
  const [timeline, setTimeline] = useState<HazardTimeline>('slow_drought_2_4m');
  const [inputs, setInputs] = useState(INITIAL_INPUTS);
  const [corridorState, setCorridorState] = useState<CorridorStateResponse | null>(null);
  const [plan, setPlan] = useState<OptimizeResponse | null>(null);
  const [loadedTimeline, setLoadedTimeline] = useState<HazardTimeline | null>(null);
  const [completedPlanKey, setCompletedPlanKey] = useState('');
  const [mocked, setMocked] = useState(false);
  const [activeNgo, setActiveNgo] = useState('Community Nutrition Alliance');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string | null>(null);
  const [focusedDistrictId, setFocusedDistrictId] = useState<string | null>(null);
  const [showWaiver, setShowWaiver] = useState(false);
  const [waiverBrief, setWaiverBrief] = useState<WaiverBriefResponse | null>(null);
  const [waiverLoading, setWaiverLoading] = useState(false);
  const [runtimeMock, setRuntimeMock] = useState(false);
  const planKey = JSON.stringify([timeline, inputs]);
  const stateLoading = loadedTimeline !== timeline;
  const planLoading = completedPlanKey !== planKey;

  useEffect(() => {
    const timer = window.setTimeout(() => setRuntimeMock(isRuntimeMock(window.location.search)), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    void getCorridorState(CORRIDOR, 'food', timeline, runtimeMock).then((result) => {
      if (!active) return;
      setCorridorState(result.response.data ?? null);
      setActiveNgo((current) => result.response.data?.warehouses.some((warehouse) => warehouse.ngoName === current)
        ? current : result.response.data?.warehouses[0]?.ngoName ?? '');
      setSelectedDistrictId((current) => result.response.data?.districts.some((district) => district.id === current)
        ? current : result.response.data?.districts.find((district) => district.id === 'ke_garissa')?.id ?? result.response.data?.districts[0]?.id ?? null);
      setMocked((current) => current || result.mocked || result.response.mocked === true);
      setLoadedTimeline(timeline);
    });
    return () => { active = false; };
  }, [timeline, runtimeMock]);

  useEffect(() => {
    let active = true;
    if (!corridorState) return () => { active = false; };
    const timer = window.setTimeout(() => {
      void optimize({ corridor: CORRIDOR, cluster: 'food', timeline, ...inputs, mock: runtimeMock || undefined }, runtimeMock).then((result) => {
        if (!active) return;
        setPlan(result.response.data ?? null);
        setMocked((current) => current || result.mocked || result.response.mocked === true);
        setCompletedPlanKey(planKey);
      });
    }, 160);
    return () => { active = false; window.clearTimeout(timer); };
  }, [corridorState, inputs, timeline, runtimeMock, planKey]);

  const districts = useMemo(() => corridorState?.districts ?? [], [corridorState]);
  const warehouses = useMemo(() => corridorState?.warehouses ?? [], [corridorState]);
  const organizationNames = useMemo(() => Array.from(new Set(warehouses.map((warehouse) => warehouse.ngoName))), [warehouses]);
  const ownWarehouses = useMemo(() => warehouses.filter((warehouse) => warehouse.ngoName === activeNgo), [warehouses, activeNgo]);
  const partnerWarehouses = useMemo(() => warehouses.filter((warehouse) => warehouse.ngoName !== activeNgo), [warehouses, activeNgo]);
  const ownStockKg = ownWarehouses.reduce((sum, warehouse) => sum + warehouse.availableKg, 0);
  const ownCapacityKg = ownWarehouses.reduce((sum, warehouse) => sum + warehouse.capacityKg, 0);
  const ownStockShare = ownCapacityKg > 0 ? Math.min(100, ownStockKg / ownCapacityKg * 100) : 0;
  const routes = plan?.routes ?? [];
  const totalPlannedKg = routes.reduce((sum, route) => sum + route.quantityKg, 0);
  const activeRouteCount = new Set(routes.map((route) => route.toDistrictId)).size;
  const selectedDistrict = districts.find((district) => district.id === selectedDistrictId) ?? null;
  const selectedDecision = plan?.decisions.find((decision) => decision.districtId === selectedDistrictId);
  const actionCount = plan?.decisions.filter((decision) => decision.action === 'pre_position_grain').length ?? 0;
  const holdCount = plan?.decisions.filter((decision) => decision.action === 'hold_stage2_cash').length ?? 0;
  const blockedCount = plan?.decisions.filter((decision) => decision.action === 'blocked_no_usable_stock').length ?? 0;

  const updateInput = (key: keyof typeof INITIAL_INPUTS, value: number) => setInputs((current) => ({ ...current, [key]: value }));
  const openWaiver = useCallback(async () => {
    if (!plan) return;
    setShowWaiver(true);
    setWaiverBrief(null);
    setWaiverLoading(true);
    const result = await createWaiverBrief({
      corridor: CORRIDOR,
      earmarkingOpportunityCostChildren: plan.metrics.earmarkingOpportunityCostChildren,
      earmarkingOpportunityCostUsd: plan.metrics.earmarkingOpportunityCostUsd,
      savingsToInvestmentRatio: plan.metrics.savingsToInvestmentRatio,
    }, runtimeMock);
    setWaiverBrief(result.response.data ?? null);
    setMocked((current) => current || result.mocked || result.response.mocked === true);
    setWaiverLoading(false);
  }, [plan, runtimeMock]);

  const partnerGroups = useMemo(() => partnerWarehouses.reduce<Record<string, typeof warehouses>>((groups, warehouse) => {
    groups[warehouse.ngoName] = [...(groups[warehouse.ngoName] ?? []), warehouse];
    return groups;
  }, {}), [partnerWarehouses]);

  return (
    <main className="flex h-dvh min-h-[640px] flex-col overflow-hidden bg-[#e9e6e1] text-stone-900">
      <header className="z-20 flex h-16 shrink-0 items-center gap-5 border-b border-stone-300 bg-white px-5">
        <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-500 text-sm font-black text-white">A</span><div><div className="text-base font-bold tracking-tight">AegisAid</div><div className="text-[11px] text-stone-500">Planning workspace for NGOs</div></div></div>
        <div className="h-8 w-px bg-stone-200" />
        <label className="flex min-w-0 items-center gap-2 text-xs text-stone-500"><span className="whitespace-nowrap">Demo workspace</span><select aria-label="Select demo NGO" value={activeNgo} onChange={(event) => setActiveNgo(event.target.value)} className="max-w-[260px] truncate rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"><option value="" disabled>Select an NGO</option>{organizationNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
        <div className="ml-auto flex items-center gap-2"><span className="rounded-full border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700">Kenya · Food</span><span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold tracking-wide text-amber-900">{mocked || runtimeMock ? 'MOCK DATA' : 'LIVE DATA'}</span></div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[300px_minmax(360px,1fr)_360px] gap-3 p-3 max-[1100px]:grid-cols-[280px_minmax(0,1fr)] max-[1100px]:overflow-y-auto max-[760px]:flex max-[760px]:flex-col max-[760px]:overflow-y-auto">
        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-2xl border border-stone-300 bg-white p-4 shadow-sm">
          <section>
            <div className="flex items-start justify-between gap-2"><div><div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">Your organisation</div><h1 className="mt-1 text-lg font-bold leading-tight">{activeNgo || 'Choose a demo NGO'}</h1></div><span className="shrink-0 rounded-md bg-stone-100 px-2 py-1 text-[10px] font-semibold text-stone-500">DEMO PROFILE</span></div>
            <p className="mt-2 text-xs leading-relaxed text-stone-600">Review your food stock, test a shock scenario, and see where an early purchase could help.</p>
          </section>

          <section className="rounded-xl border border-stone-200 bg-stone-50 p-3" aria-label="Your current stock">
            <div className="flex items-center justify-between text-xs"><span className="font-semibold text-stone-700">Your available food stock</span><span className="text-stone-500">of {quantity(ownCapacityKg)}</span></div>
            <div className="mt-2 flex items-baseline gap-1"><strong className="text-2xl tracking-tight">{Math.round(ownStockKg / 1000).toLocaleString()}</strong><span className="text-sm text-stone-500">tonnes</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200"><div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${ownStockShare}%` }} /></div>
            <p className="mt-2 text-[11px] text-stone-500">{ownWarehouses.length} listed hub{ownWarehouses.length === 1 ? '' : 's'} · illustrative stock records</p>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between"><h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">Your hubs</h2><span className="text-[11px] text-stone-400">Available / capacity</span></div>
            {stateLoading && <div className="rounded-lg bg-stone-100 p-3 text-xs text-stone-500">Loading your stock…</div>}
            {!stateLoading && ownWarehouses.length === 0 && <div className="rounded-lg border border-dashed border-stone-300 p-3 text-xs text-stone-500">No hubs are linked to this demo profile.</div>}
            <div className="space-y-2">{ownWarehouses.map((warehouse) => <div key={warehouse.id} className="rounded-lg border border-stone-200 p-3"><div className="flex items-start justify-between gap-2"><div><div className="text-sm font-semibold">{warehouse.hubName}</div><div className="mt-0.5 text-[11px] text-stone-500">{warehouse.fundingType === 'earmarked' ? `Earmarked${warehouse.earmarkedDistrictId ? ` for ${districts.find((district) => district.id === warehouse.earmarkedDistrictId)?.name ?? 'a district'}` : ''}` : 'Flexible stock'}</div></div><span className="whitespace-nowrap text-xs font-semibold">{Math.round(warehouse.availableKg / 1000)} t</span></div><div className="mt-2 text-[11px] text-stone-500">{quantity(warehouse.availableKg)} / {quantity(warehouse.capacityKg)}</div></div>)}</div>
          </section>

          <section className="border-t border-stone-200 pt-3">
            <div className="flex items-center justify-between"><h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">Plan assumptions</h2><button type="button" onClick={() => setInputs(INITIAL_INPUTS)} className="text-xs font-semibold text-amber-800 hover:text-amber-950">Reset</button></div>
            <div className="mt-3 space-y-3">
              <RangeControl label="Crisis severity" value={inputs.shockDeltaPct} min={-20} max={60} step={1} display={`${inputs.shockDeltaPct}%`} onChange={(value) => updateInput('shockDeltaPct', value)} />
              <RangeControl label="Storage cost" value={inputs.holdingCostMultiplier} min={0.5} max={2} step={0.05} display={`${inputs.holdingCostMultiplier.toFixed(2)}×`} onChange={(value) => updateInput('holdingCostMultiplier', value)} />
            </div>
            <details className="mt-3 border-t border-stone-200 pt-2"><summary className="cursor-pointer text-xs font-semibold text-stone-600">More assumptions</summary><div className="mt-3 space-y-3"><RangeControl label="Accepted false alarms" value={inputs.falseAlarmTolerance} min={0} max={1} step={0.05} display={`${Math.round(inputs.falseAlarmTolerance * 100)}%`} onChange={(value) => updateInput('falseAlarmTolerance', value)} /><RangeControl label="Oil price scenario" value={inputs.oilShockPct} min={-20} max={50} step={1} display={`${inputs.oilShockPct > 0 ? '+' : ''}${inputs.oilShockPct}%`} onChange={(value) => updateInput('oilShockPct', value)} /></div></details>
          </section>

          <section className="mt-auto border-t border-stone-200 pt-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">Partner NGOs in this demo</h2>
            <div className="mt-2 space-y-2">{Object.entries(partnerGroups).map(([name, partnerHubs]) => <button key={name} type="button" onClick={() => setActiveNgo(name)} className="w-full rounded-lg border border-stone-200 px-3 py-2 text-left hover:border-amber-400 hover:bg-amber-50"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">{name}</span><span className="text-[11px] font-semibold text-stone-600">{Math.round(partnerHubs.reduce((sum, hub) => sum + hub.availableKg, 0) / 1000)} t</span></div><div className="mt-1 text-[11px] text-stone-500">{partnerHubs.map((hub) => hub.hubName).join(', ')}</div><div className="mt-1 text-[10px] text-stone-400">Public contact not included in demo data</div></button>)}</div>
            {Object.keys(partnerGroups).length === 0 && <p className="mt-2 text-xs text-stone-500">Partner profiles appear when corridor data is available.</p>}
          </section>
        </aside>

        <section className="ngo-map-shell relative flex min-h-0 max-[1100px]:min-h-[420px] flex-col overflow-hidden rounded-2xl border border-stone-300 bg-stone-200 shadow-sm" aria-label="Kenya food response corridor map">
          <div className="pointer-events-none absolute left-3 top-3 z-[400] rounded-xl border border-white/80 bg-white/95 px-3 py-2 shadow-sm"><div className="text-xs font-bold">Kenya food response</div><div className="mt-0.5 text-[11px] text-stone-500">District risk · NGO hubs · schematic routes</div></div>
          {!stateLoading && districts.length === 0 ? <div className="absolute inset-0 z-[500] grid place-items-center bg-stone-100/90 p-8 text-center"><div><div className="font-semibold">Kenya corridor data is unavailable</div><p className="mt-1 text-sm text-stone-600">Try the illustrative demo mode with <code>?mock=1</code>.</p></div></div> : <OfflineCorridorMap activeNgoName={activeNgo} districts={districts} warehouses={warehouses} routes={routes} decisions={plan?.decisions ?? []} selectedDistrictId={selectedDistrictId} focusedDistrictId={focusedDistrictId} onSelectDistrict={(id) => { setSelectedDistrictId(id); setFocusedDistrictId(null); }} onFocusRoutes={setFocusedDistrictId} />}
          {stateLoading && <div className="absolute inset-0 z-[500] grid place-items-center bg-stone-100/70 text-sm text-stone-600">Loading the corridor for {activeNgo || 'your organisation'}…</div>}
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-white/80 bg-white/95 px-3 py-2 text-[11px] font-medium text-stone-700 shadow-sm"><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-red-500" />Blocked</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-amber-500" />Buy now</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Hold cash</span><span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-3 rounded bg-amber-600" />Your routes</span><span className="inline-flex items-center gap-1.5"><i className="h-0.5 w-3 rounded bg-slate-500" />Partner routes</span><span className="border-l border-stone-300 pl-3 text-stone-500">Illustrative data · routes are schematic</span></div>
          {planLoading && !stateLoading && <div className="absolute right-3 top-3 z-[400] rounded-lg border border-stone-300 bg-white/95 px-3 py-2 text-xs text-stone-600 shadow-sm">Updating the simulation…</div>}
        </section>

        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-2xl border border-stone-300 bg-white p-4 shadow-sm">
          <section>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">Corridor simulation</div>
            <h2 className="mt-1 text-lg font-bold leading-tight">{planLoading && !plan ? 'Preparing your plan…' : totalPlannedKg > 0 ? `Pre-position ${Math.round(totalPlannedKg / 1000)} t to ${activeRouteCount} districts` : 'Hold cash and monitor risk'}</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">Shared Kenya demo plan using the listed partner stock. This is a simulation, not a purchase order.</p>
          </section>

          <section className="rounded-xl bg-stone-900 p-4 text-white"><div className="text-[11px] font-semibold uppercase tracking-wider text-stone-300">Extra children reached</div><div className="mt-1 text-4xl font-bold tracking-tight">{plan ? Math.round(plan.metrics.extraChildrenFed).toLocaleString('en-US') : '—'}</div><div className="mt-1 text-xs text-stone-300">Simulation estimate · children</div></section>

          <section className="rounded-xl border border-stone-200 p-3"><div className="flex items-center justify-between"><h3 className="text-xs font-bold">Choose a planning horizon</h3><span className="text-[10px] text-stone-500">Illustrative</span></div><div className="mt-2 grid grid-cols-2 gap-2"><TimelineButton active={timeline === 'slow_drought_2_4m'} onClick={() => setTimeline('slow_drought_2_4m')}>Slow drought · 2–4 mo</TimelineButton><TimelineButton active={timeline === 'sudden_shock_1_6w'} onClick={() => setTimeline('sudden_shock_1_6w')}>Sudden shock · 1–6 wk</TimelineButton></div></section>

          <section className="rounded-xl border border-stone-200 p-3"><div className="flex items-center justify-between"><h3 className="text-xs font-bold">Buy early vs. respond later</h3><span className="text-[10px] text-stone-500">USD</span></div><div className="mt-3 space-y-3">{[
            { label: 'Pre-positioned', value: plan?.metrics.totalStochasticCostUsd ?? 0, color: 'bg-amber-500' },
            { label: 'Reactive baseline', value: plan?.metrics.reactiveBaselineCostUsd ?? 0, color: 'bg-stone-500' },
          ].map((bar) => { const maximum = Math.max(plan?.metrics.reactiveBaselineCostUsd ?? 0, plan?.metrics.totalStochasticCostUsd ?? 0, 1); return <div key={bar.label}><div className="mb-1 flex justify-between gap-2 text-[11px]"><span className="text-stone-600">{bar.label}</span><strong>{plan ? money(bar.value) : '—'}</strong></div><div className="h-2 overflow-hidden rounded-full bg-stone-100"><div className={`h-full rounded-full ${bar.color} transition-all duration-200`} style={{ width: `${bar.value / maximum * 100}%` }} /></div></div>; })}</div></section>

          <section className="grid grid-cols-3 gap-2 text-center"><CountCard label="Buy now" count={actionCount} tone="text-amber-800 bg-amber-50" /><CountCard label="Hold cash" count={holdCount} tone="text-stone-700 bg-stone-100" /><CountCard label="Blocked" count={blockedCount} tone="text-rose-800 bg-rose-50" /></section>

          <section className="rounded-xl border border-stone-200 p-3"><div className="flex items-center justify-between gap-2"><div><h3 className="text-xs font-bold">Selected district</h3><p className="mt-0.5 text-[11px] text-stone-500">Click a district on the map or choose below</p></div><select value={selectedDistrictId ?? ''} onChange={(event) => setSelectedDistrictId(event.target.value)} className="max-w-36 rounded-md border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold"><option value="" disabled>Select</option>{districts.map((district) => <option key={district.id} value={district.id}>{district.name}</option>)}</select></div>
            {selectedDistrict && <div className="mt-3 border-t border-stone-200 pt-3"><div className="flex items-start justify-between gap-2"><div><div className="text-sm font-bold">{selectedDistrict.name}</div><div className="mt-1 text-xs text-stone-500">Risk {Math.round((selectedDecision?.hazardProb ?? selectedDistrict.droughtProb) * 100)}% · trigger p* {Math.round((selectedDecision?.pStar ?? selectedDistrict.costLossThresholdPStar) * 100)}%</div></div><span className={`rounded-full border px-2 py-1 text-[10px] font-bold ${actionTone(selectedDecision)}`}>{actionLabel(selectedDecision)}</span></div><div className="mt-3 grid grid-cols-2 gap-2 text-[11px]"><div className="rounded-lg bg-stone-50 p-2"><div className="text-stone-500">Children at risk</div><strong className="mt-1 block text-sm">{Math.round(selectedDistrict.childrenUnder5AtRisk).toLocaleString()}</strong></div><div className="rounded-lg bg-stone-50 p-2"><div className="text-stone-500">Planned purchase</div><strong className="mt-1 block text-sm">{quantity(selectedDecision?.prePositionedKg ?? 0)}</strong></div></div></div>}
            {plan && <div className="mt-3 max-h-44 space-y-1 overflow-y-auto border-t border-stone-200 pt-2">{plan.decisions.map((decision) => <button key={decision.districtId} type="button" onClick={() => setSelectedDistrictId(decision.districtId)} className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-stone-50 ${selectedDistrictId === decision.districtId ? 'bg-stone-50' : ''}`}><span className="text-xs font-medium">{decision.districtName}</span><span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${actionTone(decision)}`}>{actionLabel(decision)}</span></button>)}</div>}
          </section>

          <section className="rounded-xl border border-stone-200 p-3"><div className="flex items-center justify-between"><h3 className="text-xs font-bold">Plan economics</h3><span className="text-[10px] text-stone-500">Simulation · USD</span></div><dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px]"><dt className="text-stone-500">Stage 1 spend</dt><dd className="text-right font-semibold">{plan ? money(plan.metrics.stage1SpendUsd) : '—'}</dd><dt className="text-stone-500">Expected Stage 2</dt><dd className="text-right font-semibold">{plan ? money(plan.metrics.expectedStage2RecourseUsd) : '—'}</dd><dt className="text-stone-500">Savings / $1 invested</dt><dd className="text-right font-semibold">{plan ? `$${plan.metrics.savingsToInvestmentRatio.toFixed(2)} / $1` : '—'}</dd><dt className="text-stone-500">Your stock ready</dt><dd className="text-right font-semibold">{quantity(ownStockKg)}</dd></dl><button type="button" onClick={openWaiver} disabled={!plan} className="mt-3 w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50">Review donor flexibility brief</button></section>

          <section className="mt-auto border-t border-stone-200 pt-2 text-[10px] leading-relaxed text-stone-500"><div>{mocked || runtimeMock ? 'MOCK · NGO names, stock, district inputs, and route assumptions are illustrative.' : 'LIVE · Organisation and corridor values are from the API response.'}</div><div className="mt-1">Partner contact details are not included in the current data.</div></section>
        </aside>
      </div>
      {showWaiver && <WaiverModal brief={waiverBrief} loading={waiverLoading} onClose={() => setShowWaiver(false)} />}
    </main>
  );
}

function RangeControl({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void }) {
  return <label className="block"><span className="flex items-center justify-between text-xs font-medium text-stone-700"><span>{label}</span><output className="font-semibold text-amber-800">{display}</output></span><input className="aegis-slider mt-1 w-full" type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} /><span className="mt-0.5 flex justify-between text-[10px] text-stone-400"><span>{min}</span><span>{max}</span></span></label>;
}

function TimelineButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" onClick={onClick} className={`rounded-lg border px-2 py-2 text-left text-[10px] font-semibold leading-tight transition ${active ? 'border-amber-400 bg-amber-50 text-amber-950' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'}`}>{children}</button>;
}

function CountCard({ label, count, tone }: { label: string; count: number; tone: string }) {
  return <div className={`rounded-xl px-2 py-2 ${tone}`}><div className="text-lg font-bold">{count}</div><div className="text-[10px] font-semibold">{label}</div></div>;
}

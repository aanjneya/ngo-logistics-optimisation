'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CorridorStateResponse, DistrictDecision, HazardTimeline, OptimizeRequest, OptimizeResponse, WaiverBriefResponse } from '../../../API_CONTRACT';
import OfflineCorridorMap from '../components/OfflineCorridorMap';
import { createWaiverBrief, getCorridorState, isRuntimeMock, optimize, type ApiSource } from '../lib/api';

const START: Omit<OptimizeRequest, 'corridor' | 'cluster' | 'timeline'> = {
  shockDeltaPct: 15, holdingCostMultiplier: 1, falseAlarmTolerance: 0.5, oilShockPct: 10,
};
const money = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;
const number = (value: number) => Math.round(value).toLocaleString('en-US');
const sourceName: Record<ApiSource, string> = { live: 'LIVE', 'backend-mock': 'BACKEND MOCK', 'offline-fallback': 'OFFLINE FALLBACK' };
function actionLabel(action?: DistrictDecision['action']): string {
  if (action === 'pre_position_grain') return 'Buy now';
  if (action === 'blocked_no_usable_stock') return 'Blocked: no usable stock';
  return 'Hold cash';
}

export default function Home() {
  const [timeline, setTimeline] = useState<HazardTimeline>('slow_drought_2_4m');
  const [controls, setControls] = useState(START);
  const [state, setState] = useState<CorridorStateResponse | null>(null);
  const [plan, setPlan] = useState<OptimizeResponse | null>(null);
  const [stateSource, setStateSource] = useState<ApiSource>('offline-fallback');
  const [planSource, setPlanSource] = useState<ApiSource>('offline-fallback');
  const [stateError, setStateError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [routeView, setRouteView] = useState<'flexible' | 'earmarked'>('earmarked');
  const [runtimeMock, setRuntimeMock] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [briefLoading, setBriefLoading] = useState(false);
  const [brief, setBrief] = useState<WaiverBriefResponse | null>(null);
  const [briefError, setBriefError] = useState('');
  const [briefSource, setBriefSource] = useState<ApiSource>('offline-fallback');
  const sequence = useRef(0);
  const source: ApiSource = stateSource === 'offline-fallback' || planSource === 'offline-fallback'
    ? 'offline-fallback' : stateSource === 'backend-mock' || planSource === 'backend-mock' ? 'backend-mock' : 'live';
  const visibleRoutes = routeView === 'earmarked' ? plan?.routes ?? [] : plan?.relaxedRoutes ?? [];
  const activeDecisions = routeView === 'earmarked' ? plan?.decisions ?? [] : plan?.relaxedDecisions ?? [];
  const activeMetrics = routeView === 'earmarked' ? plan?.metrics : plan?.relaxedMetrics;

  useEffect(() => {
    const initial = window.setTimeout(() => setRuntimeMock(isRuntimeMock(window.location.search)), 0);
    const updateMock = () => setRuntimeMock(isRuntimeMock(window.location.search));
    window.addEventListener('popstate', updateMock);
    return () => { window.clearTimeout(initial); window.removeEventListener('popstate', updateMock); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void getCorridorState({ timeline }, runtimeMock, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.response.data ?? null);
      setStateSource(result.source);
      if (result.fallbackReason) setStateError('Backend unavailable; illustrative offline data shown.');
    });
    return () => controller.abort();
  }, [timeline, runtimeMock]);

  useEffect(() => {
    if (!state) return;
    const requestId = ++sequence.current;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const request: OptimizeRequest = {
        corridor: state.corridor, cluster: state.cluster, timeline, ...controls, mock: runtimeMock,
      };
      void optimize(request, runtimeMock, controller.signal).then((result) => {
        if (controller.signal.aborted || requestId !== sequence.current) return;
        setPlan(result.response.data ?? null);
        setPlanSource(result.source);
        setCalculating(false);
      });
    }, 220);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [state, timeline, controls, runtimeMock]);

  const reset = useCallback(() => { setCalculating(true); setControls(START); setTimeline('slow_drought_2_4m'); setRouteView('earmarked'); setSelectedId(null); setStateError(''); }, []);
  const change = (key: keyof typeof START, value: number) => { setCalculating(true); setControls((current) => ({ ...current, [key]: value })); };
  const changeTimeline = (value: HazardTimeline) => { setCalculating(true); setStateError(''); setTimeline(value); };
  const districts = state?.districts ?? [];
  const selected = districts.find((district) => district.id === selectedId);
  const selectedDecision = activeDecisions.find((decision) => decision.districtId === selectedId);
  const totalKg = visibleRoutes.reduce((sum, route) => sum + route.quantityKg, 0);
  const districtCount = new Set(visibleRoutes.map((route) => route.toDistrictId)).size;
  const chartData = useMemo(() => activeMetrics ? [
    { name: 'Pre-positioned', cost: activeMetrics.totalStochasticCostUsd },
    { name: 'Reactive', cost: activeMetrics.reactiveBaselineCostUsd },
  ] : [], [activeMetrics]);

  const openDonorBrief = async () => {
    if (!state || !activeMetrics) return;
    setBriefOpen(true);
    setBrief(null);
    setBriefError('');
    setBriefLoading(true);
    const result = await createWaiverBrief({
      corridor: state.corridor,
      earmarkingOpportunityCostChildren: activeMetrics.earmarkingOpportunityCostChildren,
      earmarkingOpportunityCostUsd: activeMetrics.earmarkingOpportunityCostUsd,
      savingsToInvestmentRatio: activeMetrics.savingsToInvestmentRatio,
    });
    setBrief(result.response.data ?? null);
    setBriefSource(result.source);
    setBriefError(result.fallbackReason ?? result.response.error?.message ?? 'The donor letter could not be generated.');
    setBriefLoading(false);
  };

  return (
    <main className="command-center">
      <header className="topbar">
        <div className="brand">AegisAid</div>
        <div className="corridor-label"><span className="eyebrow">Corridor</span><strong>Kenya</strong><span className="disabled-option">North India</span></div>
        <div className="timeline-switch" role="group" aria-label="Shock timeline">
          <button className={timeline === 'slow_drought_2_4m' ? 'active' : ''} onClick={() => changeTimeline('slow_drought_2_4m')}>Slow drought · 2–4 mo</button>
          <button className={timeline === 'sudden_shock_1_6w' ? 'active' : ''} onClick={() => changeTimeline('sudden_shock_1_6w')}>Sudden shock · 1–6 wk</button>
        </div>
        <div className={`source-badge source-${source}`} title={stateError || 'Data source status'}><span className="status-dot" />{sourceName[source]}</div>
      </header>

      <div className="workspace">
        <aside className="controls-panel panel">
          <div className="panel-heading"><div><div className="eyebrow">Planning inputs</div><h1>Food response</h1></div><span className="cluster-tag">Food</span></div>
          <div className="control-list">
            <Slider label="Price shock" value={controls.shockDeltaPct} min={-20} max={60} step={1} display={`${controls.shockDeltaPct}%`} onChange={(v) => change('shockDeltaPct', v)} />
            <Slider label="Storage cost" value={controls.holdingCostMultiplier} min={0.5} max={2} step={0.05} display={`${controls.holdingCostMultiplier.toFixed(2)}×`} onChange={(v) => change('holdingCostMultiplier', v)} />
            <Slider label="Accepted false alarms" value={controls.falseAlarmTolerance} min={0} max={1} step={0.01} display={`${Math.round(controls.falseAlarmTolerance * 100)}%`} onChange={(v) => change('falseAlarmTolerance', v)} />
            <Slider label="Oil shock" value={controls.oilShockPct} min={-30} max={80} step={1} display={`${controls.oilShockPct}%`} onChange={(v) => change('oilShockPct', v)} />
          </div>
          <div className="control-foot"><button className="reset-button" onClick={reset}>Start state</button><span>Changes recalculate automatically</span></div>
          <div className="input-note"><strong>Illustrative inputs</strong><span>Oil range follows backend validation bounds.</span></div>
          {stateError && <div className="inline-error" role="status">{stateError}</div>}
        </aside>

        <section className="map-panel panel" aria-label="Risk and logistics map">
          <div className="map-header"><div><div className="eyebrow">East Africa · offline map</div><div className="map-caption">District risk and planned food movement</div></div><span className="schematic-label">Routes schematic</span></div>
          {!state ? <div className="map-state" role="status">Loading corridor data…</div> : districts.length === 0 ? <div className="map-state">No districts are available for this corridor.</div> : (
            <OfflineCorridorMap districts={districts} warehouses={state.warehouses} routes={visibleRoutes} decisions={activeDecisions} selectedDistrictId={selectedId} onSelectDistrict={setSelectedId} />
          )}
          {selected && <div className="district-detail"><div><span className="eyebrow">Selected district</span><strong>{selected.name}</strong></div><div className="district-action">{actionLabel(selectedDecision?.action)}</div><p>{selectedDecision ? `${Math.round(selectedDecision.hazardProb * 100)}% estimated risk against a ${Math.round(selectedDecision.pStar * 100)}% trigger.` : 'Decision is recalculating.'}</p></div>}
          <div className="map-source-note">District locations and risk inputs are illustrative. Natural Earth outlines bundled for offline use.</div>
        </section>

        <aside className="results-panel panel" aria-label="Plan results">
          <div className="results-heading"><div className="eyebrow">Recommended action</div><div className="action-sentence">{plan ? `Pre-position ${(totalKg / 1000).toFixed(0)} t to ${districtCount} districts` : 'Calculating plan'}</div></div>
          <button className="donor-letter-button" onClick={openDonorBrief} disabled={!activeMetrics} aria-haspopup="dialog">Donor letter</button>
          <section className="impact-number" aria-live="polite"><div className="eyebrow">Extra children reached · simulation</div><div key={activeMetrics?.extraChildrenFed ?? 'loading'} className="big-number">{activeMetrics ? number(activeMetrics.extraChildrenFed) : '—'}</div><div className="impact-caption">Estimated additional children fed</div></section>
          <section className="cost-section"><div className="section-title">Early vs. reactive cost</div><div className="chart-wrap">
            {plan ? <ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 8, bottom: 0, left: 0 }} barCategoryGap={12}>
              <CartesianGrid horizontal={false} stroke="var(--line)" /><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={105} tick={{ fill: 'var(--text-muted)', fontSize: 14 }} axisLine={false} tickLine={false} /><Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: 'var(--surface-raised)', border: '1px solid var(--line)', color: 'var(--text)' }} /><Bar dataKey="cost" fill="#55d6c2" radius={0} isAnimationActive={false} />
            </BarChart></ResponsiveContainer> : <div className="chart-empty">Waiting for plan…</div>}
          </div><div className="cost-values">{chartData.map((item) => <div key={item.name}><span>{item.name}</span><strong>{money(item.cost)}</strong></div>)}</div></section>
          <section className="earmark-section"><div className="section-title">Stock view</div><div className="segmented" role="group" aria-label="Warehouse funding view"><button className={routeView === 'flexible' ? 'active' : ''} onClick={() => setRouteView('flexible')}>Flexible</button><button className={routeView === 'earmarked' ? 'active' : ''} onClick={() => setRouteView('earmarked')}>Earmarked</button></div><div className="opportunity"><span>{routeView === 'earmarked' ? 'Cost of earmarking' : 'Value unlocked'}</span><strong>{activeMetrics ? `${number(activeMetrics.earmarkingOpportunityCostChildren)} children` : '—'}</strong><small>{activeMetrics ? `${money(activeMetrics.earmarkingOpportunityCostUsd)} opportunity cost` : 'Plan is loading'}</small></div></section>
          <details className="details-section"><summary>Details <span>Stage costs, risk, provenance</span></summary>{plan && activeMetrics && <div className="details-content"><dl><dt>Stage 1 spend</dt><dd>{money(activeMetrics.stage1SpendUsd)}</dd><dt>Expected Stage 2 cost</dt><dd>{money(activeMetrics.expectedStage2RecourseUsd)}</dd><dt>Reactive baseline</dt><dd>{money(activeMetrics.reactiveBaselineCostUsd)}</dd><dt>Gross value per $1 Stage 1 spend</dt><dd>${activeMetrics.savingsToInvestmentRatio.toFixed(2)} / $1</dd></dl><p className="formula">Backend ratio = 1 + (reactive baseline − stochastic cost) ÷ Stage 1 spend. The API returns this gross ratio.</p><div className="risk-list">{activeDecisions.map((decision) => <div key={decision.districtId}><span>{decision.districtName}</span><span>p {Math.round(decision.hazardProb * 100)}% · p* {Math.round(decision.pStar * 100)}% · {actionLabel(decision.action)}</span></div>)}</div><p className="provenance">Provenance fields: {plan.provenance.fredSeriesId}, date {plan.provenance.fredBrentDate}; HDX label “{plan.provenance.hdxDatasetLabel}”; weather update {plan.provenance.openMeteoUpdatedAt}.</p><p className="provenance"><strong>Hand-set in data/corridors.json (illustrative):</strong> corridor currency, FX, staple and child-conversion assumptions; district names, coordinates, child counts, demand, prices, shock multipliers, probabilities, costs and rainfall fallbacks; hub names, locations, funding, capacity, stock and unit costs; initial tickets; and cached signal/provenance snapshots. None is presented here as a verified WFP, FRED, HDX or Open-Meteo observation.</p></div>}</details>
          <div className="results-foot"><span className={calculating ? 'calc-indicator busy' : 'calc-indicator'} />{calculating ? 'Updating estimate…' : source === 'offline-fallback' ? 'Illustrative offline fallback' : 'Illustrative corridor assumptions'}<span className="unit-note">USD · kg · children</span></div>
        </aside>
      </div>
      {briefOpen && <DonorLetterModal brief={brief} loading={briefLoading} error={briefError} source={briefSource} onClose={() => setBriefOpen(false)} />}
    </main>
  );
}

function DonorLetterModal({ brief, loading, error, source, onClose }: { brief: WaiverBriefResponse | null; loading: boolean; error: string; source: ApiSource; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const [copyStatus, setCopyStatus] = useState('');
  useEffect(() => { closeButton.current?.focus(); }, []);
  const copy = async () => {
    if (!brief) return;
    try {
      await navigator.clipboard.writeText(`${brief.title}\n\n${brief.summary}\n\n${brief.bodyMarkdown}`);
      setCopyStatus('Copied');
    } catch {
      setCopyStatus('Clipboard access unavailable');
    }
  };
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="waiver-dialog" role="dialog" aria-modal="true" aria-labelledby="waiver-title" onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
        <header className="waiver-header"><div><div className="eyebrow">Generated from current plan</div><h2 id="waiver-title">Donor letter</h2></div><button ref={closeButton} className="modal-close" onClick={onClose} aria-label="Close donor letter">Close</button></header>
        {loading && <div className="modal-state" role="status">Generating letter…</div>}
        {!loading && error && !brief && <div className="modal-error" role="alert">{error}</div>}
        {!loading && brief && <>
          <div className="waiver-source">{source === 'live' ? 'LIVE' : source === 'backend-mock' ? 'BACKEND MOCK' : 'OFFLINE FALLBACK'}</div>
          <h3>{brief.title}</h3><p className="waiver-summary">{brief.summary}</p><pre className="waiver-body">{brief.bodyMarkdown}</pre>
          <footer className="waiver-footer"><span aria-live="polite">{copyStatus}</span><button className="copy-button" onClick={copy}>Copy letter</button></footer>
        </>}
      </section>
    </div>
  );
}

function Slider({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (value: number) => void }) {
  return <label className="slider-control"><span className="slider-label">{label}<output>{display}</output></span><input type="range" value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} /><span className="range-labels"><span>{min}</span><span>{max}</span></span></label>;
}

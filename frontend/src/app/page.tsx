'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CorridorStateResponse, OptimizeResponse } from '../../../API_CONTRACT';
import { getCorridorState, isRuntimeMock, optimize, type ApiSource } from '../lib/api';

const sourceLabels: Record<ApiSource, string> = {
  live: 'LIVE',
  'backend-mock': 'BACKEND MOCK',
  'offline-fallback': 'OFFLINE FALLBACK',
};

function formatUsd(value: number | undefined): string {
  if (value === undefined) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

function combinedSource(sources: ApiSource[]): ApiSource {
  if (sources.includes('offline-fallback')) return 'offline-fallback';
  if (sources.includes('backend-mock')) return 'backend-mock';
  return 'live';
}

export default function HomePage() {
  const [state, setState] = useState<CorridorStateResponse | null>(null);
  const [plan, setPlan] = useState<OptimizeResponse | null>(null);
  const [source, setSource] = useState<ApiSource | null>(null);
  const [fallbackReasons, setFallbackReasons] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const forceMock = isRuntimeMock(window.location.search);
    let active = true;
    const request = {
      corridor: 'east_africa_kenya' as const,
      cluster: 'food' as const,
      timeline: 'slow_drought_2_4m' as const,
      shockDeltaPct: 0,
      holdingCostMultiplier: 1,
      falseAlarmTolerance: 0.5,
      oilShockPct: 0,
    };
    Promise.all([
      getCorridorState(request, forceMock),
      optimize(request, forceMock),
    ]).then(([corridorResult, optimizeResult]) => {
      if (!active) return;
      setState(corridorResult.response.data ?? null);
      setPlan(optimizeResult.response.data ?? null);
      setSource(combinedSource([corridorResult.source, optimizeResult.source]));
      setFallbackReasons(
        [corridorResult, optimizeResult]
          .filter((result) => result.source === 'offline-fallback')
          .map((result) => result.fallbackReason ?? 'Backend unavailable'),
      );
    }).catch((error: unknown) => {
      if (active) setFallbackReasons([error instanceof Error ? error.message : 'Unexpected API error']);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const metrics = plan?.metrics;
  const illustrativeInputs = 'Illustrative inputs from data/corridors.json: corridor currency, FX depreciation, staple and child-conversion assumptions; all district names/coordinates, at-risk child counts, demand and price baselines, shock multipliers/probabilities, holding/deprivation costs and rainfall fallback; warehouse names/locations/funding/capacity/stock/costs; seeded tickets; and cached signal/provenance snapshots.';
  const dataNote = source === 'offline-fallback'
    ? `OFFLINE FALLBACK: ${fallbackReasons.join('; ')}. Showing local fixtures. ${illustrativeInputs}`
    : source === 'backend-mock'
      ? `BACKEND MOCK: server returned a mocked response. ${illustrativeInputs}`
      : source === 'live'
        ? `Backend reports LIVE (mocked=false); it does not identify partial per-signal fallbacks. ${illustrativeInputs} The HDX dataset label is not per-value source proof.`
        : 'Connecting to the backend…';

  return (
    <main className="command-center">
      <header className="topbar">
        <Link className="brand" href="/" aria-label="AegisAid home">
          <span className="brand-mark" aria-hidden="true">A</span>
          <span><strong>AegisAid</strong><small>ANTICIPATORY LOGISTICS</small></span>
        </Link>
        <div className="topbar-meta">
          <span className="status-dot" />
          <span>KENYA CORRIDOR</span>
          <span className={`source-badge ${source ?? 'connecting'}`} role="status" aria-live="polite">
            {loading ? 'CONNECTING' : sourceLabels[source ?? 'offline-fallback']}
          </span>
        </div>
      </header>

      <section className="welcome" aria-labelledby="page-title">
        <div>
          <p className="eyebrow">FIELD OPERATIONS / FOOD & NUTRITION</p>
          <h1 id="page-title">Anticipate the shock.<br /><span>Protect the next meal.</span></h1>
          <p className="intro">A decision workspace for pre-positioning child nutrition aid across Kenya.</p>
        </div>
        <div className="readiness-card">
          <span className="card-label">CORRIDOR SNAPSHOT</span>
          <strong>{loading ? 'Loading…' : `${state?.districts.length ?? 0} districts`}</strong>
          <span>{state?.warehouses.length ?? 0} illustrative hubs · slow drought outlook</span>
        </div>
      </section>

      <section className="workspace" aria-label="Command center preview">
        <aside className="panel controls-panel">
          <div className="section-heading"><span className="step-number">01</span><h2>Decision inputs</h2></div>
          <p className="panel-copy">Tune the scenario to compare early action with holding cash for later response.</p>
          <div className="disabled-control"><span>PRICE SHOCK</span><strong>Configure in next step</strong></div>
          <div className="disabled-control"><span>HOLDING COST</span><strong>Configure in next step</strong></div>
          <div className="disabled-control"><span>FALSE-ALARM TOLERANCE</span><strong>Configure in next step</strong></div>
          <button className="reset-button" type="button" disabled>Reset scenario</button>
        </aside>

        <section className="panel map-placeholder" aria-label="Kenya corridor map preview">
          <div className="map-header">
            <div><span className="card-label">KENYA / FOOD</span><h2>Risk &amp; logistics map</h2></div>
            <span className="offline-pill"><span /> OFFLINE READY</span>
          </div>
          <div className="map-grid">
            <p className="sr-only">Schematic Kenya corridor preview with illustrative district risk areas, warehouse hubs, and dispatch routes.</p>
            <div className="map-graphic" aria-hidden="true">
              <div className="kenya-shape"><span className="map-district district-one"/><span className="map-district district-two"/><span className="map-district district-three"/></div>
              <span className="map-marker marker-lodwar">Lodwar hub</span>
              <span className="map-marker marker-isiolo">Isiolo hub</span>
              <span className="route-line route-a"/><span className="route-line route-b"/>
              <span className="map-label label-turkana">TURKANA</span>
              <span className="map-label label-marsabit">MARSABIT</span>
              <span className="map-label label-mandera">MANDERA</span>
            </div>
            <div className="map-caption"><span className="caption-pin"/> Offline map layer and district selection arrive in the next step.</div>
          </div>
          <div className="map-legend"><span><i className="legend-low"/> Lower risk</span><span><i className="legend-elevated"/> Elevated</span><span><i className="legend-high"/> High</span><small>Illustrative · schematic</small></div>
        </section>

        <aside className="panel results-panel">
          <div className="section-heading"><span className="step-number">02</span><h2>Plan impact</h2></div>
          <p className="panel-copy">Indicative scenario outcomes, calculated with a deterministic mock placeholder.</p>
          <div className="impact-number"><strong>{metrics?.extraChildrenFed.toLocaleString('en-US') ?? (loading ? 'Loading…' : '—')}</strong><span>extra children fed <b>SIMULATION</b></span></div>
          <div className="metric-list">
            <div><span>Stage 1 spend</span><strong>{formatUsd(metrics?.stage1SpendUsd)}</strong></div>
            <div><span>Expected Stage 2 cost</span><strong>{formatUsd(metrics?.expectedStage2RecourseUsd)}</strong></div>
            <div><span>Reactive baseline</span><strong>{formatUsd(metrics?.reactiveBaselineCostUsd)}</strong></div>
            <div><span>Savings / investment</span><strong>{metrics ? `${metrics.savingsToInvestmentRatio.toFixed(2)}×` : '—'}</strong></div>
          </div>
          <p className="provenance"><span>DATA &amp; SOURCE STATUS</span>{dataNote}</p>
        </aside>
      </section>

      <footer className="footer-line">
        <span>AEGIS AID <i/> DECISION SUPPORT FOR CHILD NUTRITION</span>
        <span>{loading ? 'Loading demo fixture…' : `Fixture ready · ${state?.districts.length ?? 0} districts · ${state?.warehouses.length ?? 0} hubs`}</span>
      </footer>
    </main>
  );
}

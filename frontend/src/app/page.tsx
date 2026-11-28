'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CorridorStateResponse } from '../../../API_CONTRACT';
import { getCorridorState, isRuntimeMock } from '../lib/api';

export default function HomePage() {
  const [state, setState] = useState<CorridorStateResponse | null>(null);
  const [mocked, setMocked] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const forceMock = isRuntimeMock(window.location.search);
    getCorridorState(forceMock)
      .then(({ response, mocked: isMocked }) => {
        setState(response.data ?? null);
        setMocked(isMocked || response.mocked === true);
      })
      .finally(() => setLoading(false));
  }, []);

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
          {mocked && <span className="mock-badge" title="Illustrative offline demo data">MOCK</span>}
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
          <div className="impact-number"><strong>18,000</strong><span>extra children fed <b>SIMULATION</b></span></div>
          <div className="metric-list">
            <div><span>Stage 1 spend</span><strong>$114k</strong></div>
            <div><span>Expected Stage 2 cost</span><strong>$82k</strong></div>
            <div><span>Reactive baseline</span><strong>$310k</strong></div>
            <div><span>Savings / investment</span><strong>0.99×</strong></div>
          </div>
          <p className="provenance"><span>DATA NOTE</span> All figures are illustrative fixtures, not WFP, FRED, or Open-Meteo observations.</p>
        </aside>
      </section>

      <footer className="footer-line">
        <span>AEGIS AID <i/> DECISION SUPPORT FOR CHILD NUTRITION</span>
        <span>{loading ? 'Loading demo fixture…' : `Fixture ready · ${state?.districts.length ?? 0} districts · ${state?.warehouses.length ?? 0} hubs`}</span>
      </footer>
    </main>
  );
}

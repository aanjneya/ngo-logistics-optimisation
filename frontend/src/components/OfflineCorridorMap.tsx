'use client';

import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import type { Topology } from 'topojson-specification';
import worldTopology from 'world-atlas/countries-110m.json';
import type {
  District,
  DistrictDecision,
  DispatchRoute,
  Warehouse,
} from '../../../API_CONTRACT';

const VIEW = { width: 1000, height: 660, minLon: 22, maxLon: 50, minLat: -8, maxLat: 13 };
const COUNTRY_IDS = new Set(['180', '231', '404', '454', '508', '646', '706', '728', '800', '834']);
const COUNTRY_LABELS = [
  { name: 'SOUTH SUDAN', lon: 30.8, lat: 7.5 },
  { name: 'ETHIOPIA', lon: 39.6, lat: 9.1 },
  { name: 'SOMALIA', lon: 44.0, lat: 5.0 },
  { name: 'UGANDA', lon: 32.4, lat: 1.3 },
  { name: 'KENYA', lon: 37.8, lat: 0.6 },
  { name: 'TANZANIA', lon: 35.3, lat: -5.0 },
  { name: 'DR CONGO', lon: 27.0, lat: -3.0 },
];

const countries = feature(
  worldTopology as unknown as Topology,
  (worldTopology as unknown as Topology).objects.countries,
) as FeatureCollection;
const corridorCountries = countries.features.filter((country) => COUNTRY_IDS.has(String(country.id)));

function project(lon: number, lat: number): [number, number] {
  const margin = 22;
  return [
    margin + ((lon - VIEW.minLon) / (VIEW.maxLon - VIEW.minLon)) * (VIEW.width - margin * 2),
    margin + ((VIEW.maxLat - lat) / (VIEW.maxLat - VIEW.minLat)) * (VIEW.height - margin * 2),
  ];
}

function countryRings(geometry: Geometry | null): Position[][] {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return geometry.coordinates.slice(0, 1);
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.map((polygon) => polygon[0]).filter(Boolean);
  return [];
}

function makePath(ring: Position[]): string {
  return ring.map(([lon, lat], index) => {
    const [x, y] = project(lon, lat);
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ') + ' Z';
}

function riskColor(probability: number): string {
  if (probability < 0.4) return '#37c7b1';
  if (probability < 0.65) return '#e3ad55';
  return '#e7766e';
}

function actionLabel(action?: DistrictDecision['action']): string {
  if (action === 'pre_position_grain') return 'Buy now';
  if (action === 'blocked_no_usable_stock') return 'Blocked: no usable stock';
  return 'Hold cash';
}

function childRadius(count: number, maximum: number): number {
  return 8 + Math.sqrt(Math.max(0, count) / Math.max(1, maximum)) * 12;
}

type Props = {
  districts: District[];
  warehouses: Warehouse[];
  routes: DispatchRoute[];
  decisions: DistrictDecision[];
  selectedDistrictId: string | null;
  focusedDistrictId: string | null;
  onSelectDistrict: (districtId: string) => void;
  onFocusRoutes: (districtId: string | null) => void;
};

export default function OfflineCorridorMap({
  districts,
  warehouses,
  routes,
  decisions,
  selectedDistrictId,
  focusedDistrictId,
  onSelectDistrict,
  onFocusRoutes,
}: Props) {
  const maxChildren = Math.max(...districts.map((district) => district.childrenUnder5AtRisk), 1);
  const selectedDistrict = districts.find((district) => district.id === selectedDistrictId);
  const selectedDecision = decisions.find((decision) => decision.districtId === selectedDistrictId);
  const decisionById = new Map(decisions.map((decision) => [decision.districtId, decision]));

  return (
    <div className="map-stage">
      <svg
        className="corridor-map"
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        role="img"
        aria-label="Offline map of Kenya and neighbouring countries with district risk, warehouses, and planned routes"
      >
        <rect width={VIEW.width} height={VIEW.height} className="map-water" />
        {corridorCountries.map((country: Feature<Geometry | null>) => {
          const isKenya = String(country.id) === '404';
          return countryRings(country.geometry).map((ring, index) => (
            <path
              key={`${country.id}-${index}`}
              d={makePath(ring)}
              className={isKenya ? 'country-shape country-focus' : 'country-shape'}
            />
          ));
        })}

        {COUNTRY_LABELS.map((label) => {
          const [x, y] = project(label.lon, label.lat);
          return <text key={label.name} x={x} y={y} className={label.name === 'KENYA' ? 'country-label kenya-label' : 'country-label'}>{label.name}</text>;
        })}

        {routes.map((route, index) => {
          const [x1, y1] = project(route.fromLon, route.fromLat);
          const [x2, y2] = project(route.toLon, route.toLat);
          const maxQuantity = Math.max(...routes.map((item) => item.quantityKg), 1);
          return (
            <line
              key={`${route.fromWarehouseId}-${route.toDistrictId}-${index}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={1.5 + Math.sqrt(route.quantityKg / maxQuantity) * 4}
              className={route.fundingType === 'earmarked' ? 'route-line route-earmarked' : 'route-line'}
              aria-label={`${route.fromHubName} to ${route.toDistrictName}: ${Math.round(route.quantityKg).toLocaleString('en-US')} kilograms`}
            />
          );
        })}

        {districts.map((district) => {
          const decision = decisionById.get(district.id);
          const probability = decision?.hazardProb ?? district.droughtProb;
          const [cx, cy] = project(district.lon, district.lat);
          const selected = district.id === selectedDistrictId;
          return (
            <g
              key={district.id}
              className="district-marker"
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={`${district.name}, ${Math.round(probability * 100)} percent hazard probability, ${district.childrenUnder5AtRisk.toLocaleString('en-US')} children at risk. ${actionLabel(decision?.action)}.`}
              onClick={() => onSelectDistrict(district.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelectDistrict(district.id);
                }
              }}
            >
              <circle
                cx={cx}
                cy={cy}
                r={childRadius(district.childrenUnder5AtRisk, maxChildren)}
                fill={riskColor(probability)}
                fillOpacity={selected ? 0.9 : 0.68}
                className={selected ? 'district-circle selected' : 'district-circle'}
              />
              <text x={cx} y={cy + 31} textAnchor="middle" className="district-label">{district.name.split(' (')[0].toUpperCase()}</text>
            </g>
          );
        })}

        {warehouses.map((warehouse) => {
          const [x, y] = project(warehouse.lon, warehouse.lat);
          return (
            <g key={warehouse.id} className={`warehouse-marker ${warehouse.fundingType}`} aria-label={`${warehouse.hubName}, ${warehouse.fundingType} stock`}>
              <rect x={x - 7} y={y - 7} width="14" height="14" rx="1" />
              <text x={x + 14} y={y + (warehouse.fundingType === 'earmarked' ? 26 : -16)} className="warehouse-label">{warehouse.hubName}</text>
            </g>
          );
        })}
      </svg>

      <div className="map-selection" aria-live="polite">
        {selectedDistrict && (
          <>
            <div className="eyebrow">Selected district</div>
            <div className="selection-title">{selectedDistrict.name}</div>
            <div className="selection-action">{actionLabel(selectedDecision?.action)}</div>
            <div className="selection-meta">
              {selectedDecision
                ? `${Math.round(selectedDecision.hazardProb * 100)}% risk · ${Math.round(selectedDecision.pStar * 100)}% trigger`
                : 'Plan is loading'}
            </div>
            {selectedDecision && <button className="focus-route-button" onClick={() => onFocusRoutes(focusedDistrictId === selectedDistrict.id ? null : selectedDistrict.id)}>{focusedDistrictId === selectedDistrict.id ? 'Show all routes' : 'Focus routes'}</button>}
          </>
        )}
      </div>

      <div className="map-legend" aria-label="Map legend">
        <span><i className="risk-low" /> Lower &lt;40%</span>
        <span><i className="risk-medium" /> Elevated 40–65%</span>
        <span><i className="risk-high" /> High &gt;65%</span>
        <span><i className="warehouse-key flexible-key" /> Flexible hub</span>
        <span><i className="warehouse-key earmarked-key" /> Earmarked hub</span>
        <span><i className="route-key" /> Route · width = kg</span>
        <span className="size-key">Circle size = children at risk</span>
      </div>
    </div>
  );
}

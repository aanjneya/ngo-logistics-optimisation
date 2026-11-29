'use client';

import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import type { Topology } from 'topojson-specification';
import worldTopology from 'world-atlas/countries-50m.json';
import type { District, DistrictDecision, DispatchRoute, Warehouse } from '../../../API_CONTRACT';

const VIEW = { width: 700, height: 660, minLon: 33.5, maxLon: 42, minLat: -4.8, maxLat: 5.2 };
const NEIGHBOURS = new Set(['231', '706', '728', '800', '834']);
const countries = feature(
  worldTopology as unknown as Topology,
  (worldTopology as unknown as Topology).objects.countries,
) as FeatureCollection;
const kenya = countries.features.find((country) => String(country.id) === '404');
const neighbours = countries.features.filter((country) => NEIGHBOURS.has(String(country.id)));

function project(lon: number, lat: number): [number, number] {
  return [
    70 + ((lon - VIEW.minLon) / (VIEW.maxLon - VIEW.minLon)) * 560,
    92 + ((VIEW.maxLat - lat) / (VIEW.maxLat - VIEW.minLat)) * 450,
  ];
}

function rings(geometry: Geometry | null): Position[][] {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return geometry.coordinates.slice(0, 1);
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.map((polygon) => polygon[0]).filter(Boolean);
  return [];
}

function pathFor(ring: Position[], offsetY = 0): string {
  return ring.map(([lon, lat], index) => {
    const [x, y] = project(lon, lat);
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${(y + offsetY).toFixed(1)}`;
  }).join(' ') + ' Z';
}

function actionLabel(action?: DistrictDecision['action']): string {
  if (action === 'pre_position_grain') return 'Buy now';
  if (action === 'blocked_no_usable_stock') return 'Blocked: no usable stock';
  return 'Hold cash';
}

function stateColor(action?: DistrictDecision['action']): string {
  if (action === 'blocked_no_usable_stock') return '#ce5548';
  if (action === 'pre_position_grain') return '#f2a93b';
  return '#dedbd6';
}

type Props = {
  activeNgoName: string;
  districts: District[];
  warehouses: Warehouse[];
  routes: DispatchRoute[];
  decisions: DistrictDecision[];
  selectedDistrictId: string | null;
  focusedDistrictId: string | null;
  onSelectDistrict: (districtId: string) => void;
  onFocusRoutes: (districtId: string | null) => void;
};

type ObjectItem =
  | { kind: 'district'; id: string; x: number; y: number; label: string; district: District; decision?: DistrictDecision }
  | { kind: 'warehouse'; id: string; x: number; y: number; label: string; warehouse: Warehouse };

function IsoTile({ color, selected }: { color: string; selected: boolean }) {
  return (
    <g className={selected ? 'iso-tile iso-tile-selected' : 'iso-tile'}>
      {selected && <ellipse className="tile-glow" cx="0" cy="12" rx="25" ry="9" />}
      <polygon className="tile-left" points="-17,0 0,10 0,18 -17,8" />
      <polygon className="tile-right" points="0,10 17,0 17,8 0,18" />
      <polygon className="tile-top" points="0,-10 17,0 0,10 -17,0" fill={color} />
      <path className="tile-top-line" d="M-12 0 L0 7 L12 0" />
    </g>
  );
}

function IsoBuilding({ warehouse }: { warehouse: Warehouse }) {
  const earmarked = warehouse.fundingType === 'earmarked';
  return (
    <g className={`iso-building ${earmarked ? 'building-earmarked' : 'building-flexible'}`}>
      <polygon className="building-left" points="-14,-5 0,3 0,17 -14,9" />
      <polygon className="building-right" points="0,3 14,-5 14,9 0,17" />
      <polygon className="building-roof" points="-14,-5 0,-13 14,-5 0,3" />
      <path className="building-roof-detail" d="M-8 -5 L0 -9 L8 -5 M0 -9 L0 0" />
      {earmarked && <g className="building-lock"><rect x="9" y="-20" width="8" height="7" rx="1" /><path d="M11 -20v-2a2 2 0 0 1 4 0v2" /></g>}
    </g>
  );
}

function routePath(route: DispatchRoute, district: District, warehouse: Warehouse) {
  const [x1, y1] = project(warehouse.lon, warehouse.lat);
  const [x2, y2] = project(district.lon, district.lat);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.max(1, Math.hypot(dx, dy));
  const startPad = 20;
  const endPad = 21;
  const sx = x1 + (dx / length) * startPad;
  const sy = y1 + (dy / length) * startPad;
  const ex = x2 - (dx / length) * endPad;
  const ey = y2 - (dy / length) * endPad;
  const bend = Math.max(-32, Math.min(32, dx * 0.16));
  const maxKg = Math.max(route.quantityKg, 1);
  return { d: `M${sx},${sy} C${sx + bend},${sy + dy * 0.34} ${ex - bend},${ey - dy * 0.34} ${ex},${ey}`, width: 1.5 + Math.sqrt(maxKg / 100000) * 2.2 };
}

export default function OfflineCorridorMap({ activeNgoName, districts, warehouses, routes, decisions, selectedDistrictId, focusedDistrictId, onSelectDistrict, onFocusRoutes }: Props) {
  const selectedId = selectedDistrictId ?? districts.find((district) => district.id === 'ke_garissa')?.id ?? null;
  const selectedDistrict = districts.find((district) => district.id === selectedId);
  const selectedDecision = decisions.find((decision) => decision.districtId === selectedId);
  const decisionById = new Map(decisions.map((decision) => [decision.districtId, decision]));
  const districtById = new Map(districts.map((district) => [district.id, district]));
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  const objects: ObjectItem[] = [
    ...districts.map((district): ObjectItem => {
      const [x, y] = project(district.lon, district.lat);
      return { kind: 'district', id: district.id, x, y, label: district.name.split(' (')[0], district, decision: decisionById.get(district.id) };
    }),
    ...warehouses.map((warehouse): ObjectItem => {
      const [x, y] = project(warehouse.lon, warehouse.lat);
      return { kind: 'warehouse', id: warehouse.id, x, y, label: warehouse.hubName, warehouse };
    }),
  ].sort((a, b) => a.y - b.y);
  const labelOffset = (item: ObjectItem) => objects.some((other) => other.id !== item.id && Math.hypot(other.x - item.x, other.y - item.y) < 31)
    ? (item.kind === 'warehouse' ? 52 : 30)
    : 30;
  const maxQuantity = Math.max(...routes.map((route) => route.quantityKg), 1);
  const [selectedX, selectedY] = selectedDistrict ? project(selectedDistrict.lon, selectedDistrict.lat) : [0, 0];
  const popupX = selectedX > 575 ? selectedX - 230 : selectedX + 52;
  const popupY = Math.max(102, Math.min(440, selectedY - 56));
  const risk = selectedDecision?.hazardProb ?? selectedDistrict?.droughtProb ?? 0;
  const trigger = selectedDecision?.pStar ?? selectedDistrict?.costLossThresholdPStar ?? 0;

  return (
    <div className="map-stage">
      <svg className="corridor-map" viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} role="img" aria-label="Offline Kenya map with illustrative district risk, warehouses, and routes">
        <defs>
          <filter id="kenya-shadow" x="-20%" y="-20%" width="150%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="5" /><feOffset dy="5" /><feComponentTransfer><feFuncA type="linear" slope=".3" /></feComponentTransfer><feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <filter id="route-glow"><feGaussianBlur stdDeviation="2.2" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        <rect width={VIEW.width} height={VIEW.height} className="map-water" />
        {neighbours.map((country: Feature<Geometry | null>) => rings(country.geometry).map((ring, index) => <path key={`n-${country.id}-${index}`} d={pathFor(ring)} className="neighbour-outline" />))}
        {kenya && rings(kenya.geometry).map((ring, index) => <g key={`ke-${index}`} filter="url(#kenya-shadow)"><path d={pathFor(ring, 7)} className="kenya-side" /><path d={pathFor(ring)} className="kenya-top" /></g>)}

        {routes.map((route, index) => {
          const district = districtById.get(route.toDistrictId);
          const warehouse = warehouseById.get(route.fromWarehouseId);
          if (!district || !warehouse) return null;
          const curve = routePath(route, district, warehouse);
          const hiddenByFocus = focusedDistrictId && route.toDistrictId !== focusedDistrictId;
          const isOwnRoute = warehouse.ngoName === activeNgoName;
          return <path key={`${route.fromWarehouseId}-${route.toDistrictId}-${index}`} d={curve.d} className={`route-line ${isOwnRoute ? 'route-own' : 'route-partner'} ${route.fundingType === 'earmarked' ? 'route-earmarked' : ''}`} strokeWidth={curve.width * (route.quantityKg / maxQuantity) ** 0.18} opacity={hiddenByFocus ? 0.12 : isOwnRoute ? 0.92 : 0.48} filter="url(#route-glow)" aria-label={`${isOwnRoute ? 'Your' : 'Partner'} NGO route from ${route.fromHubName} to ${route.toDistrictName}, ${Math.round(route.quantityKg).toLocaleString('en-US')} kilograms`} />;
        })}

        {selectedDistrict && <g className="popup-leader"><path d={`M${selectedX + (selectedX > 575 ? 16 : -16)},${selectedY - 3} L${selectedX + (selectedX > 575 ? -10 : 10)},${selectedY - 23} L${selectedX > 575 ? popupX + 204 : popupX},${popupY + 46}`} /></g>}

        {objects.map((item) => item.kind === 'district' ? (
          <g key={item.id} transform={`translate(${item.x} ${item.y - (item.id === selectedId ? 4 : 0)})`} className="district-marker" role="button" tabIndex={0} aria-pressed={item.id === selectedId} aria-label={`${item.district.name}, ${Math.round((item.decision?.hazardProb ?? item.district.droughtProb) * 100)} percent risk, ${actionLabel(item.decision?.action)}`} onClick={() => onSelectDistrict(item.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectDistrict(item.id); } }}>
            <IsoTile color={stateColor(item.decision?.action)} selected={item.id === selectedId} />
          </g>
        ) : (
          <g key={item.id} transform={`translate(${item.x} ${item.y})`} className={`warehouse-marker ${item.warehouse.fundingType} ${item.warehouse.ngoName === activeNgoName ? 'own-hub' : 'partner-hub'}`} aria-label={`${item.warehouse.hubName}, ${item.warehouse.fundingType} warehouse, ${item.warehouse.ngoName === activeNgoName ? 'your NGO' : 'partner NGO'}`}><IsoBuilding warehouse={item.warehouse} /></g>
        ))}

        {objects.map((item) => <g key={`label-${item.id}`} className="object-label" transform={`translate(${item.x} ${item.y + labelOffset(item)})`}><rect x={-Math.max(23, item.label.length * 3.1)} y="-2" width={Math.max(46, item.label.length * 6.2)} height="17" rx="5" /><text textAnchor="middle" y="10">{item.label}</text></g>)}

        {selectedDistrict && selectedDecision && <foreignObject x={popupX} y={popupY} width="208" height="132" className="district-popup-fo"><div className="district-popup"><div className="popup-heading"><strong>{selectedDistrict.name}</strong><span className={`popup-state ${selectedDecision.action === 'blocked_no_usable_stock' ? 'blocked' : ''}`}>{actionLabel(selectedDecision.action)}</span></div><div className="popup-risk-label">Risk {Math.round(risk * 100)}% <span>Trigger {Math.round(trigger * 100)}%</span></div><div className="risk-track"><i style={{ width: `${Math.max(0, Math.min(100, risk * 100))}%` }} /><b style={{ left: `${Math.max(0, Math.min(100, trigger * 100))}%` }} /></div><button type="button" className="popup-action" onClick={() => onFocusRoutes(focusedDistrictId === selectedDistrict.id ? null : selectedDistrict.id)}>{focusedDistrictId === selectedDistrict.id ? 'Show all routes' : 'Focus routes'}</button></div></foreignObject>}
      </svg>
      <div className="map-legend" aria-label="Map legend"><span><i className="risk-medium" /> Buy now</span><span><i className="risk-high" /> Blocked</span><span><i className="risk-hold" /> Hold cash</span><span><i className="warehouse-key flexible-key" /> Flexible hub</span><span><i className="warehouse-key earmarked-key" /> Earmarked hub</span><span><i className="route-own-key" /> Your route</span><span><i className="route-partner-key" /> Partner route</span><span className="size-key">Illustrative data · routes schematic · width = kg</span></div>
    </div>
  );
}

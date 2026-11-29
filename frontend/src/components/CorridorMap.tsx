'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {
  DispatchRoute,
  District,
  DistrictDecision,
  RegionCorridorId,
  Warehouse,
} from '../../../API_CONTRACT';

export type MapCameraMode = 'world' | RegionCorridorId;

interface CorridorMapProps {
  cameraMode: MapCameraMode;
  corridor: RegionCorridorId;
  districts: District[];
  warehouses: Warehouse[];
  routes: DispatchRoute[];
  relaxedRoutes: DispatchRoute[];
  decisions: DistrictDecision[];
  weekIndex: number; // 0 (Today) -> 4 (+4 Weeks)
  showWaiverRoutes: boolean;
  selectedDistrictId: string | null;
  onSelectDistrict: (id: string) => void;
  onSelectCorridor: (corridor: RegionCorridorId) => void;
}

const CAMERA_VIEWS: Record<MapCameraMode, { center: [number, number]; zoom: number }> = {
  world: { center: [15.5, 58.0], zoom: 3 },
  south_asia_up_bihar: { center: [26.25, 83.5], zoom: 7 },
  east_africa_kenya: { center: [0.6, 38.2], zoom: 6 },
};

function buildArcPoints(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
  segments = 24,
): [number, number][] {
  const midLat = (fromLat + toLat) / 2;
  const midLon = (fromLon + toLon) / 2;
  const dLat = toLat - fromLat;
  const dLon = toLon - fromLon;
  const ctrlLat = midLat - dLon * 0.16;
  const ctrlLon = midLon + dLat * 0.16;

  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const lat = inv * inv * fromLat + 2 * inv * t * ctrlLat + t * t * toLat;
    const lon = inv * inv * fromLon + 2 * inv * t * ctrlLon + t * t * toLon;
    pts.push([lat, lon]);
  }
  return pts;
}

function getRiskVisual(prob: number, pStar: number, weekIndex: number) {
  const timeFactor = 0.42 + (weekIndex / 4) * 0.58;
  const visualRisk = prob * timeFactor;

  if (weekIndex >= 2 && prob >= pStar && visualRisk >= 0.46) {
    return {
      color: '#dc2626',
      fill: '#ef4444',
      label: 'DISPATCH NEEDED',
      critical: true,
    };
  }
  if (visualRisk >= 0.30 || (weekIndex >= 1 && prob >= pStar)) {
    return {
      color: '#d97706',
      fill: '#f59e0b',
      label: 'WATCHLIST',
      critical: false,
    };
  }
  return {
    color: '#059669',
    fill: '#10b981',
    label: 'MONITOR',
    critical: false,
  };
}

export default function CorridorMap({
  cameraMode,
  corridor,
  districts,
  warehouses,
  routes,
  relaxedRoutes,
  decisions,
  weekIndex,
  showWaiverRoutes,
  selectedDistrictId,
  onSelectDistrict,
  onSelectCorridor,
}: CorridorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initial = CAMERA_VIEWS[cameraMode];
    const map = L.map(containerRef.current, {
      center: initial.center,
      zoom: initial.zoom,
      zoomControl: false,
      attributionControl: false,
      minZoom: 2,
      maxZoom: 11,
    });

    // Standard clean OpenStreetMap street/political map (no terrain, no API key, no watermark)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const target = CAMERA_VIEWS[cameraMode];
    map.flyTo(target.center, target.zoom, { duration: 1.1, easeLinearity: 0.25 });
  }, [cameraMode]);

  useEffect(() => {
    const layer = layerGroupRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (cameraMode === 'world') {
      const hubs: { id: RegionCorridorId; name: string; sub: string; coords: [number, number] }[] = [
        {
          id: 'south_asia_up_bihar',
          name: 'North India (UP & Bihar)',
          sub: 'Primary Corridor · Wheat & Monsoon Risk',
          coords: [26.3, 83.4],
        },
        {
          id: 'east_africa_kenya',
          name: 'East Africa (Kenya)',
          sub: 'Active Corridor · Maize & Freight Risk',
          coords: [1.2, 38.0],
        },
      ];

      hubs.forEach((h) => {
        const marker = L.circleMarker(h.coords, {
          radius: h.id === corridor ? 14 : 11,
          color: '#1d4ed8',
          weight: 2.5,
          fillColor: '#ef4444',
          fillOpacity: 0.5,
          className: 'aegis-district-critical',
        });
        marker.bindTooltip(`<strong>${h.name}</strong><br/>${h.sub}<br/><em>Click to zoom in</em>`, {
          direction: 'top',
          offset: [0, -10],
        });
        marker.on('click', () => onSelectCorridor(h.id));
        marker.addTo(layer);
      });
      return;
    }

    const decisionMap = new Map(decisions.map((d) => [d.districtId, d]));

    // 1. Optional Waiver Routes (Violet)
    if (showWaiverRoutes) {
      const activeKeys = new Set(routes.map((r) => `${r.fromWarehouseId}->${r.toDistrictId}`));
      relaxedRoutes.forEach((r) => {
        if (activeKeys.has(`${r.fromWarehouseId}->${r.toDistrictId}`)) return;
        const pts = buildArcPoints(r.fromLat, r.fromLon, r.toLat, r.toLon);
        const arc = L.polyline(pts, {
          color: '#7c3aed',
          weight: 3,
          opacity: 0.8,
          dashArray: '6 10',
          className: 'aegis-shipping-arc-relaxed',
        });
        arc.bindTooltip(
          `<strong>REALLOCATION OPTION</strong><br/>${r.fromHubName} → ${r.toDistrictName}<br/>${Math.round(r.quantityKg / 1000)} t · ${Math.round(r.distanceKm)} km`,
          { sticky: true },
        );
        arc.addTo(layer);
      });
    }

    // 2. Active NGO Shipping Arcs (Deep Blue on light map)
    if (weekIndex >= 1) {
      routes.forEach((r) => {
        const pts = buildArcPoints(r.fromLat, r.fromLon, r.toLat, r.toLon);
        L.polyline(pts, {
          color: '#1d4ed8',
          weight: 6,
          opacity: 0.14,
        }).addTo(layer);

        const arc = L.polyline(pts, {
          color: '#1d4ed8',
          weight: Math.min(4.5, Math.max(2.4, r.quantityKg / 26000)),
          opacity: 0.92,
          dashArray: '8 10',
          className: 'aegis-shipping-arc',
        });
        arc.bindTooltip(
          `<strong>PLANNED DELIVERY</strong><br/>${r.fromHubName} → ${r.toDistrictName}<br/><strong>${Math.round(r.quantityKg / 1000)} t</strong> · ${Math.round(r.distanceKm)} km`,
          { sticky: true },
        );
        arc.addTo(layer);
      });
    }

    // 3. District Risk Circles
    districts.forEach((d) => {
      const dec = decisionMap.get(d.id);
      const prob = dec ? dec.hazardProb : d.droughtProb;
      const pStar = dec ? dec.pStar : d.costLossThresholdPStar;
      const visual = getRiskVisual(prob, pStar, weekIndex);
      const isSelected = selectedDistrictId === d.id;

      if (visual.critical) {
        L.circleMarker([d.lat, d.lon], {
          radius: 26,
          color: visual.color,
          weight: 1.8,
          fillColor: visual.fill,
          fillOpacity: 0.24,
          className: 'aegis-district-critical',
          interactive: false,
        }).addTo(layer);
      }

      const circle = L.circleMarker([d.lat, d.lon], {
        radius: isSelected ? 14 : 11,
        color: isSelected ? '#0f172a' : visual.color,
        weight: isSelected ? 3 : 2,
        fillColor: visual.fill,
        fillOpacity: 0.72,
      });

      const actionText =
        dec?.action === 'pre_position_grain' && weekIndex >= 1
          ? `Planned delivery: ${Math.round(dec.prePositionedKg / 1000)} t`
          : dec?.action === 'blocked_no_usable_stock' && weekIndex >= 1
            ? 'Nearby stock donor-restricted'
            : 'Monitor locally — no shipment needed yet';

      circle.bindTooltip(
        `<div style="min-width:165px">
          <div style="font-weight:700;font-size:12px;color:#0f172a">${d.name}</div>
          <div style="color:${visual.color};font-weight:700;font-size:10px;margin-top:1px">${visual.label}</div>
          <div style="margin-top:3px;color:#334155">Children under 5 at risk: <b>${d.childrenUnder5AtRisk.toLocaleString()}</b></div>
          <div style="color:#64748b">${actionText}</div>
        </div>`,
        { direction: 'top', offset: [0, -10] },
      );

      circle.on('click', () => onSelectDistrict(d.id));
      circle.addTo(layer);
    });

    // 4. NGO Warehouse / Surplus Hub Diamonds
    warehouses.forEach((w) => {
      const isEarmarked = w.fundingType === 'earmarked';
      const iconHtml = `
        <div style="
          width:15px;height:15px;transform:rotate(45deg);
          background:${isEarmarked ? '#7c3aed' : '#1d4ed8'};
          border:2.5px solid #ffffff;
          box-shadow:0 2px 8px rgba(15,23,42,0.35);
          border-radius:3px;
        "></div>
      `;
      const icon = L.divIcon({
        html: iconHtml,
        className: '',
        iconSize: [15, 15],
        iconAnchor: [7, 7],
      });

      const marker = L.marker([w.lat, w.lon], { icon });
      marker.bindTooltip(
        `<div style="min-width:160px">
          <div style="font-weight:700;color:${isEarmarked ? '#6d28d9' : '#1d4ed8'}">${w.hubName}</div>
          <div style="color:#475569;font-size:10px">${w.ngoName}</div>
          <div style="margin-top:3px;color:#0f172a">Surplus: <b>${Math.round(w.availableKg).toLocaleString()} kg</b></div>
        </div>`,
        { direction: 'top', offset: [0, -10] },
      );
      marker.addTo(layer);
    });
  }, [
    cameraMode,
    corridor,
    districts,
    warehouses,
    routes,
    relaxedRoutes,
    decisions,
    weekIndex,
    showWaiverRoutes,
    selectedDistrictId,
    onSelectDistrict,
    onSelectCorridor,
  ]);

  return <div ref={containerRef} className="h-full w-full" />;
}

'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {
  DispatchRoute,
  District,
  DistrictDecision,
  Warehouse,
} from '../../../API_CONTRACT';

interface CorridorMapProps {
  activeNgoName: string;
  districts: District[];
  warehouses: Warehouse[];
  routes: DispatchRoute[];
  relaxedRoutes: DispatchRoute[];
  decisions: DistrictDecision[];
  weekIndex: number; // 0 (Today) -> 4 (+4 Weeks)
  showWaiverRoutes: boolean;
  selectedDistrictId: string | null;
  onSelectDistrict: (id: string) => void;
}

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
      label: 'CRITICAL · PRE-POSITION',
      critical: true,
    };
  }
  if (visualRisk >= 0.30 || (weekIndex >= 1 && prob >= pStar)) {
    return {
      color: '#d97706',
      fill: '#f59e0b',
      label: 'ELEVATED RISK',
      critical: false,
    };
  }
  return {
    color: '#059669',
    fill: '#10b981',
    label: 'STABLE · HOLD CASH',
    critical: false,
  };
}

export default function CorridorMap({
  activeNgoName,
  districts,
  warehouses,
  routes,
  relaxedRoutes,
  decisions,
  weekIndex,
  showWaiverRoutes,
  selectedDistrictId,
  onSelectDistrict,
}: CorridorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [0.6, 38.2],
      zoom: 6,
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
  }, []);

  useEffect(() => {
    const layer = layerGroupRef.current;
    if (!layer) return;
    layer.clearLayers();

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
          `<strong>WAIVER ROUTE (Earmarking Lifted)</strong><br/>${r.fromHubName} → ${r.toDistrictName}<br/>${Math.round(r.quantityKg).toLocaleString()} kg · ${r.distanceKm} km`,
          { sticky: true },
        );
        arc.addTo(layer);
      });
    }

    // 2. Active NGO Shipping Arcs (Deep Blue on light map)
    if (weekIndex >= 1) {
      routes.forEach((r) => {
        const routeWarehouse = warehouses.find((warehouse) => warehouse.id === r.fromWarehouseId);
        const isOwnDispatch = routeWarehouse?.ngoName === activeNgoName;
        const routeColor = isOwnDispatch ? '#d97706' : '#64748b';
        const pts = buildArcPoints(r.fromLat, r.fromLon, r.toLat, r.toLon);
        L.polyline(pts, {
          color: routeColor,
          weight: 6,
          opacity: isOwnDispatch ? 0.2 : 0.08,
        }).addTo(layer);

        const arc = L.polyline(pts, {
          color: routeColor,
          weight: Math.min(isOwnDispatch ? 5 : 3.5, Math.max(isOwnDispatch ? 3.2 : 1.8, r.quantityKg / 26000)),
          opacity: isOwnDispatch ? 0.96 : 0.58,
          dashArray: '8 10',
          className: isOwnDispatch ? 'aegis-shipping-arc aegis-own-dispatch' : 'aegis-shipping-arc aegis-partner-dispatch',
        });
        arc.bindTooltip(
          `<strong>NGO PRE-POSITION DISPATCH</strong><br/>${r.fromHubName} → ${r.toDistrictName}<br/><strong>${Math.round(r.quantityKg).toLocaleString()} kg</strong> · ${r.distanceKm} km`,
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
          ? `Shipping ${Math.round(dec.prePositionedKg).toLocaleString()} kg`
          : `Holding cash ($${Math.round(dec?.stage2CashReserveUsd ?? 0).toLocaleString()})`;

      circle.bindTooltip(
        `<div style="min-width:155px">
          <div style="font-weight:700;font-size:12px;color:#0f172a">${d.name}</div>
          <div style="color:${visual.color};font-weight:700;font-size:10px;margin-top:1px">${visual.label}</div>
          <div style="margin-top:3px;color:#334155">Risk: <b>${Math.round(prob * 100)}%</b> (p*: ${Math.round(pStar * 100)}%)</div>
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
      const isOwnHub = w.ngoName === activeNgoName;
      const iconHtml = `
        <div style="
          width:15px;height:15px;transform:rotate(45deg);
          background:${isEarmarked ? '#f2a93b' : isOwnHub ? '#d97706' : '#64748b'};
          border:${isOwnHub ? '3px' : '2px'} solid ${isOwnHub ? '#78350f' : '#ffffff'};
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
          <div style="font-weight:700;color:${isOwnHub ? '#92400e' : '#475569'}">${w.hubName}${isOwnHub ? ' · YOUR HUB' : ''}</div>
          <div style="color:#475569;font-size:10px">${w.ngoName}</div>
          <div style="margin-top:3px;color:#0f172a">Surplus: <b>${Math.round(w.availableKg).toLocaleString()} kg</b></div>
        </div>`,
        { direction: 'top', offset: [0, -10] },
      );
      marker.addTo(layer);
    });
  }, [
    activeNgoName,
    districts,
    warehouses,
    routes,
    relaxedRoutes,
    decisions,
    weekIndex,
    showWaiverRoutes,
    selectedDistrictId,
    onSelectDistrict,
  ]);

  return <div ref={containerRef} className="h-full w-full" />;
}

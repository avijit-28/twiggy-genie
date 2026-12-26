import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Navigation } from 'lucide-react';
import { apiFetch, formatOrderStatus } from '../lib/api';

interface Coords {
  lat: number;
  lng: number;
}

interface OrderTrackingMapProps {
  restaurantName: string;
  restaurantCoords?: Coords | null;
  deliveryCoords?: Coords | null;
  status: string;
  etaRemainingMin: number;
}

const DEFAULT_RESTAURANT: Coords = { lat: 12.9716, lng: 77.5946 };

function getStatusProgress(status: string): number {
  switch (status) {
    case 'PLACED':
      return 0.04;
    case 'ACCEPTED':
      return 0.16;
    case 'PREPARING':
      return 0.36;
    case 'OUT_FOR_DELIVERY':
      return 0.72;
    case 'DELIVERED':
      return 1;
    case 'CANCELLED':
      return 0;
    default:
      return 0.1;
  }
}

function splitRouteAtProgress(points: Coords[], t: number): {
  point: Coords;
  covered: Coords[];
} {
  if (points.length === 0) return { point: DEFAULT_RESTAURANT, covered: [] };
  if (points.length === 1 || t <= 0) return { point: points[0]!, covered: [] };
  if (t >= 1) return { point: points[points.length - 1]!, covered: [...points] };

  // Compute cumulative Euclidean/degree lengths so rider moves smoothly by road distance
  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const len = Math.hypot(b.lat - a.lat, b.lng - a.lng);
    segLengths.push(len);
    totalLen += len;
  }
  if (totalLen === 0) return { point: points[0]!, covered: [points[0]!] };

  const targetDist = t * totalLen;
  let walked = 0;
  const covered: Coords[] = [points[0]!];

  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i]!;
    const a = points[i]!;
    const b = points[i + 1]!;
    if (walked + segLen >= targetDist) {
      const localT = segLen === 0 ? 0 : (targetDist - walked) / segLen;
      const point: Coords = {
        lat: a.lat + (b.lat - a.lat) * localT,
        lng: a.lng + (b.lng - a.lng) * localT,
      };
      covered.push(point);
      return { point, covered };
    }
    walked += segLen;
    covered.push(b);
  }

  return { point: points[points.length - 1]!, covered: [...points] };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function OrderTrackingMap({
  restaurantName,
  restaurantCoords,
  deliveryCoords,
  status,
  etaRemainingMin,
}: OrderTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const plannedLineRef = useRef<L.Polyline | null>(null);
  const progressLineRef = useRef<L.Polyline | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const gpsMarkerRef = useRef<L.Marker | null>(null);

  const start: Coords = restaurantCoords ?? DEFAULT_RESTAURANT;
  const end: Coords =
    deliveryCoords &&
    (Math.abs(deliveryCoords.lat - start.lat) > 0.0005 ||
      Math.abs(deliveryCoords.lng - start.lng) > 0.0005)
      ? deliveryCoords
      : { lat: start.lat + 0.014, lng: start.lng + 0.018 };

  const [roadRoute, setRoadRoute] = useState<Coords[]>([start, end]);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [liveGps, setLiveGps] = useState<Coords | null>(null);
  const [gpsActive, setGpsActive] = useState(false);

  // Fetch shortest driving road path from OSRM via backend proxy
  useEffect(() => {
    let active = true;
    setRoadRoute([start, end]);
    setDistanceKm(null);

    const qs = new URLSearchParams({
      fromLat: String(start.lat),
      fromLng: String(start.lng),
      toLat: String(end.lat),
      toLng: String(end.lng),
    });

    apiFetch<{
      points: Coords[];
      distance_km: number | null;
      duration_min: number | null;
    }>(`/api/location/route?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        if (res.points && res.points.length >= 2) {
          setRoadRoute(res.points);
          setDistanceKm(res.distance_km);
        }
      })
      .catch(() => {
        // Keep straight fallback silently
      });

    return () => {
      active = false;
    };
  }, [start.lat, start.lng, end.lat, end.lng]);

  // Initialize Leaflet map once per restaurant/delivery coordinate pair
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const plannedLine = L.polyline(
      [
        [start.lat, start.lng],
        [end.lat, end.lng],
      ],
      {
        color: '#64748B',
        weight: 4,
        dashArray: '6 8',
        opacity: 0.75,
      },
    ).addTo(map);
    plannedLineRef.current = plannedLine;

    const progressLine = L.polyline([], {
      color: '#F4600C',
      weight: 5,
      opacity: 0.95,
    }).addTo(map);
    progressLineRef.current = progressLine;

    // Restaurant pin
    const restaurantIcon = L.divIcon({
      className: 'twiggy-map-pin',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#1F1512;color:#FFF8F1;border:2.5px solid #FFF8F1;box-shadow:0 4px 12px rgba(0,0,0,0.28);font-size:14px;">🍳</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    L.marker([start.lat, start.lng], { icon: restaurantIcon })
      .bindTooltip(escapeHtml(restaurantName), { direction: 'top', offset: [0, -14] })
      .addTo(map);

    // Delivery destination pin
    const homeIcon = L.divIcon({
      className: 'twiggy-map-pin',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#1E8E4A;color:#FFF8F1;border:2.5px solid #FFF8F1;box-shadow:0 4px 12px rgba(0,0,0,0.28);font-size:14px;">🏠</div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    L.marker([end.lat, end.lng], { icon: homeIcon })
      .bindTooltip('Delivery location', { direction: 'top', offset: [0, -14] })
      .addTo(map);

    // Rider pin
    const riderIcon = L.divIcon({
      className: 'twiggy-map-pin',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:#F4600C;color:#FFFFFF;border:3px solid #FFF8F1;box-shadow:0 6px 16px rgba(244,96,12,0.45);font-size:16px;">🛵</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
    const riderMarker = L.marker([start.lat, start.lng], {
      icon: riderIcon,
      zIndexOffset: 500,
    }).addTo(map);
    riderMarkerRef.current = riderMarker;

    const bounds = L.latLngBounds([
      [start.lat, start.lng],
      [end.lat, end.lng],
    ]);
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 15 });

    return () => {
      map.remove();
      mapRef.current = null;
      plannedLineRef.current = null;
      progressLineRef.current = null;
      riderMarkerRef.current = null;
      gpsMarkerRef.current = null;
    };
  }, [start.lat, start.lng, end.lat, end.lng, restaurantName]);

  // Update road polyline, rider position, and orange progress line when roadRoute or status changes
  useEffect(() => {
    const map = mapRef.current;
    const plannedLine = plannedLineRef.current;
    const riderMarker = riderMarkerRef.current;
    const progressLine = progressLineRef.current;
    if (!map || !plannedLine || !riderMarker || !progressLine) return;

    const latLngs = roadRoute.map((p) => [p.lat, p.lng] as [number, number]);
    plannedLine.setLatLngs(latLngs);

    const t = getStatusProgress(status);
    const { point, covered } = splitRouteAtProgress(roadRoute, t);
    riderMarker.setLatLng([point.lat, point.lng]);
    progressLine.setLatLngs(covered.map((p) => [p.lat, p.lng] as [number, number]));

    if (latLngs.length > 2) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [46, 46], maxZoom: 15 });
    }
  }, [roadRoute, status]);

  // Optional live browser GPS watch (blue pulsing dot when permission is granted)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setLiveGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsActive(true);
      },
      () => {
        setGpsActive(false);
      },
      { enableHighAccuracy: false, maximumAge: 15000, timeout: 8000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Render/update blue live GPS marker on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !liveGps) return;

    if (!gpsMarkerRef.current) {
      const gpsIcon = L.divIcon({
        className: 'twiggy-map-pin',
        html: `<div style="position:relative;width:18px;height:18px;display:flex;align-items:center;justify-content:center;"><span style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.28);transform:scale(1.8);"></span><span style="width:12px;height:12px;border-radius:9999px;background:#2563EB;border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(37,99,235,0.5);"></span></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      gpsMarkerRef.current = L.marker([liveGps.lat, liveGps.lng], {
        icon: gpsIcon,
        zIndexOffset: 400,
      })
        .bindTooltip('Your live GPS location', { direction: 'top', offset: [0, -10] })
        .addTo(map);
    } else {
      gpsMarkerRef.current.setLatLng([liveGps.lat, liveGps.lng]);
    }
  }, [liveGps]);

  function fitRoute() {
    const map = mapRef.current;
    if (!map) return;
    const latLngs = roadRoute.map((p) => [p.lat, p.lng] as [number, number]);
    map.fitBounds(L.latLngBounds(latLngs), { padding: [46, 46], maxZoom: 15 });
  }

  function centerOnLiveGps() {
    const map = mapRef.current;
    if (!map) return;
    if (liveGps) {
      map.setView([liveGps.lat, liveGps.lng], 15, { animate: true });
      return;
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setLiveGps(coords);
          setGpsActive(true);
          map.setView([coords.lat, coords.lng], 15, { animate: true });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000 },
      );
    }
  }

  return (
    <div className="rounded-2xl border border-[#F0E3D8] overflow-hidden relative h-64 sm:h-80 lg:h-[380px] bg-[#F5EFEA] shadow-sm">
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Top-left floating live status pill */}
      <div className="pointer-events-none absolute top-3 left-3 z-[400] inline-flex items-center gap-2 rounded-full bg-white/95 backdrop-blur border border-[#F0E3D8] px-3 py-1.5 text-xs font-semibold text-[#1F1512] shadow-sm">
        <span
          className={`h-2 w-2 rounded-full ${
            status === 'DELIVERED'
              ? 'bg-[#1E8E4A]'
              : status === 'CANCELLED'
                ? 'bg-red-500'
                : 'bg-[#F4600C] animate-pulse'
          }`}
        />
        <span>
          {status === 'DELIVERED'
            ? 'Delivered'
            : status === 'CANCELLED'
              ? 'Order cancelled'
              : `${formatOrderStatus(status)} · ${etaRemainingMin} min`}
          {distanceKm !== null ? ` · ${distanceKm} km` : ''}
        </span>
      </div>

      {/* Map quick controls (bottom-left on mobile so they never overlap top-left pill or bottom-right Leaflet zoom) */}
      <div className="absolute bottom-3 left-3 sm:top-3 sm:bottom-auto sm:left-auto sm:right-3 z-[400] flex items-center gap-1.5">
        <button
          type="button"
          onClick={fitRoute}
          title="Fit restaurant & delivery route"
          className="inline-flex items-center gap-1 rounded-full bg-white/95 backdrop-blur border border-[#F0E3D8] px-2.5 py-1.5 text-[11px] font-semibold text-[#1F1512] hover:border-[#F4600C] hover:text-[#F4600C] shadow-sm"
        >
          <Navigation className="h-3 w-3" />
          <span>Route</span>
        </button>
        <button
          type="button"
          onClick={centerOnLiveGps}
          title={gpsActive ? 'Center on your live GPS' : 'Show my live GPS location'}
          className={`inline-flex items-center gap-1 rounded-full bg-white/95 backdrop-blur border px-2.5 py-1.5 text-[11px] font-semibold shadow-sm ${
            gpsActive
              ? 'border-blue-300 text-blue-700 hover:border-blue-500'
              : 'border-[#F0E3D8] text-[#1F1512] hover:border-[#F4600C] hover:text-[#F4600C]'
          }`}
        >
          <LocateFixed className="h-3 w-3" />
          <span>{gpsActive ? 'Live GPS' : 'Locate me'}</span>
        </button>
      </div>
    </div>
  );
}

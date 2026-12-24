import type { RouteOption } from '../types';
import { bearingDeg, haversineDistanceM, toRad } from './gps-filter';

export interface PlaceSearchResult {
  name: string;
  subtitle: string;
  lat: number;
  lon: number;
}

// VIBGYOR spectrum: Violet (shortest) -> Indigo -> Blue -> Green -> Yellow -> Orange -> Red (longest)
const VIBGYOR = [
  '#8b5cf6', // Violet (shortest)
  '#6366f1', // Indigo
  '#2563eb', // Blue
  '#16a34a', // Green
  '#eab308', // Yellow
  '#f97316', // Orange
  '#ef4444', // Red (longest)
];

export async function searchPlaces(
  query: string,
  biasLat?: number,
  biasLon?: number
): Promise<PlaceSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const params = new URLSearchParams({
    format: 'jsonv2',
    q,
    limit: '5',
    addressdetails: '1',
  });
  if (biasLat !== undefined && biasLon !== undefined) {
    params.set('viewbox', `${biasLon - 0.25},${biasLat + 0.25},${biasLon + 0.25},${biasLat - 0.25}`);
  }

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];

  const data = (await res.json()) as Array<{
    display_name: string;
    name?: string;
    lat: string;
    lon: string;
  }>;

  return data.map((item) => {
    const parts = item.display_name.split(',').map((s) => s.trim());
    const name = item.name || parts[0] || 'Destination';
    const subtitle = parts.slice(1, 3).join(', ') || item.display_name;
    return {
      name,
      subtitle,
      lat: parseFloat(item.lat),
      lon: parseFloat(item.lon),
    };
  });
}

export async function reversePlaceName(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
    const data = (await res.json()) as {
      name?: string;
      address?: { road?: string; park?: string; suburb?: string; neighbourhood?: string; city?: string };
    };
    return (
      data.name ||
      data.address?.park ||
      data.address?.road ||
      data.address?.neighbourhood ||
      data.address?.suburb ||
      data.address?.city ||
      `${lat.toFixed(4)}, ${lon.toFixed(4)}`
    );
  } catch {
    return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  }
}

interface RawOsrmRoute {
  distance: number;
  duration: number;
  geometry: { coordinates: [number, number][] };
}

async function queryOsrmWaypoints(
  coords: Array<{ lat: number; lon: number }>,
  profile: 'foot' | 'bike',
  alternatives = false
): Promise<RawOsrmRoute[]> {
  try {
    const path = coords.map((c) => `${c.lon.toFixed(6)},${c.lat.toFixed(6)}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/${profile}/${path}?overview=full&geometries=geojson${
      alternatives ? '&alternatives=3' : ''
    }`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { routes?: RawOsrmRoute[] };
    return (data.routes || []).filter((r) => r.geometry?.coordinates?.length >= 2);
  } catch {
    return [];
  }
}

/**
 * Generates perpendicular detour waypoints around the midpoint to discover
 * genuinely distinct alternative road/trail routes when OSRM returns < 3 paths.
 */
function buildDetourWaypoints(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number }
): Array<{ lat: number; lon: number }> {
  const midLat = (from.lat + to.lat) / 2;
  const midLon = (from.lon + to.lon) / 2;
  const cosLat = Math.max(0.05, Math.cos(toRad(midLat)));

  const dx = (to.lon - from.lon) * cosLat;
  const dy = to.lat - from.lat;
  const chordDeg = Math.hypot(dx, dy);
  if (chordDeg < 0.0005) return [];

  // Unit normal vector perpendicular to (dx, dy)
  const nx = -dy / chordDeg;
  const ny = dx / chordDeg;

  const offsets = [0.14, -0.14, 0.26, -0.26];
  return offsets.map((frac) => ({
    lat: midLat + ny * chordDeg * frac,
    lon: midLon + (nx * chordDeg * frac) / cosLat,
  }));
}

function midpointOf(coords: [number, number][]): { lat: number; lon: number } {
  const mid = coords[Math.floor(coords.length / 2)];
  return { lat: mid[1], lon: mid[0] };
}

function deduplicateRoutes(routes: RawOsrmRoute[]): RawOsrmRoute[] {
  const sorted = [...routes].sort((a, b) => a.distance - b.distance);
  const unique: RawOsrmRoute[] = [];

  for (const r of sorted) {
    const mid = midpointOf(r.geometry.coordinates);
    const isDup = unique.some((existing) => {
      const distDiffRatio = Math.abs(existing.distance - r.distance) / Math.max(1, existing.distance);
      const midSepM = haversineDistanceM(midpointOf(existing.geometry.coordinates), mid);
      return distDiffRatio < 0.025 && midSepM < 45;
    });
    if (!isDup) {
      unique.push(r);
      if (unique.length >= 7) break;
    }
  }
  return unique;
}

export function assignVibgyorColors(routes: RawOsrmRoute[]): RouteOption[] {
  if (routes.length === 0) return [];
  const sorted = [...routes].sort((a, b) => a.distance - b.distance);
  const n = sorted.length;

  return sorted.map((r, idx) => {
    let color: string;
    if (n === 1) {
      color = VIBGYOR[0]; // Violet
    } else if (n === 2) {
      // At least Blue (shortest) and Red (longest)
      color = idx === 0 ? VIBGYOR[2] : VIBGYOR[6];
    } else {
      // Spread smoothly from Violet (idx=0, shortest) to Red (idx=n-1, longest)
      const mapped = Math.round((idx / (n - 1)) * (VIBGYOR.length - 1));
      color = VIBGYOR[mapped];
    }

    const rankLabel = idx === 0 ? 'Shortest' : idx === n - 1 ? 'Longest' : `Alt ${idx}`;
    return {
      id: `route_${idx}`,
      coords: r.geometry.coordinates,
      distanceM: r.distance,
      durationS: r.duration,
      color,
      rankLabel,
    };
  });
}

/**
 * Multi-route planner: discovers 2-7 distinct foot or cycling routes and assigns
 * VIBGYOR colors sorted by distance (Violet/Blue = shortest, Red = longest).
 */
export async function fetchMultiRoutes(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  mode: 'foot' | 'bike' = 'foot'
): Promise<RouteOption[]> {
  const profile = mode === 'bike' ? 'bike' : 'foot';
  const baseRoutes = await queryOsrmWaypoints([from, to], profile, true);

  let pool = [...baseRoutes];
  if (pool.length < 4) {
    const detours = buildDetourWaypoints(from, to);
    const extra = await Promise.all(
      detours.map((wp) => queryOsrmWaypoints([from, wp, to], profile, false))
    );
    for (const batch of extra) {
      pool.push(...batch);
    }
  }

  const unique = deduplicateRoutes(pool);
  return assignVibgyorColors(unique);
}

export function compassLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

export function destinationMetrics(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  routeDistanceM?: number,
  currentSpeedMs?: number,
  isCycling = false
): { distanceM: number; bearing: number; compass: string; etaMinutes: number } {
  const straightM = haversineDistanceM(from, to);
  const distanceM = routeDistanceM && routeDistanceM > straightM * 0.9 ? routeDistanceM : straightM;
  const bearing = Math.round(bearingDeg(from, to));
  const fallbackSpeed = isCycling ? 6.1 : 3.0;
  const effectiveSpeed = currentSpeedMs && currentSpeedMs >= 1.1 ? currentSpeedMs : fallbackSpeed;
  const etaMinutes = Math.max(1, Math.round(distanceM / effectiveSpeed / 60));
  return {
    distanceM,
    bearing,
    compass: compassLabel(bearing),
    etaMinutes,
  };
}

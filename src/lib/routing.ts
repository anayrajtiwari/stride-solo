import { bearingDeg, haversineDistanceM } from './gps-filter';

export interface PlaceSearchResult {
  name: string;
  subtitle: string;
  lat: number;
  lon: number;
}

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
    // Bias search results around the user's current area (~0.25 deg box)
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

export interface FootRouteResult {
  coords: [number, number][]; // [lon, lat]
  distanceM: number;
  durationS: number;
}

export async function fetchFootRoute(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
  mode: 'foot' | 'bike' = 'foot'
): Promise<FootRouteResult | null> {
  try {
    const profile = mode === 'bike' ? 'bike' : 'foot';
    const url = `https://router.project-osrm.org/route/v1/${profile}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }>;
    };
    const r = data.routes?.[0];
    if (!r || !r.geometry?.coordinates?.length) return null;
    return {
      coords: r.geometry.coordinates,
      distanceM: r.distance,
      durationS: r.duration,
    };
  } catch {
    return null;
  }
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
  // Use live speed if moving, otherwise sensible default (run ~3.0 m/s = 10.8 km/h, cycle ~6.1 m/s = 22 km/h)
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

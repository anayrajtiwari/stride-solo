import type { GpsPoint } from '../types';

/**
 * Generates realistic running loop coordinates with authentic GPS jitter,
 * occasional multipath spikes, and gentle elevation hills.
 */
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface RouteTemplate {
  name: string;
  centerLat: number;
  centerLon: number;
  radiusLat: number;
  radiusLon: number;
  baseEle: number;
  eleAmp: number;
  points: number;
  paceSecPerPoint: number;
  seed: number;
  noiseMeters: number;
  outlierRate: number;
}

export function generateSimulatedTrack(
  template: RouteTemplate,
  startTimeMs: number
): GpsPoint[] {
  const rand = seededRandom(template.seed);
  const pts: GpsPoint[] = [];

  for (let i = 0; i < template.points; i++) {
    const t = (i / (template.points - 1)) * Math.PI * 2;
    // Organic kidney/park loop shape
    const wobble = 1 + 0.18 * Math.sin(3 * t + 0.5) + 0.09 * Math.cos(2 * t - 0.8);
    const trueLat = template.centerLat + Math.sin(t) * template.radiusLat * wobble;
    const trueLon = template.centerLon + Math.cos(t) * template.radiusLon * wobble;
    const trueEle =
      template.baseEle +
      Math.sin(t * 2) * template.eleAmp +
      Math.cos(t * 5) * (template.eleAmp * 0.25);

    const cosLat = Math.max(0.1, Math.cos((trueLat * Math.PI) / 180));
    // Gaussian-ish jitter via Box-Muller
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const g1 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const g2 = Math.sqrt(-2 * Math.log(u1)) * Math.sin(2 * Math.PI * u2);

    let latErrM = g1 * template.noiseMeters;
    let lonErrM = g2 * template.noiseMeters;
    let accuracy = 4 + Math.abs(g1) * 5.2;

    // Occasional urban canyon / tree-cover multipath spike
    if (rand() < template.outlierRate && i > 4 && i < template.points - 4) {
      const spikeMag = 28 + rand() * 38;
      const angle = rand() * Math.PI * 2;
      latErrM += Math.sin(angle) * spikeMag;
      lonErrM += Math.cos(angle) * spikeMag;
      accuracy = 24 + rand() * 32;
    }

    const eleNoise = (rand() - 0.5) * 4.4;
    const prevTrue = pts[pts.length - 1];
    const stepLat = (trueLat - (prevTrue?.lat ?? trueLat)) * 111320;
    const stepLon = (trueLon - (prevTrue?.lon ?? trueLon)) * 111320 * cosLat;
    const trueSpeedMs = i === 0 ? 3.2 : Math.max(2.0, Math.min(5.5, Math.hypot(stepLat, stepLon) / template.paceSecPerPoint));

    pts.push({
      lat: trueLat + latErrM / 111320,
      lon: trueLon + lonErrM / (111320 * cosLat),
      ele: Number((trueEle + eleNoise).toFixed(1)),
      time: startTimeMs + Math.round(i * template.paceSecPerPoint * 1000),
      accuracy: Number(accuracy.toFixed(1)),
      speed: Number(trueSpeedMs.toFixed(2)),
    });
  }

  return pts;
}

export const LIVE_SIM_TEMPLATES: RouteTemplate[] = [
  {
    name: 'Central Park Tempo',
    centerLat: 40.7735,
    centerLon: -73.9712,
    radiusLat: 0.0085,
    radiusLon: 0.0062,
    baseEle: 26,
    eleAmp: 14,
    points: 260,
    paceSecPerPoint: 4.5,
    seed: 101,
    noiseMeters: 5.5,
    outlierRate: 0.055,
  },
  {
    name: 'Marin Headlands Ridge',
    centerLat: 37.8295,
    centerLon: -122.495,
    radiusLat: 0.0095,
    radiusLon: 0.012,
    baseEle: 185,
    eleAmp: 78,
    points: 340,
    paceSecPerPoint: 5.2,
    seed: 202,
    noiseMeters: 6.2,
    outlierRate: 0.045,
  },
  {
    name: 'Cubbon Park Morning Loop',
    centerLat: 12.9762,
    centerLon: 77.5929,
    radiusLat: 0.0065,
    radiusLon: 0.0078,
    baseEle: 912,
    eleAmp: 18,
    points: 240,
    paceSecPerPoint: 4.8,
    seed: 303,
    noiseMeters: 6.8,
    outlierRate: 0.06,
  },
];

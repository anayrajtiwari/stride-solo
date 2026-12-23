import type {
  ActivityType,
  FilterConfig,
  GpsAccuracyStats,
  GpsPoint,
  GpsPreset,
  PersonalRecords,
  RunRecord,
  RunSplit,
} from '../types';

export interface ActivityProfile {
  type: ActivityType;
  label: string;
  noun: string;
  maxSpeedMs: number; // spike rejection ceiling
  autoPauseSpeedMs: number; // below this -> auto-pause
  minMoveM: number; // stationary jitter floor
  caloriesPerKm: number;
  maxAccelMs2: number;
  defaultRoutingMode: 'foot' | 'bike';
}

export const ACTIVITY_PROFILES: Record<ActivityType, ActivityProfile> = {
  run: {
    type: 'run',
    label: 'Run',
    noun: 'Run',
    maxSpeedMs: 11.5, // ~41 km/h
    autoPauseSpeedMs: 0.75, // ~2.7 km/h
    minMoveM: 2.5,
    caloriesPerKm: 63,
    maxAccelMs2: 6.5,
    defaultRoutingMode: 'foot',
  },
  ride: {
    type: 'ride',
    label: 'Cycle',
    noun: 'Ride',
    maxSpeedMs: 28.0, // ~100 km/h (descents)
    autoPauseSpeedMs: 1.4, // ~5.0 km/h
    minMoveM: 4.0,
    caloriesPerKm: 28,
    maxAccelMs2: 8.5,
    defaultRoutingMode: 'bike',
  },
};

const EARTH_RADIUS_M = 6371008.8;

export const GPS_PRESETS: Record<GpsPreset, Omit<FilterConfig, 'autoPause' | 'autoPauseSpeedMs'>> = {
  balanced: {
    preset: 'balanced',
    maxAccuracyM: 22,
    maxSpeedMs: 10.5, // ~38 km/h (generous sprint ceiling, rejects jumps)
    minMoveM: 2.5,
    kalmanProcessNoise: 1.4,
    eleHysteresisM: 3.0,
  },
  strict: {
    preset: 'strict',
    maxAccuracyM: 12,
    maxSpeedMs: 8.2, // ~29.5 km/h
    minMoveM: 3.2,
    kalmanProcessNoise: 1.0,
    eleHysteresisM: 3.5,
  },
  trail: {
    preset: 'trail',
    maxAccuracyM: 36,
    maxSpeedMs: 10.0,
    minMoveM: 2.0,
    kalmanProcessNoise: 2.2,
    eleHysteresisM: 2.2,
  },
  raw: {
    preset: 'raw',
    maxAccuracyM: 999,
    maxSpeedMs: 999,
    minMoveM: 0,
    kalmanProcessNoise: 0,
    eleHysteresisM: 0,
  },
};

/**
 * Generates a geodesic circle polygon in lon/lat coordinates for visualizing
 * true horizontal GPS uncertainty on the map.
 */
export function buildAccuracyCirclePolygon(
  lat: number,
  lon: number,
  radiusMeters: number,
  steps = 48
): [number, number][] {
  const clampedR = Math.max(3, Math.min(2500, radiusMeters));
  const cosLat = Math.max(0.05, Math.cos(toRad(lat)));
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const dNorth = Math.sin(theta) * clampedR;
    const dEast = Math.cos(theta) * clampedR;
    ring.push([
      lon + dEast / (111320 * cosLat),
      lat + dNorth / 111320,
    ]);
  }
  return ring;
}

export function classifyFixSource(accuracyM: number): {
  tier: 'gnss-high' | 'gnss-good' | 'wifi-coarse' | 'ip-approx';
  label: string;
  hint: string;
} {
  if (accuracyM <= 10) {
    return { tier: 'gnss-high', label: 'Precision GNSS', hint: 'Strong satellite lock' };
  }
  if (accuracyM <= 25) {
    return { tier: 'gnss-good', label: 'GPS Lock', hint: 'Good for running accuracy' };
  }
  if (accuracyM <= 120) {
    return { tier: 'wifi-coarse', label: 'Wi-Fi / Coarse', hint: 'Move outdoors with clear sky for pinpoint GPS' };
  }
  return {
    tier: 'ip-approx',
    label: 'Approx / Network',
    hint: 'Device has no GPS chip or is indoors — use phone outdoors for ±5m accuracy',
  };
}

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDeg(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * 2D Kalman filter for GPS position in local meters relative to an origin.
 * Scales measurement variance dynamically by reported horizontal GPS accuracy.
 */
export class GpsKalmanFilter {
  private originLat: number | null = null;
  private originLon: number | null = null;
  private x = 0; // east meters
  private y = 0; // north meters
  private vx = 0; // east m/s
  private vy = 0; // north m/s
  private variancePos = -1;
  private varianceVel = 4;
  private lastTimeMs = 0;
  private processNoise: number;

  constructor(processNoise: number = 1.8) {
    this.processNoise = processNoise;
  }

  reset(processNoise?: number): void {
    if (processNoise !== undefined) this.processNoise = processNoise;
    this.originLat = null;
    this.originLon = null;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.variancePos = -1;
    this.varianceVel = 4;
    this.lastTimeMs = 0;
  }

  private toLocalMeters(lat: number, lon: number): [number, number] {
    if (this.originLat === null || this.originLon === null) {
      this.originLat = lat;
      this.originLon = lon;
      return [0, 0];
    }
    const north = (lat - this.originLat) * 111320;
    const east = (lon - this.originLon) * 111320 * Math.cos(toRad(this.originLat));
    return [east, north];
  }

  private toLatLon(east: number, north: number): [number, number] {
    const lat = (this.originLat ?? 0) + north / 111320;
    const cosLat = Math.max(0.01, Math.cos(toRad(this.originLat ?? 0)));
    const lon = (this.originLon ?? 0) + east / (111320 * cosLat);
    return [lat, lon];
  }

  process(point: GpsPoint): { lat: number; lon: number; speed: number } {
    if (this.processNoise <= 0) {
      return { lat: point.lat, lon: point.lon, speed: point.speed ?? 0 };
    }

    const accuracy = Math.max(2.5, Math.min(80, point.accuracy || 10));
    const measVariance = accuracy * accuracy;
    const [mx, my] = this.toLocalMeters(point.lat, point.lon);

    if (this.variancePos < 0) {
      this.x = mx;
      this.y = my;
      this.vx = 0;
      this.vy = 0;
      this.variancePos = measVariance;
      this.lastTimeMs = point.time;
      return { lat: point.lat, lon: point.lon, speed: point.speed ?? 0 };
    }

    const dt = Math.max(0.05, Math.min(15, (point.time - this.lastTimeMs) / 1000));
    this.lastTimeMs = point.time;

    // Predict step
    const predX = this.x + this.vx * dt;
    const predY = this.y + this.vy * dt;
    const q = this.processNoise * this.processNoise;
    this.variancePos += dt * dt * this.varianceVel + q * dt;
    this.varianceVel += q * dt * 0.45;

    // Update step (Kalman gain)
    const k = this.variancePos / (this.variancePos + measVariance);
    const residX = mx - predX;
    const residY = my - predY;

    const newX = predX + k * residX;
    const newY = predY + k * residY;

    // Blend estimated velocity with instantaneous filtered displacement
    // AND fuse hardware Doppler GPS speed (`point.speed`) when reported by the device!
    const instVx = (newX - this.x) / dt;
    const instVy = (newY - this.y) / dt;
    const instSpeed = Math.hypot(instVx, instVy);

    // Dampen noisy displacement velocity when GPS accuracy is weak
    const accTrust = Math.max(0.25, Math.min(1, 10 / accuracy));
    const velAlpha = Math.min(0.65, (k * 0.7 + 0.12) * accTrust);
    this.vx = this.vx * (1 - velAlpha) + instVx * velAlpha;
    this.vy = this.vy * (1 - velAlpha) + instVy * velAlpha;

    this.x = newX;
    this.y = newY;
    this.variancePos = (1 - k) * this.variancePos;
    this.varianceVel = Math.max(0.5, Math.min(25, (1 - k * 0.3) * this.varianceVel));

    const [lat, lon] = this.toLatLon(this.x, this.y);
    let speed = Math.hypot(this.vx, this.vy);

    // Fuse Doppler speed from GNSS hardware if valid and physically plausible (< 30 m/s = 108 km/h)
    if (
      typeof point.speed === 'number' &&
      Number.isFinite(point.speed) &&
      point.speed >= 0 &&
      point.speed < 30
    ) {
      // Hardware Doppler speed is far less sensitive to positional multipath jitter
      const dopplerWeight = accuracy <= 15 ? 0.68 : 0.55;
      speed = speed * (1 - dopplerWeight) + point.speed * dopplerWeight;
      // Scale velocity vector toward Doppler speed while keeping direction
      if (speed > 0.2 && instSpeed > 0.2) {
        const dirScale = speed / Math.max(0.2, Math.hypot(this.vx, this.vy));
        this.vx *= dirScale * 0.5 + 0.5;
        this.vy *= dirScale * 0.5 + 0.5;
      } else if (point.speed < 0.3) {
        this.vx *= 0.25;
        this.vy *= 0.25;
      }
    }

    // Reject impossible micro-spike speeds above 28 m/s (~100 km/h)
    speed = Math.max(0, Math.min(28.0, speed));
    // Clamp near-zero drift to 0 so stationary users cleanly read 0.0 km/h
    if (speed < 0.35) speed = 0;

    return { lat, lon, speed };
  }
}

export class ElevationSmoother {
  private window: number[] = [];
  private ema: number | null = null;
  private lastAnchorEle: number | null = null;
  public gainM = 0;
  public lossM = 0;
  private hysteresisM: number;
  private windowSize: number;

  constructor(hysteresisM: number = 3.0, windowSize = 5) {
    this.hysteresisM = hysteresisM;
    this.windowSize = windowSize;
  }

  reset(hysteresisM?: number): void {
    if (hysteresisM !== undefined) this.hysteresisM = hysteresisM;
    this.window = [];
    this.ema = null;
    this.lastAnchorEle = null;
    this.gainM = 0;
    this.lossM = 0;
  }

  push(rawEle: number): number {
    if (!Number.isFinite(rawEle)) return this.ema ?? 0;
    if (this.hysteresisM <= 0) {
      if (this.lastAnchorEle !== null) {
        const diff = rawEle - this.lastAnchorEle;
        if (diff > 0) this.gainM += diff;
        else this.lossM += Math.abs(diff);
      }
      this.lastAnchorEle = rawEle;
      this.ema = rawEle;
      return rawEle;
    }

    this.window.push(rawEle);
    if (this.window.length > this.windowSize) this.window.shift();

    const sorted = [...this.window].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];

    if (this.ema === null) {
      this.ema = median;
      this.lastAnchorEle = median;
      return median;
    }

    this.ema = this.ema * 0.68 + median * 0.32;

    if (this.lastAnchorEle === null) {
      this.lastAnchorEle = this.ema;
    } else {
      const delta = this.ema - this.lastAnchorEle;
      if (delta >= this.hysteresisM) {
        this.gainM += delta;
        this.lastAnchorEle = this.ema;
      } else if (delta <= -this.hysteresisM) {
        this.lossM += Math.abs(delta);
        this.lastAnchorEle = this.ema;
      }
    }

    return this.ema;
  }
}

export function totalTrackDistanceM(points: GpsPoint[]): number {
  let dist = 0;
  for (let i = 1; i < points.length; i++) {
    dist += haversineDistanceM(points[i - 1], points[i]);
  }
  return dist;
}

/**
 * Douglas-Peucker polyline simplification in local meters.
 * Keeps long 50 km runs / 100 km rides sharp while dramatically cutting draw/export size.
 */
export function simplifyTrack(points: GpsPoint[], epsilonM = 3.0): GpsPoint[] {
  if (points.length <= 3) return points;
  const originLat = points[0].lat;
  const originLon = points[0].lon;
  const cosLat = Math.max(0.05, Math.cos(toRad(originLat)));

  const toXY = (p: GpsPoint): [number, number] => [
    (p.lon - originLon) * 111320 * cosLat,
    (p.lat - originLat) * 111320,
  ];

  const perpDist = (p: GpsPoint, a: GpsPoint, b: GpsPoint): number => {
    const [px, py] = toXY(p);
    const [ax, ay] = toXY(a);
    const [bx, by] = toXY(b);
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;

  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    let maxD = 0;
    let maxIdx = -1;
    for (let i = start + 1; i < end; i++) {
      const d = perpDist(points[i], points[start], points[end]);
      if (d > maxD) {
        maxD = d;
        maxIdx = i;
      }
    }
    if (maxD > epsilonM && maxIdx !== -1) {
      keep[maxIdx] = 1;
      stack.push([start, maxIdx], [maxIdx, end]);
    }
  }

  return points.filter((_, idx) => keep[idx] === 1);
}

/**
 * Robust rolling running speed estimator (m/s) using median segment rejection
 * fused with per-point Kalman/Doppler speeds. Returns 0 if stale (> maxAgeSec).
 */
export function estimateRollingSpeedMs(
  track: GpsPoint[],
  windowSize = 6,
  referenceTimeMs?: number,
  maxAgeSec = 10,
  maxSpeedMs = 12.5
): number {
  if (track.length === 0) return 0;
  const last = track[track.length - 1];
  if (referenceTimeMs !== undefined && (referenceTimeMs - last.time) / 1000 > maxAgeSec) {
    return 0;
  }
  if (track.length < 2) {
    const s = last.speed ?? 0;
    return s >= 0.35 && s < maxSpeedMs ? s : 0;
  }

  const slice = track.slice(-Math.max(2, windowSize));
  const candidates: number[] = [];

  for (let i = 1; i < slice.length; i++) {
    const a = slice[i - 1];
    const b = slice[i];
    const dt = (b.time - a.time) / 1000;
    if (dt < 0.25) continue;
    const d = haversineDistanceM(a, b);
    const segSpeed = d / dt;
    if (segSpeed <= maxSpeedMs) {
      candidates.push(segSpeed);
    }
    if (typeof b.speed === 'number' && Number.isFinite(b.speed) && b.speed >= 0 && b.speed <= maxSpeedMs) {
      candidates.push(b.speed);
    }
  }

  if (candidates.length === 0) return 0;
  candidates.sort((x, y) => x - y);
  // Trimmed median blend ignores single-point GPS spikes completely
  const mid = Math.floor(candidates.length / 2);
  const median =
    candidates.length % 2 === 0
      ? (candidates[mid - 1] + candidates[mid]) / 2
      : candidates[mid];
  return median < 0.35 ? 0 : median;
}

export function speedMsToPaceSecPerKm(speedMs: number): number {
  if (!Number.isFinite(speedMs) || speedMs < 0.45) return 0; // slower than ~37:00/km -> stationary
  const pace = 1000 / speedMs;
  if (pace < 100 || pace > 2400) return 0;
  return pace;
}

export interface PipelineOutput {
  rawTagged: GpsPoint[];
  filtered: GpsPoint[];
  eleGainM: number;
  eleLossM: number;
  stats: GpsAccuracyStats;
}

/**
 * Full offline/re-process GPS filtering pipeline:
 * 1) Accuracy threshold gate
 * 2) Velocity & acceleration spike rejection
 * 3) 2D Kalman position + velocity smoothing
 * 4) Stationary drift suppression
 * 5) Median + EMA elevation smoothing with hysteresis
 */
export function processTrack(rawPoints: GpsPoint[], config: FilterConfig): PipelineOutput {
  const rawTagged: GpsPoint[] = [];
  const filtered: GpsPoint[] = [];
  const kalman = new GpsKalmanFilter(config.kalmanProcessNoise);
  const eleSmoother = new ElevationSmoother(config.eleHysteresisM);

  let rejectedOutliers = 0;
  let stationaryFiltered = 0;
  let lastAcceptedRaw: GpsPoint | null = null;
  let lastSpeed = 0;
  let accSum = 0;
  let bestAcc = Infinity;

  for (let i = 0; i < rawPoints.length; i++) {
    const pt = rawPoints[i];
    const acc = Number.isFinite(pt.accuracy) && pt.accuracy > 0 ? pt.accuracy : 10;
    accSum += acc;
    if (acc < bestAcc) bestAcc = acc;

    if (config.preset === 'raw') {
      const cleanPt: GpsPoint = { ...pt, accuracy: acc, isOutlier: false };
      rawTagged.push(cleanPt);
      eleSmoother.push(cleanPt.ele);
      filtered.push({ ...cleanPt });
      continue;
    }

    // 1. Accuracy gate (always accept very first point if nothing else exists and i === 0 & acc < 60)
    if (acc > config.maxAccuracyM && !(filtered.length === 0 && acc <= 60)) {
      rejectedOutliers++;
      rawTagged.push({ ...pt, accuracy: acc, isOutlier: true, outlierReason: 'accuracy' });
      continue;
    }

    // 2. Speed & acceleration outlier gate
    if (lastAcceptedRaw) {
      const dt = Math.max(0.1, (pt.time - lastAcceptedRaw.time) / 1000);
      const jumpM = haversineDistanceM(lastAcceptedRaw, pt);
      const instSpeed = jumpM / dt;

      if (instSpeed > config.maxSpeedMs) {
        rejectedOutliers++;
        rawTagged.push({ ...pt, accuracy: acc, isOutlier: true, outlierReason: 'speed' });
        continue;
      }

      const accel = Math.abs(instSpeed - lastSpeed) / dt;
      if (dt < 4 && accel > 6.5 && jumpM > 14) {
        rejectedOutliers++;
        rawTagged.push({ ...pt, accuracy: acc, isOutlier: true, outlierReason: 'accel' });
        continue;
      }
      lastSpeed = instSpeed;
    }

    // 3. Kalman smooth
    const smoothed = kalman.process({ ...pt, accuracy: acc });
    const smoothEle = eleSmoother.push(pt.ele);

    // 4. Stationary drift gate
    const prevFiltered = filtered[filtered.length - 1];
    if (prevFiltered) {
      const movedM = haversineDistanceM(prevFiltered, smoothed);
      const effectiveMinMove = Math.min(8, Math.max(config.minMoveM, acc * 0.16));
      if (movedM < effectiveMinMove && i < rawPoints.length - 1) {
        stationaryFiltered++;
        rawTagged.push({ ...pt, accuracy: acc, isOutlier: true, outlierReason: 'stationary' });
        lastAcceptedRaw = pt;
        continue;
      }
    }

    const heading = prevFiltered
      ? bearingDeg(prevFiltered, smoothed)
      : pt.heading ?? 0;

    rawTagged.push({ ...pt, accuracy: acc, isOutlier: false });
    filtered.push({
      lat: smoothed.lat,
      lon: smoothed.lon,
      ele: Number(smoothEle.toFixed(1)),
      time: pt.time,
      accuracy: Math.max(1.5, Number((acc * 0.62).toFixed(1))), // effective post-filter uncertainty
      speed: Number(smoothed.speed.toFixed(2)),
      heading: Math.round(heading),
    });
    lastAcceptedRaw = pt;
  }

  const rawDistanceM = totalTrackDistanceM(rawPoints);
  const filteredDistanceM = totalTrackDistanceM(filtered);
  const driftRemovedM = Math.max(0, rawDistanceM - filteredDistanceM);
  const driftRemovedPct = rawDistanceM > 0 ? Math.min(99, (driftRemovedM / rawDistanceM) * 100) : 0;
  const avgAccuracyM = rawPoints.length > 0 ? accSum / rawPoints.length : 0;

  // Confidence score (0-100) rewarding low avg accuracy & clean signal ratio
  const accPenalty = Math.min(45, Math.max(0, (avgAccuracyM - 4) * 1.9));
  const outlierRatio = rawPoints.length > 0 ? rejectedOutliers / rawPoints.length : 0;
  const outlierPenalty = Math.min(25, outlierRatio * 60);
  const confidenceScore = rawPoints.length === 0 ? 0 : Math.round(Math.max(25, Math.min(99, 100 - accPenalty - outlierPenalty)));

  return {
    rawTagged,
    filtered,
    eleGainM: Math.round(eleSmoother.gainM),
    eleLossM: Math.round(eleSmoother.lossM),
    stats: {
      rawPoints: rawPoints.length,
      acceptedPoints: filtered.length,
      rejectedOutliers,
      stationaryFiltered,
      rawDistanceM,
      filteredDistanceM,
      driftRemovedM,
      driftRemovedPct,
      avgAccuracyM: Number(avgAccuracyM.toFixed(1)),
      bestAccuracyM: bestAcc === Infinity ? 0 : Number(bestAcc.toFixed(1)),
      confidenceScore,
    },
  };
}

export function calculateSplits(track: GpsPoint[], splitLengthM = 1000): RunSplit[] {
  if (track.length < 2) return [];
  const splits: RunSplit[] = [];
  let accumM = 0;
  let splitStartTime = track[0].time;
  let splitStartEle = track[0].ele;
  let splitGain = 0;
  let splitLoss = 0;
  let splitIdx = 1;

  for (let i = 1; i < track.length; i++) {
    const segM = haversineDistanceM(track[i - 1], track[i]);
    const eleDiff = track[i].ele - splitStartEle;
    if (eleDiff > 1.2) {
      splitGain += eleDiff;
      splitStartEle = track[i].ele;
    } else if (eleDiff < -1.2) {
      splitLoss += Math.abs(eleDiff);
      splitStartEle = track[i].ele;
    }

    accumM += segM;
    if (accumM >= splitLengthM) {
      const durationS = Math.max(1, (track[i].time - splitStartTime) / 1000);
      splits.push({
        index: splitIdx++,
        distanceM: accumM,
        durationS,
        paceSecPerKm: durationS / (accumM / 1000),
        eleGainM: Math.round(splitGain),
        eleLossM: Math.round(splitLoss),
      });
      accumM = 0;
      splitGain = 0;
      splitLoss = 0;
      splitStartTime = track[i].time;
    }
  }

  // Trailing partial split (> 80m)
  if (accumM > 80) {
    const durationS = Math.max(1, (track[track.length - 1].time - splitStartTime) / 1000);
    splits.push({
      index: splitIdx,
      distanceM: accumM,
      durationS,
      paceSecPerKm: durationS / (accumM / 1000),
      eleGainM: Math.round(splitGain),
      eleLossM: Math.round(splitLoss),
    });
  }

  return splits;
}

/**
 * Finds the fastest contiguous segment covering targetM meters inside a track.
 */
export function fastestSegmentSeconds(track: GpsPoint[], targetM: number): number | null {
  if (track.length < 2) return null;
  const cumDist: number[] = [0];
  for (let i = 1; i < track.length; i++) {
    cumDist.push(cumDist[i - 1] + haversineDistanceM(track[i - 1], track[i]));
  }
  const total = cumDist[cumDist.length - 1];
  if (total < targetM) return null;

  let best = Infinity;
  let right = 0;
  for (let left = 0; left < track.length; left++) {
    while (right < track.length && cumDist[right] - cumDist[left] < targetM) {
      right++;
    }
    if (right >= track.length) break;
    const d = cumDist[right] - cumDist[left];
    const dt = (track[right].time - track[left].time) / 1000;
    const scaled = dt * (targetM / d);
    if (scaled > 10 && scaled < best) best = scaled;
  }
  return best === Infinity ? null : best;
}

export function computePersonalRecords(runs: RunRecord[]): PersonalRecords {
  let fastest1kSec: number | null = null;
  let fastest5kSec: number | null = null;
  let fastest10kSec: number | null = null;
  let longestRunM: number | null = null;
  let highestGainM: number | null = null;
  let bestAvgPaceSecPerKm: number | null = null;

  for (const run of runs) {
    if (longestRunM === null || run.distanceM > longestRunM) longestRunM = run.distanceM;
    if (highestGainM === null || run.eleGainM > highestGainM) highestGainM = run.eleGainM;
    if (run.distanceM >= 500 && run.avgPaceSecPerKm > 120) {
      if (bestAvgPaceSecPerKm === null || run.avgPaceSecPerKm < bestAvgPaceSecPerKm) {
        bestAvgPaceSecPerKm = run.avgPaceSecPerKm;
      }
    }

    const s1k = fastestSegmentSeconds(run.filteredTrack, 1000);
    if (s1k !== null && (fastest1kSec === null || s1k < fastest1kSec)) fastest1kSec = s1k;

    const s5k = fastestSegmentSeconds(run.filteredTrack, 5000);
    if (s5k !== null && (fastest5kSec === null || s5k < fastest5kSec)) fastest5kSec = s5k;

    const s10k = fastestSegmentSeconds(run.filteredTrack, 10000);
    if (s10k !== null && (fastest10kSec === null || s10k < fastest10kSec)) fastest10kSec = s10k;
  }

  return {
    fastest1kSec,
    fastest5kSec,
    fastest10kSec,
    longestRunM,
    highestGainM,
    bestAvgPaceSecPerKm,
  };
}

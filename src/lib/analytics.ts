import type { PaceZoneBreakdown, RunRecord, UnitSystem } from '../types';
import {
  distanceUnitLabel,
  elevationUnitLabel,
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
  paceUnitLabel,
} from './format';
import { haversineDistanceM } from './gps-filter';

export interface RunBadge {
  id: string;
  title: string;
  subtitle: string;
  tone: 'volt' | 'emerald' | 'primary' | 'sky';
}

export interface RunInsights {
  zones: PaceZoneBreakdown[];
  maxSpeedMs: number;
  avgGradePct: number;
  effortScore: number;
  consistencyPct: number;
  badges: RunBadge[];
}

export function computeRunInsights(run: RunRecord, allRuns: RunRecord[] = []): RunInsights {
  const track = run.filteredTrack;
  const zoneBuckets = { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };
  let maxSpeedMs = 0;

  const isRide = run.activityType === 'ride';
  const maxCeiling = isRide ? 28.0 : 12.0;

  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1];
    const b = track[i];
    const dt = Math.max(0.2, Math.min(20, (b.time - a.time) / 1000));
    const d = haversineDistanceM(a, b);
    const speedMs =
      typeof b.speed === 'number' && Number.isFinite(b.speed) && b.speed > 0 && b.speed < maxCeiling
        ? b.speed
        : Math.min(maxCeiling, d / dt);
    if (speedMs > maxSpeedMs && speedMs < maxCeiling) maxSpeedMs = speedMs;

    if (isRide) {
      const kmh = speedMs * 3.6;
      if (kmh < 16) zoneBuckets.z1 += dt;
      else if (kmh < 22) zoneBuckets.z2 += dt;
      else if (kmh < 28) zoneBuckets.z3 += dt;
      else if (kmh < 35) zoneBuckets.z4 += dt;
      else zoneBuckets.z5 += dt;
    } else {
      const pace = speedMs > 0.5 ? 1000 / speedMs : 999;
      if (pace >= 420) zoneBuckets.z1 += dt;
      else if (pace >= 345) zoneBuckets.z2 += dt;
      else if (pace >= 295) zoneBuckets.z3 += dt;
      else if (pace >= 250) zoneBuckets.z4 += dt;
      else zoneBuckets.z5 += dt;
    }
  }

  const totalZ = Math.max(
    1,
    zoneBuckets.z1 + zoneBuckets.z2 + zoneBuckets.z3 + zoneBuckets.z4 + zoneBuckets.z5
  );

  const zones: PaceZoneBreakdown[] = isRide
    ? [
        { id: 'z1', label: 'Z1 Cruise', range: '<16 km/h', color: '#64748b', seconds: Math.round(zoneBuckets.z1), pct: Math.round((zoneBuckets.z1 / totalZ) * 100) },
        { id: 'z2', label: 'Z2 Endurance', range: '16–22', color: '#38bdf8', seconds: Math.round(zoneBuckets.z2), pct: Math.round((zoneBuckets.z2 / totalZ) * 100) },
        { id: 'z3', label: 'Z3 Tempo', range: '22–28', color: '#00e58f', seconds: Math.round(zoneBuckets.z3), pct: Math.round((zoneBuckets.z3 / totalZ) * 100) },
        { id: 'z4', label: 'Z4 Threshold', range: '28–35', color: '#ffb020', seconds: Math.round(zoneBuckets.z4), pct: Math.round((zoneBuckets.z4 / totalZ) * 100) },
        { id: 'z5', label: 'Z5 Attack', range: '35+ km/h', color: '#ff4500', seconds: Math.round(zoneBuckets.z5), pct: Math.round((zoneBuckets.z5 / totalZ) * 100) },
      ]
    : [
        { id: 'z1', label: 'Z1 Recovery', range: '7:00+', color: '#64748b', seconds: Math.round(zoneBuckets.z1), pct: Math.round((zoneBuckets.z1 / totalZ) * 100) },
        { id: 'z2', label: 'Z2 Aerobic', range: '5:45–7:00', color: '#38bdf8', seconds: Math.round(zoneBuckets.z2), pct: Math.round((zoneBuckets.z2 / totalZ) * 100) },
        { id: 'z3', label: 'Z3 Tempo', range: '4:55–5:45', color: '#00e58f', seconds: Math.round(zoneBuckets.z3), pct: Math.round((zoneBuckets.z3 / totalZ) * 100) },
        { id: 'z4', label: 'Z4 Threshold', range: '4:10–4:55', color: '#ffb020', seconds: Math.round(zoneBuckets.z4), pct: Math.round((zoneBuckets.z4 / totalZ) * 100) },
        { id: 'z5', label: 'Z5 Sprint', range: '<4:10', color: '#ff4500', seconds: Math.round(zoneBuckets.z5), pct: Math.round((zoneBuckets.z5 / totalZ) * 100) },
      ];

  // Split consistency (lower CV => higher % score)
  let consistencyPct = 92;
  if (run.splits.length >= 2) {
    const paces = run.splits.map((s) => s.paceSecPerKm).filter((p) => p > 100 && p < 1200);
    if (paces.length >= 2) {
      const mean = paces.reduce((s, p) => s + p, 0) / paces.length;
      const variance = paces.reduce((s, p) => s + (p - mean) ** 2, 0) / paces.length;
      const cv = Math.sqrt(variance) / mean;
      consistencyPct = Math.round(Math.max(40, Math.min(99, (1 - cv * 2.2) * 100)));
    }
  }

  const avgGradePct = run.distanceM > 50 ? Number((((run.eleGainM) / run.distanceM) * 100).toFixed(1)) : 0;

  // Effort score blends duration, intensity (zone weight), and elevation climb
  const intensityFactor =
    (zoneBuckets.z1 * 0.6 +
      zoneBuckets.z2 * 1.0 +
      zoneBuckets.z3 * 1.4 +
      zoneBuckets.z4 * 1.9 +
      zoneBuckets.z5 * 2.4) /
    totalZ;
  const effortScore = Math.max(
    1,
    Math.round((run.durationS / 60) * intensityFactor * 1.45 + run.eleGainM * 0.08)
  );

  // Unlock Strava-style achievements
  const badges: RunBadge[] = [];
  const otherRuns = allRuns.filter((r) => r.id !== run.id);
  const prevLongest = otherRuns.reduce((m, r) => Math.max(m, r.distanceM), 0);
  const prevBestGain = otherRuns.reduce((m, r) => Math.max(m, r.eleGainM), 0);

  if (run.distanceM > prevLongest && run.distanceM >= 1000) {
    badges.push({ id: 'longest', title: 'LONGEST RUN', subtitle: 'New personal distance record', tone: 'volt' });
  }
  if (run.distanceM >= 10000) {
    badges.push({ id: '10k', title: '10K CLUB', subtitle: 'Double-digit solo effort', tone: 'volt' });
  } else if (run.distanceM >= 5000) {
    badges.push({ id: '5k', title: '5K FINISHER', subtitle: 'Full 5 km locked in', tone: 'emerald' });
  }
  if (run.avgPaceSecPerKm > 120 && run.avgPaceSecPerKm <= 300 && run.distanceM >= 1000) {
    badges.push({ id: 'sub5', title: 'SUB-5:00 PACE', subtitle: 'Sharp tempo engine', tone: 'primary' });
  }
  if (run.eleGainM >= 100 || (run.eleGainM > prevBestGain && run.eleGainM >= 40)) {
    badges.push({ id: 'climb', title: 'CLIMB BEAST', subtitle: `+${run.eleGainM}m vertical gain`, tone: 'sky' });
  }
  if (run.accuracyStats.confidenceScore >= 85) {
    badges.push({ id: 'gps', title: 'CLEAN LOCK', subtitle: `${run.accuracyStats.confidenceScore}% Kalman accuracy`, tone: 'emerald' });
  }
  if (consistencyPct >= 88 && run.splits.length >= 2) {
    badges.push({ id: 'even', title: 'EVEN SPLITS', subtitle: `${consistencyPct}% pacing discipline`, tone: 'sky' });
  }

  return {
    zones,
    maxSpeedMs,
    avgGradePct,
    effortScore,
    consistencyPct,
    badges,
  };
}

/**
 * Generates a high-resolution 1080×1920 Strava-style PNG story poster right on canvas
 * for one-tap sharing on Instagram Stories / WhatsApp / saving locally.
 */
export async function renderShareStoryPng(
  run: RunRecord,
  units: UnitSystem,
  insights: RunInsights
): Promise<Blob | null> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Obsidian carbon gradient base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#07080b');
  bg.addColorStop(0.55, '#0c0f15');
  bg.addColorStop(1, '#060709');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle glow accents
  const g1 = ctx.createRadialGradient(840, 280, 40, 840, 280, 520);
  g1.addColorStop(0, 'rgba(255,69,0,0.28)');
  g1.addColorStop(1, 'transparent');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(220, 1520, 40, 220, 1520, 480);
  g2.addColorStop(0, 'rgba(0,229,143,0.16)');
  g2.addColorStop(1, 'transparent');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(243,240,232,0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 90) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Brand Header
  ctx.fillStyle = '#ff4500';
  ctx.font = '700 28px monospace';
  ctx.fillText('STRIDE // SOLO', 88, 128);
  ctx.fillStyle = 'rgba(243,240,232,0.55)';
  ctx.font = '500 26px monospace';
  ctx.fillText(new Date(run.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' }).toUpperCase(), 88, 170);

  // Run Title
  ctx.fillStyle = '#f3f0e8';
  ctx.font = 'italic 900 84px sans-serif';
  ctx.fillText(run.name.toUpperCase().slice(0, 22), 88, 286);

  // Route graphic box
  const boxX = 88;
  const boxY = 360;
  const boxW = w - 176;
  const boxH = 680;
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.strokeStyle = 'rgba(243,240,232,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 40);
  ctx.fill();
  ctx.stroke();

  if (run.filteredTrack.length >= 2) {
    const pts = run.filteredTrack;
    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    for (const p of pts) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }
    const latSpan = Math.max(0.0002, maxLat - minLat);
    const lonSpan = Math.max(0.0002, maxLon - minLon);
    const pad = 90;
    const scale = Math.min((boxW - pad * 2) / lonSpan, (boxH - pad * 2) / latSpan);
    const ox = boxX + (boxW - lonSpan * scale) / 2;
    const oy = boxY + (boxH - latSpan * scale) / 2;

    const toXY = (lat: number, lon: number): [number, number] => [
      ox + (lon - minLon) * scale,
      boxY + boxH - (oy - boxY + (lat - minLat) * scale),
    ];

    // Glow stroke
    ctx.strokeStyle = 'rgba(255,69,0,0.35)';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = toXY(p.lat, p.lon);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Gradient core stroke
    const lineGrad = ctx.createLinearGradient(boxX, boxY + boxH, boxX + boxW, boxY);
    lineGrad.addColorStop(0, '#00e58f');
    lineGrad.addColorStop(0.5, '#ff4500');
    lineGrad.addColorStop(1, '#c8ff00');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 12;
    ctx.stroke();

    const [sx, sy] = toXY(pts[0].lat, pts[0].lon);
    const [ex, ey] = toXY(pts[pts.length - 1].lat, pts[pts.length - 1].lon);
    ctx.fillStyle = '#00e58f';
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4500';
    ctx.strokeStyle = '#f3f0e8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(ex, ey, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Monumental Distance
  ctx.fillStyle = 'rgba(243,240,232,0.5)';
  ctx.font = '600 26px monospace';
  ctx.fillText(`DISTANCE (${distanceUnitLabel(units).toUpperCase()})`, 88, 1140);
  ctx.fillStyle = '#ff4500';
  ctx.font = 'italic 900 186px sans-serif';
  ctx.fillText(formatDistance(run.distanceM, units), 88, 1300);

  // Secondary Metrics Row
  const metrics = [
    { label: `AVG PACE (${paceUnitLabel(units).toUpperCase()})`, val: formatPace(run.avgPaceSecPerKm, units) },
    { label: 'MOVING TIME', val: formatDuration(run.durationS) },
    { label: `CLIMB (${elevationUnitLabel(units).toUpperCase()})`, val: `+${formatElevation(run.eleGainM, units)}` },
  ];
  metrics.forEach((m, i) => {
    const mx = 88 + i * 318;
    ctx.fillStyle = 'rgba(243,240,232,0.48)';
    ctx.font = '600 22px monospace';
    ctx.fillText(m.label, mx, 1410);
    ctx.fillStyle = '#f3f0e8';
    ctx.font = 'italic 900 72px sans-serif';
    ctx.fillText(m.val, mx, 1485);
  });

  // Pace Zone Bar
  ctx.fillStyle = 'rgba(243,240,232,0.48)';
  ctx.font = '600 22px monospace';
  ctx.fillText('PACE ZONE DISTRIBUTION', 88, 1590);
  let barX = 88;
  const barW = w - 176;
  const barY = 1614;
  insights.zones.forEach((z) => {
    if (z.pct <= 0) return;
    const segW = Math.max(8, (z.pct / 100) * barW);
    ctx.fillStyle = z.color;
    ctx.fillRect(barX, barY, segW - 4, 24);
    barX += segW;
  });

  // Footer
  ctx.fillStyle = '#00e58f';
  ctx.font = '700 24px monospace';
  ctx.fillText(`GPS LOCK ${run.accuracyStats.confidenceScore}% · EFFORT ${insights.effortScore}`, 88, 1730);
  ctx.fillStyle = 'rgba(243,240,232,0.4)';
  ctx.font = '600 24px monospace';
  ctx.fillText('stride.shri.org.in', 88, 1820);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

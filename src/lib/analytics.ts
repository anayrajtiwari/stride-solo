import type { PaceZoneBreakdown, RunRecord, UnitSystem } from '../types';
import {
  distanceUnitLabel,
  elevationUnitLabel,
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
  formatSpeed,
  paceUnitLabel,
  speedUnitLabel,
} from './format';
import { haversineDistanceM, simplifyTrack } from './gps-filter';

export type StoryTemplateId = 'obsidian' | 'clear' | 'corner' | 'sand' | 'split';

export interface StoryTemplateMeta {
  id: StoryTemplateId;
  name: string;
  tag: string;
  isTransparent: boolean;
  swatch: string;
}

export const STORY_TEMPLATES: StoryTemplateMeta[] = [
  { id: 'obsidian', name: 'Obsidian', tag: 'Dark', isTransparent: false, swatch: 'linear-gradient(135deg,#090a0d,#1c1f26)' },
  { id: 'clear', name: 'Clear', tag: 'Overlay', isTransparent: true, swatch: 'repeating-conic-gradient(#3a3d45 0% 25%,#1b1d22 0% 50%) 50%/10px 10px' },
  { id: 'corner', name: 'Corner', tag: 'Reel', isTransparent: true, swatch: 'linear-gradient(135deg,#191c22 0%,#f24b1d 100%)' },
  { id: 'sand', name: 'Sand', tag: 'Print', isTransparent: false, swatch: 'linear-gradient(135deg,#f3f1eb,#e2ded4)' },
  { id: 'split', name: 'Split', tag: 'Poster', isTransparent: false, swatch: 'linear-gradient(180deg,#12141a 50%,#f24b1d 50%)' },
];

export interface RunBadge {
  id: string;
  title: string;
  subtitle: string;
  tone: 'accent' | 'neutral';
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

  // Refined restrained monochromatic-to-coral ramp (no rainbow slop)
  const zones: PaceZoneBreakdown[] = isRide
    ? [
        { id: 'z1', label: 'Easy', range: '<16 km/h', color: '#475060', seconds: Math.round(zoneBuckets.z1), pct: Math.round((zoneBuckets.z1 / totalZ) * 100) },
        { id: 'z2', label: 'Endurance', range: '16–22', color: '#6b7588', seconds: Math.round(zoneBuckets.z2), pct: Math.round((zoneBuckets.z2 / totalZ) * 100) },
        { id: 'z3', label: 'Tempo', range: '22–28', color: '#c4c9d4', seconds: Math.round(zoneBuckets.z3), pct: Math.round((zoneBuckets.z3 / totalZ) * 100) },
        { id: 'z4', label: 'Threshold', range: '28–35', color: '#f08262', seconds: Math.round(zoneBuckets.z4), pct: Math.round((zoneBuckets.z4 / totalZ) * 100) },
        { id: 'z5', label: 'Max', range: '35+ km/h', color: '#f24b1d', seconds: Math.round(zoneBuckets.z5), pct: Math.round((zoneBuckets.z5 / totalZ) * 100) },
      ]
    : [
        { id: 'z1', label: 'Recovery', range: '7:00+', color: '#475060', seconds: Math.round(zoneBuckets.z1), pct: Math.round((zoneBuckets.z1 / totalZ) * 100) },
        { id: 'z2', label: 'Easy', range: '5:45–7:00', color: '#6b7588', seconds: Math.round(zoneBuckets.z2), pct: Math.round((zoneBuckets.z2 / totalZ) * 100) },
        { id: 'z3', label: 'Tempo', range: '4:55–5:45', color: '#c4c9d4', seconds: Math.round(zoneBuckets.z3), pct: Math.round((zoneBuckets.z3 / totalZ) * 100) },
        { id: 'z4', label: 'Threshold', range: '4:10–4:55', color: '#f08262', seconds: Math.round(zoneBuckets.z4), pct: Math.round((zoneBuckets.z4 / totalZ) * 100) },
        { id: 'z5', label: 'Fast', range: '<4:10', color: '#f24b1d', seconds: Math.round(zoneBuckets.z5), pct: Math.round((zoneBuckets.z5 / totalZ) * 100) },
      ];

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

  const avgGradePct = run.distanceM > 50 ? Number(((run.eleGainM / run.distanceM) * 100).toFixed(1)) : 0;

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

  const badges: RunBadge[] = [];
  const otherRuns = allRuns.filter((r) => r.id !== run.id);
  const prevLongest = otherRuns.reduce((m, r) => Math.max(m, r.distanceM), 0);
  const prevBestGain = otherRuns.reduce((m, r) => Math.max(m, r.eleGainM), 0);

  if (run.distanceM > prevLongest && run.distanceM >= 1000) {
    badges.push({ id: 'longest', title: 'Longest yet', subtitle: 'New personal distance', tone: 'accent' });
  }
  if (run.distanceM >= 10000) {
    badges.push({ id: '10k', title: isRide ? '10 km ride' : '10 km', subtitle: 'Double-digit distance', tone: 'neutral' });
  } else if (run.distanceM >= 5000) {
    badges.push({ id: '5k', title: isRide ? '5 km ride' : '5 km', subtitle: 'Solid distance', tone: 'neutral' });
  }
  if (!isRide && run.avgPaceSecPerKm > 120 && run.avgPaceSecPerKm <= 300 && run.distanceM >= 1000) {
    badges.push({ id: 'sub5', title: 'Sub-5:00 pace', subtitle: 'Fast average pace', tone: 'accent' });
  }
  if (isRide && maxSpeedMs * 3.6 >= 32) {
    badges.push({ id: 'fast-ride', title: '32+ km/h peak', subtitle: 'High top speed', tone: 'accent' });
  }
  if (run.eleGainM >= 100 || (run.eleGainM > prevBestGain && run.eleGainM >= 40)) {
    badges.push({ id: 'climb', title: `+${run.eleGainM}m climb`, subtitle: 'Notable elevation', tone: 'neutral' });
  }
  if (consistencyPct >= 88 && run.splits.length >= 2) {
    badges.push({ id: 'even', title: 'Even pacing', subtitle: `${consistencyPct}% split consistency`, tone: 'neutral' });
  }

  return { zones, maxSpeedMs, avgGradePct, effortScore, consistencyPct, badges };
}

function projectTrackToBox(
  pts: RunRecord['filteredTrack'],
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  pad: number
): [number, number][] {
  if (pts.length === 0) return [];
  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const p of pts) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }
  const latSpan = Math.max(0.0002, maxLat - minLat);
  const lonSpan = Math.max(0.0002, maxLon - minLon);
  const scale = Math.min((boxW - pad * 2) / lonSpan, (boxH - pad * 2) / latSpan);
  const ox = boxX + (boxW - lonSpan * scale) / 2;
  const oy = boxY + (boxH - latSpan * scale) / 2;
  return pts.map((p) => [
    ox + (p.lon - minLon) * scale,
    boxY + boxH - (oy - boxY + (p.lat - minLat) * scale),
  ]);
}

function strokeRoutePath(
  ctx: CanvasRenderingContext2D,
  xy: [number, number][],
  strokeStyle: string | CanvasGradient,
  lineWidth: number,
  softShadow?: string
) {
  if (xy.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (softShadow) {
    ctx.shadowColor = softShadow;
    ctx.shadowBlur = 24;
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  xy.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

function formatDateEditorial(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * 5 museum-grade, restrained 1080×1920 editorial stats templates.
 * Zero fake slash headers, zero neon clutter, zero "GPS LOCK %" bragging badges.
 */
export function drawStoryTemplate(
  canvas: HTMLCanvasElement,
  run: RunRecord,
  units: UnitSystem,
  insights: RunInsights,
  template: StoryTemplateId
): void {
  const w = 1080;
  const h = 1920;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  const simplePts = simplifyTrack(run.filteredTrack, 2.5);
  const isRide = run.activityType === 'ride';
  const avgSpeedMs = run.durationS > 0 ? run.distanceM / run.durationS : 0;
  const secondaryVal = isRide ? formatSpeed(avgSpeedMs, units) : formatPace(run.avgPaceSecPerKm, units);
  const secondaryLbl = isRide ? `Avg ${speedUnitLabel(units)}` : `Pace ${paceUnitLabel(units)}`;
  const distStr = formatDistance(run.distanceM, units);
  const distUnit = distanceUnitLabel(units);
  const timeStr = formatDuration(run.durationS);
  const climbStr = `+${formatElevation(run.eleGainM, units)}${elevationUnitLabel(units)}`;
  const dateStr = formatDateEditorial(run.createdAt);
  const kindLabel = isRide ? 'Ride' : 'Run';

  // 1) CLEAR (True Alpha PNG — pure white editorial typography + route)
  if (template === 'clear') {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.62)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 6;

    const xy = projectTrackToBox(simplePts, 150, 290, w - 300, 560, 24);
    strokeRoutePath(ctx, xy, '#ffffff', 10, 'rgba(0,0,0,0.45)');

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '500 28px Inter, -apple-system, sans-serif';
    ctx.fillText(`${kindLabel}  ·  ${dateStr}`, w / 2, 990);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 212px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(`${distStr}`, w / 2, 1200);

    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '500 32px Inter, -apple-system, sans-serif';
    ctx.fillText(distUnit, w / 2, 1258);

    // Subtle divider
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(w / 2 - 120, 1316, 240, 2);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 66px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(`${secondaryVal}    ${timeStr}    ${climbStr}`, w / 2, 1412);

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 24px Inter, -apple-system, sans-serif';
    ctx.fillText(`${secondaryLbl}   ·   Time   ·   Elevation`, w / 2, 1460);

    ctx.textAlign = 'left';
    ctx.restore();
    return;
  }

  // 2) CORNER (Compact frosted Reel sticker, transparent outer canvas)
  if (template === 'corner') {
    const px = 68;
    const py = 1320;
    const pw = 620;
    const ph = 420;
    ctx.save();
    ctx.fillStyle = 'rgba(10,12,16,0.76)';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 38);
    ctx.fill();
    ctx.stroke();

    const xy = projectTrackToBox(simplePts, px + 40, py + 42, 200, 175, 10);
    strokeRoutePath(ctx, xy, '#f24b1d', 7);

    ctx.fillStyle = 'rgba(244,244,242,0.58)';
    ctx.font = '500 24px Inter, sans-serif';
    ctx.fillText(`${kindLabel} · ${dateStr}`, px + 266, py + 94);

    ctx.fillStyle = '#f4f4f2';
    ctx.font = '700 98px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(`${distStr}`, px + 266, py + 188);
    const cornerDistW = ctx.measureText(distStr).width;

    ctx.fillStyle = 'rgba(244,244,242,0.6)';
    ctx.font = '500 26px Inter, sans-serif';
    ctx.fillText(distUnit, px + 266 + cornerDistW + 12, py + 188);

    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(px + 40, py + 252, pw - 80, 1.5);

    ctx.fillStyle = 'rgba(244,244,242,0.55)';
    ctx.font = '500 22px Inter, sans-serif';
    ctx.fillText(secondaryLbl, px + 42, py + 306);
    ctx.fillText('Time', px + 256, py + 306);
    ctx.fillText('Climb', px + 446, py + 306);

    ctx.fillStyle = '#f4f4f2';
    ctx.font = '600 46px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(secondaryVal, px + 42, py + 364);
    ctx.fillText(timeStr, px + 256, py + 364);
    ctx.fillText(climbStr, px + 446, py + 364);
    ctx.restore();
    return;
  }

  // 3) SAND (Warm editorial museum paper)
  if (template === 'sand') {
    ctx.fillStyle = '#f3f1eb';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#686661';
    ctx.font = '500 26px Inter, sans-serif';
    ctx.fillText(`${kindLabel}  ·  ${dateStr}`, 96, 138);

    ctx.fillStyle = '#111214';
    ctx.font = '600 62px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(run.name.slice(0, 26), 96, 222);

    // Subtle hairline under header
    ctx.fillStyle = 'rgba(17,18,20,0.1)';
    ctx.fillRect(96, 272, w - 192, 2);

    const xy = projectTrackToBox(simplePts, 96, 330, w - 192, 740, 64);
    strokeRoutePath(ctx, xy, '#f24b1d', 10);

    if (xy.length >= 2) {
      ctx.fillStyle = '#111214';
      ctx.beginPath(); ctx.arc(xy[0][0], xy[0][1], 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f24b1d';
      ctx.beginPath(); ctx.arc(xy[xy.length - 1][0], xy[xy.length - 1][1], 12, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = 'rgba(17,18,20,0.1)';
    ctx.fillRect(96, 1136, w - 192, 2);

    ctx.fillStyle = '#686661';
    ctx.font = '500 26px Inter, sans-serif';
    ctx.fillText('Distance', 96, 1212);

    ctx.fillStyle = '#111214';
    ctx.font = '700 186px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(distStr, 96, 1386);
    const sandDistW = ctx.measureText(distStr).width;
    ctx.fillStyle = '#686661';
    ctx.font = '500 44px Inter, sans-serif';
    ctx.fillText(distUnit, 96 + sandDistW + 20, 1386);

    [
      { lbl: secondaryLbl, val: secondaryVal },
      { lbl: 'Time', val: timeStr },
      { lbl: 'Elevation', val: climbStr },
    ].forEach((m, i) => {
      const mx = 96 + i * 310;
      ctx.fillStyle = '#686661';
      ctx.font = '500 24px Inter, sans-serif';
      ctx.fillText(m.lbl, mx, 1510);
      ctx.fillStyle = '#111214';
      ctx.font = '600 62px "Space Grotesk", Inter, sans-serif';
      ctx.fillText(m.val, mx, 1586);
    });

    ctx.fillStyle = '#8b8880';
    ctx.font = '500 22px Inter, sans-serif';
    ctx.fillText('stride.shri.org.in', 96, 1806);
    return;
  }

  // 4) SPLIT (Full-height architectural two-tone poster)
  if (template === 'split') {
    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, w, 1080);
    ctx.fillStyle = '#f24b1d';
    ctx.fillRect(0, 1080, w, h - 1080);

    const xy = projectTrackToBox(simplePts, 96, 160, w - 192, 780, 60);
    strokeRoutePath(ctx, xy, '#f4f4f2', 11, 'rgba(255,255,255,0.22)');

    ctx.fillStyle = 'rgba(244,244,242,0.58)';
    ctx.font = '500 26px Inter, sans-serif';
    ctx.fillText(`${kindLabel}  ·  ${dateStr}`, 96, 114);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '500 28px Inter, sans-serif';
    ctx.fillText(run.name.slice(0, 26), 96, 1190);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 212px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(distStr, 96, 1396);
    const splitDistW = ctx.measureText(distStr).width;
    ctx.font = '500 48px Inter, sans-serif';
    ctx.fillText(distUnit, 96 + splitDistW + 20, 1396);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(96, 1468, w - 192, 2);

    [
      { lbl: secondaryLbl, val: secondaryVal },
      { lbl: 'Time', val: timeStr },
      { lbl: 'Climb', val: climbStr },
    ].forEach((m, i) => {
      const mx = 96 + i * 310;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '500 24px Inter, sans-serif';
      ctx.fillText(m.lbl, mx, 1554);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 66px "Space Grotesk", Inter, sans-serif';
      ctx.fillText(m.val, mx, 1632);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 24px Inter, sans-serif';
    ctx.fillText('stride.shri.org.in', 96, 1814);
    return;
  }

  // 5) DEFAULT: OBSIDIAN (Museum-grade velvet dark Apple/Strava aesthetic)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a0b0e');
  bg.addColorStop(1, '#050608');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle single warm ambient glow
  const glow = ctx.createRadialGradient(w * 0.5, 680, 40, w * 0.5, 680, 620);
  glow.addColorStop(0, 'rgba(242,75,29,0.12)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#8b919d';
  ctx.font = '500 26px Inter, sans-serif';
  ctx.fillText(`${kindLabel}  ·  ${dateStr}`, 96, 140);

  ctx.fillStyle = '#f4f4f2';
  ctx.font = '600 60px "Space Grotesk", Inter, sans-serif';
  ctx.fillText(run.name.slice(0, 26), 96, 222);

  // Route silhouette — clean floating trace, zero box border clutter
  const xy = projectTrackToBox(simplePts, 96, 300, w - 192, 740, 56);
  const rGrad = ctx.createLinearGradient(96, 1040, w - 96, 300);
  rGrad.addColorStop(0, '#f4f4f2');
  rGrad.addColorStop(1, '#f24b1d');
  strokeRoutePath(ctx, xy, rGrad, 10, 'rgba(242,75,29,0.28)');

  if (xy.length >= 2) {
    ctx.fillStyle = '#f4f4f2';
    ctx.beginPath(); ctx.arc(xy[0][0], xy[0][1], 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f24b1d';
    ctx.beginPath(); ctx.arc(xy[xy.length - 1][0], xy[xy.length - 1][1], 12, 0, Math.PI * 2); ctx.fill();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fillRect(96, 1126, w - 192, 1.5);

  ctx.fillStyle = '#8b919d';
  ctx.font = '500 26px Inter, sans-serif';
  ctx.fillText('Distance', 96, 1206);

  ctx.fillStyle = '#f4f4f2';
  ctx.font = '700 188px "Space Grotesk", Inter, sans-serif';
  ctx.fillText(distStr, 96, 1384);
  const obsDistW = ctx.measureText(distStr).width;
  ctx.fillStyle = '#8b919d';
  ctx.font = '500 44px Inter, sans-serif';
  ctx.fillText(distUnit, 96 + obsDistW + 18, 1384);

  [
    { lbl: secondaryLbl, val: secondaryVal },
    { lbl: 'Time', val: timeStr },
    { lbl: 'Elevation', val: climbStr },
  ].forEach((m, i) => {
    const mx = 96 + i * 310;
    ctx.fillStyle = '#8b919d';
    ctx.font = '500 24px Inter, sans-serif';
    ctx.fillText(m.lbl, mx, 1506);
    ctx.fillStyle = '#f4f4f2';
    ctx.font = '600 62px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(m.val, mx, 1582);
  });

  // Minimal effort zone bar
  let barX = 96;
  const barW = w - 192;
  insights.zones.forEach((z) => {
    if (z.pct <= 0) return;
    const sw = Math.max(6, (z.pct / 100) * barW);
    ctx.fillStyle = z.color;
    ctx.beginPath();
    ctx.roundRect(barX, 1666, Math.max(2, sw - 5), 10, 5);
    ctx.fill();
    barX += sw;
  });

  ctx.fillStyle = '#686e7a';
  ctx.font = '500 22px Inter, sans-serif';
  ctx.fillText(`Effort ${insights.effortScore}`, 96, 1788);
  ctx.textAlign = 'right';
  ctx.fillText('stride.shri.org.in', w - 96, 1788);
  ctx.textAlign = 'left';
}

export async function renderShareStoryPng(
  run: RunRecord,
  units: UnitSystem,
  insights: RunInsights,
  template: StoryTemplateId = 'obsidian'
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  drawStoryTemplate(canvas, run, units, insights, template);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/**
 * Cinema-clean 720×1280 9:16 replay video (.mp4 or .webm).
 * Smooth matte backdrop, glowing eased route trace, live ticking counters, and elevation silhouette.
 */
export async function exportReplayVideo(
  run: RunRecord,
  units: UnitSystem,
  insights: RunInsights,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const w = 720;
  const h = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  if (typeof MediaRecorder === 'undefined' || !('captureStream' in canvas)) {
    throw new Error('Video export is not supported in this browser.');
  }

  const mimeCandidates = [
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const ext: 'mp4' | 'webm' = chosenMime.includes('mp4') ? 'mp4' : 'webm';

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(
    stream,
    chosenMime ? { mimeType: chosenMime, videoBitsPerSecond: 4_000_000 } : undefined
  );

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const pts = run.filteredTrack;
  const xy = projectTrackToBox(pts, 64, 230, w - 128, 530, 32);
  const isRide = run.activityType === 'ride';

  const cumDist: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cumDist.push(cumDist[i - 1] + haversineDistanceM(pts[i - 1], pts[i]));
  }
  const eles = pts.map((p) => p.ele);
  const minEle = eles.length ? Math.min(...eles) : 0;
  const maxEle = eles.length ? Math.max(...eles) : 100;
  const eleSpan = Math.max(8, maxEle - minEle);

  const totalFrames = 210;
  const drawFrame = (frameIdx: number) => {
    const progress = Math.min(1, frameIdx / Math.max(1, totalFrames - 36));
    const eased = progress < 1 ? 1 - Math.pow(1 - progress, 1.45) : 1;
    const headIdx = Math.min(pts.length - 1, Math.floor(eased * Math.max(1, pts.length - 1)));

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a0b0e');
    bg.addColorStop(1, '#050608');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, 490, 24, w * 0.5, 490, 420);
    glow.addColorStop(0, 'rgba(242,75,29,0.12)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#8b919d';
    ctx.font = '500 18px Inter, sans-serif';
    ctx.fillText(`${isRide ? 'Ride' : 'Run'}  ·  ${formatDateEditorial(run.createdAt)}`, 64, 96);
    ctx.fillStyle = '#f4f4f2';
    ctx.font = '600 40px "Space Grotesk", Inter, sans-serif';
    ctx.fillText(run.name.slice(0, 24), 64, 152);

    // Ghost full path
    if (xy.length >= 2) {
      strokeRoutePath(ctx, xy, 'rgba(255,255,255,0.1)', 5);

      const drawn = xy.slice(0, headIdx + 1);
      if (drawn.length >= 2) {
        const g = ctx.createLinearGradient(64, 760, w - 64, 230);
        g.addColorStop(0, '#f4f4f2');
        g.addColorStop(1, '#f24b1d');
        strokeRoutePath(ctx, drawn, g, 7.5, 'rgba(242,75,29,0.38)');
      }

      const [hx, hy] = xy[headIdx];
      ctx.fillStyle = 'rgba(242,75,29,0.32)';
      ctx.beginPath(); ctx.arc(hx, hy, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f4f4f2';
      ctx.beginPath(); ctx.arc(hx, hy, 7.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(64, 800, w - 128, 1);

    const curDist = cumDist[headIdx] ?? 0;
    const curElapsed = run.durationS * eased;
    const curSpeedMs =
      pts[headIdx]?.speed && pts[headIdx].speed! > 0
        ? pts[headIdx].speed!
        : curElapsed > 0
        ? curDist / curElapsed
        : 0;
    const curPace = curSpeedMs > 0.5 ? 1000 / curSpeedMs : run.avgPaceSecPerKm;

    ctx.fillStyle = '#8b919d';
    ctx.font = '500 18px Inter, sans-serif';
    ctx.fillText('Distance', 64, 856);
    ctx.fillStyle = '#f4f4f2';
    ctx.font = '700 116px "Space Grotesk", Inter, sans-serif';
    const dStr = formatDistance(curDist, units);
    ctx.fillText(dStr, 64, 964);
    const dWidth = ctx.measureText(dStr).width;
    ctx.fillStyle = '#8b919d';
    ctx.font = '500 28px Inter, sans-serif';
    ctx.fillText(distanceUnitLabel(units), 64 + dWidth + 14, 964);

    [
      { lbl: isRide ? `Avg ${speedUnitLabel(units)}` : `Pace ${paceUnitLabel(units)}`, val: isRide ? formatSpeed(curSpeedMs, units) : formatPace(curPace, units) },
      { lbl: 'Time', val: formatDuration(curElapsed) },
      { lbl: 'Elevation', val: `${formatElevation(pts[headIdx]?.ele ?? 0, units)}${elevationUnitLabel(units)}` },
    ].forEach((c, i) => {
      const mx = 64 + i * 204;
      ctx.fillStyle = '#8b919d';
      ctx.font = '500 16px Inter, sans-serif';
      ctx.fillText(c.lbl, mx, 1026);
      ctx.fillStyle = '#f4f4f2';
      ctx.font = '600 42px "Space Grotesk", Inter, sans-serif';
      ctx.fillText(c.val, mx, 1074);
    });

    // Minimal elevation profile
    if (pts.length >= 2) {
      const ex = 64, ey = 1108, ew = w - 128, eh = 68;
      ctx.fillStyle = 'rgba(244,244,242,0.08)';
      ctx.beginPath();
      ctx.moveTo(ex, ey + eh);
      for (let i = 0; i <= headIdx; i++) {
        const px = ex + (i / (pts.length - 1)) * ew;
        const py = ey + eh - ((pts[i].ele - minEle) / eleSpan) * (eh - 8);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(ex + (headIdx / (pts.length - 1)) * ew, ey + eh);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(244,244,242,0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= headIdx; i++) {
        const px = ex + (i / (pts.length - 1)) * ew;
        const py = ey + eh - ((pts[i].ele - minEle) / eleSpan) * (eh - 8);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Whisper-thin progress line
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(64, 1200, w - 128, 3);
    ctx.fillStyle = '#f24b1d';
    ctx.fillRect(64, 1200, (w - 128) * eased, 3);

    ctx.fillStyle = '#686e7a';
    ctx.font = '500 16px Inter, sans-serif';
    ctx.fillText(`Effort ${insights.effortScore}`, 64, 1238);
    ctx.textAlign = 'right';
    ctx.fillText('stride.shri.org.in', w - 64, 1238);
    ctx.textAlign = 'left';
  };

  return await new Promise((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: chosenMime || 'video/webm' });
      resolve({ blob, ext });
    };
    recorder.onerror = () => reject(new Error('Failed to encode replay video.'));
    recorder.start();

    let frame = 0;
    const renderNext = () => {
      if (frame >= totalFrames) {
        recorder.stop();
        return;
      }
      drawFrame(frame);
      onProgress?.(Math.round((frame / (totalFrames - 1)) * 100));
      frame++;
      window.setTimeout(renderNext, 33);
    };
    renderNext();
  });
}

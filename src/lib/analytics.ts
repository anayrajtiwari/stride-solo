import type { PaceZoneBreakdown, RunRecord, UnitSystem } from '../types';
import {
  distanceUnitLabel,
  elevationUnitLabel,
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
  formatSpeed,
  paceToColor,
  paceUnitLabel,
  speedUnitLabel,
} from './format';
import { haversineDistanceM } from './gps-filter';

export type StoryTemplateId = 'carbon' | 'transparent' | 'neon' | 'minimal' | 'sticker';

export interface StoryTemplateMeta {
  id: StoryTemplateId;
  name: string;
  tag: string;
  isTransparent: boolean;
  swatch: string;
}

export const STORY_TEMPLATES: StoryTemplateMeta[] = [
  { id: 'carbon', name: 'Carbon', tag: 'POSTER', isTransparent: false, swatch: 'linear-gradient(135deg,#07080b,#ff4500)' },
  { id: 'transparent', name: 'Reel Alpha', tag: 'NO BG', isTransparent: true, swatch: 'repeating-conic-gradient(#3f3f46 0% 25%,#18181b 0% 50%) 50%/10px 10px' },
  { id: 'sticker', name: 'Sticker HUD', tag: 'CORNER', isTransparent: true, swatch: 'linear-gradient(135deg,#18181b 0%,#c8ff00 100%)' },
  { id: 'neon', name: 'Signal Grid', tag: 'CYBER', isTransparent: false, swatch: 'linear-gradient(135deg,#041016,#00e58f)' },
  { id: 'minimal', name: 'Editorial', tag: 'PAPER', isTransparent: false, swatch: 'linear-gradient(135deg,#f4f1ea,#ff4500)' },
];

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
    badges.push({ id: 'longest', title: 'LONGEST SESSION', subtitle: 'New personal distance record', tone: 'volt' });
  }
  if (run.distanceM >= 10000) {
    badges.push({ id: '10k', title: isRide ? '10K+ RIDE' : '10K CLUB', subtitle: 'Double-digit solo effort', tone: 'volt' });
  } else if (run.distanceM >= 5000) {
    badges.push({ id: '5k', title: isRide ? '5K+ RIDE' : '5K FINISHER', subtitle: 'Full 5 km locked in', tone: 'emerald' });
  }
  if (!isRide && run.avgPaceSecPerKm > 120 && run.avgPaceSecPerKm <= 300 && run.distanceM >= 1000) {
    badges.push({ id: 'sub5', title: 'SUB-5:00 PACE', subtitle: 'Sharp tempo engine', tone: 'primary' });
  }
  if (isRide && insightsMaxKmh(maxSpeedMs) >= 32) {
    badges.push({ id: 'fast-ride', title: '32+ KM/H MAX', subtitle: 'Strong cycling power', tone: 'primary' });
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

  return { zones, maxSpeedMs, avgGradePct, effortScore, consistencyPct, badges };
}

function insightsMaxKmh(ms: number): number {
  return ms * 3.6;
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

function strokeRoute(
  ctx: CanvasRenderingContext2D,
  xy: [number, number][],
  strokeStyle: string | CanvasGradient,
  glowColor: string | null,
  lineWidth: number
) {
  if (xy.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (glowColor) {
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = lineWidth * 2.4;
    ctx.beginPath();
    xy.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  xy.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
}

/**
 * Draws any of the 5 1080×1920 stats templates onto a canvas (supports live preview + PNG export!).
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
  const isRide = run.activityType === 'ride';
  const avgSpeedMs = run.durationS > 0 ? run.distanceM / run.durationS : 0;
  const secondaryVal = isRide ? formatSpeed(avgSpeedMs, units) : formatPace(run.avgPaceSecPerKm, units);
  const secondaryLbl = isRide ? `AVG ${speedUnitLabel(units).toUpperCase()}` : `AVG PACE (${paceUnitLabel(units).toUpperCase()})`;
  const distStr = formatDistance(run.distanceM, units);
  const distUnit = distanceUnitLabel(units).toUpperCase();
  const timeStr = formatDuration(run.durationS);
  const climbStr = `+${formatElevation(run.eleGainM, units)}${elevationUnitLabel(units)}`;

  // 1) TRANSPARENT STICKER CORNER HUD (for dropping over Reels/Shorts!)
  if (template === 'sticker') {
    const px = 72;
    const py = 1290;
    const pw = 660;
    const ph = 490;
    ctx.fillStyle = 'rgba(7,9,13,0.72)';
    ctx.strokeStyle = 'rgba(200,255,0,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 42);
    ctx.fill();
    ctx.stroke();

    const xy = projectTrackToBox(run.filteredTrack, px + 40, py + 34, 240, 210, 16);
    strokeRoute(ctx, xy, '#c8ff00', 'rgba(200,255,0,0.28)', 8);

    ctx.fillStyle = '#c8ff00';
    ctx.font = '700 22px monospace';
    ctx.fillText(isRide ? 'SOLO RIDE' : 'SOLO RUN', px + 310, py + 82);
    ctx.fillStyle = '#f3f0e8';
    ctx.font = 'italic 900 108px sans-serif';
    ctx.fillText(distStr, px + 310, py + 188);
    ctx.fillStyle = 'rgba(243,240,232,0.7)';
    ctx.font = '700 28px monospace';
    ctx.fillText(distUnit, px + 310, py + 230);

    ctx.fillStyle = 'rgba(243,240,232,0.55)';
    ctx.font = '600 20px monospace';
    ctx.fillText(secondaryLbl, px + 44, py + 324);
    ctx.fillText('TIME', px + 330, py + 324);

    ctx.fillStyle = '#f3f0e8';
    ctx.font = 'italic 900 66px sans-serif';
    ctx.fillText(secondaryVal, px + 44, py + 394);
    ctx.fillText(timeStr, px + 330, py + 394);

    ctx.fillStyle = 'rgba(243,240,232,0.5)';
    ctx.font = '600 20px monospace';
    ctx.fillText(`${climbStr}  ·  stride.shri.org.in`, px + 44, py + 450);
    return;
  }

  // 2) TRANSPARENT FULL REEL OVERLAY (alpha PNG, zero background box!)
  if (template === 'transparent') {
    ctx.shadowColor = 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = 22;

    const xy = projectTrackToBox(run.filteredTrack, 120, 260, w - 240, 620, 40);
    strokeRoute(ctx, xy, '#ffffff', 'rgba(255,69,0,0.45)', 12);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px monospace';
    ctx.fillText(`DISTANCE (${distUnit})`, w / 2, 1020);
    ctx.font = 'italic 900 210px sans-serif';
    ctx.fillText(distStr, w / 2, 1205);

    ctx.font = '700 26px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(`${secondaryLbl}   ·   TIME   ·   CLIMB`, w / 2, 1320);

    ctx.font = 'italic 900 84px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${secondaryVal}    ${timeStr}    ${climbStr}`, w / 2, 1418);

    ctx.font = '700 26px monospace';
    ctx.fillStyle = '#c8ff00';
    ctx.fillText(`STRIDE // SOLO · ${run.accuracyStats.confidenceScore}% GPS LOCK`, w / 2, 1560);
    ctx.textAlign = 'left';
    ctx.shadowBlur = 0;
    return;
  }

  // 3) EDITORIAL MINIMAL (Light Paper Poster)
  if (template === 'minimal') {
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(13,15,18,0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, w - 112, h - 112);

    ctx.fillStyle = '#ff4500';
    ctx.font = '700 26px monospace';
    ctx.fillText(`STRIDE // SOLO · ${isRide ? 'CYCLE' : 'RUN'}`, 96, 136);
    ctx.fillStyle = 'rgba(13,15,18,0.55)';
    ctx.font = '600 24px monospace';
    ctx.fillText(new Date(run.createdAt).toLocaleDateString(undefined, { dateStyle: 'long' }).toUpperCase(), 96, 178);

    ctx.fillStyle = '#0d0f12';
    ctx.font = 'italic 900 84px sans-serif';
    ctx.fillText(run.name.toUpperCase().slice(0, 22), 96, 294);

    const xy = projectTrackToBox(run.filteredTrack, 96, 370, w - 192, 660, 60);
    strokeRoute(ctx, xy, '#ff4500', 'rgba(255,69,0,0.16)', 13);

    ctx.fillStyle = 'rgba(13,15,18,0.45)';
    ctx.font = '700 24px monospace';
    ctx.fillText(`DISTANCE / ${distUnit}`, 96, 1140);
    ctx.fillStyle = '#0d0f12';
    ctx.font = 'italic 900 206px sans-serif';
    ctx.fillText(distStr, 96, 1320);

    ctx.fillStyle = '#0d0f12';
    ctx.fillRect(96, 1380, w - 192, 3);

    [
      { lbl: secondaryLbl, val: secondaryVal },
      { lbl: 'MOVING TIME', val: timeStr },
      { lbl: 'ELEVATION', val: climbStr },
    ].forEach((m, i) => {
      const mx = 96 + i * 308;
      ctx.fillStyle = 'rgba(13,15,18,0.5)';
      ctx.font = '700 22px monospace';
      ctx.fillText(m.lbl, mx, 1445);
      ctx.fillStyle = '#0d0f12';
      ctx.font = 'italic 900 68px sans-serif';
      ctx.fillText(m.val, mx, 1525);
    });

    ctx.fillStyle = '#ff4500';
    ctx.font = '700 24px monospace';
    ctx.fillText(`EFFORT ${insights.effortScore} · GPS ${run.accuracyStats.confidenceScore}%`, 96, 1740);
    ctx.fillStyle = 'rgba(13,15,18,0.48)';
    ctx.fillText('stride.shri.org.in', 96, 1800);
    return;
  }

  // 4) NEON SIGNAL GRID
  if (template === 'neon') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#030b10');
    bg.addColorStop(0.5, '#07141d');
    bg.addColorStop(1, '#02070a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(0,229,143,0.08)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= w; x += 68) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h; y += 68) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    ctx.fillStyle = '#00e58f';
    ctx.font = '700 26px monospace';
    ctx.fillText(`SYS // ${isRide ? 'CYCLE' : 'RUN'}_TELEMETRY`, 86, 126);
    ctx.fillStyle = '#f3f0e8';
    ctx.font = 'italic 900 78px sans-serif';
    ctx.fillText(run.name.toUpperCase().slice(0, 22), 86, 222);

    ctx.strokeStyle = 'rgba(0,229,143,0.38)';
    ctx.lineWidth = 3;
    ctx.strokeRect(86, 290, w - 172, 690);

    const xy = projectTrackToBox(run.filteredTrack, 100, 310, w - 200, 650, 56);
    const nGrad = ctx.createLinearGradient(86, 980, w - 86, 290);
    nGrad.addColorStop(0, '#38bdf8');
    nGrad.addColorStop(0.5, '#00e58f');
    nGrad.addColorStop(1, '#c8ff00');
    strokeRoute(ctx, xy, nGrad, 'rgba(0,229,143,0.35)', 12);

    const rows = [
      { lbl: `DISTANCE (${distUnit})`, val: distStr, col: '#c8ff00' },
      { lbl: secondaryLbl, val: secondaryVal, col: '#00e58f' },
      { lbl: 'MOVING TIME', val: timeStr, col: '#f3f0e8' },
      { lbl: 'CLIMB / EFFORT', val: `${climbStr} · ${insights.effortScore}`, col: '#38bdf8' },
    ];
    rows.forEach((r, idx) => {
      const y = 1120 + idx * 172;
      ctx.fillStyle = 'rgba(243,240,232,0.48)';
      ctx.font = '700 24px monospace';
      ctx.fillText(r.lbl, 86, y);
      ctx.fillStyle = r.col;
      ctx.font = 'italic 900 108px sans-serif';
      ctx.fillText(r.val, 86, y + 100);
    });

    ctx.fillStyle = 'rgba(0,229,143,0.6)';
    ctx.font = '600 22px monospace';
    ctx.fillText(`GPS LOCK ${run.accuracyStats.confidenceScore}%  ·  stride.shri.org.in`, 86, 1830);
    return;
  }

  // 5) DEFAULT: CARBON POSTER
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#07080b');
  bg.addColorStop(0.55, '#0c0f15');
  bg.addColorStop(1, '#060709');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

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

  ctx.strokeStyle = 'rgba(243,240,232,0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y <= h; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  ctx.fillStyle = '#ff4500';
  ctx.font = '700 28px monospace';
  ctx.fillText(`STRIDE // SOLO · ${isRide ? 'RIDE' : 'RUN'}`, 88, 128);
  ctx.fillStyle = 'rgba(243,240,232,0.55)';
  ctx.font = '500 26px monospace';
  ctx.fillText(new Date(run.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' }).toUpperCase(), 88, 170);

  ctx.fillStyle = '#f3f0e8';
  ctx.font = 'italic 900 84px sans-serif';
  ctx.fillText(run.name.toUpperCase().slice(0, 22), 88, 286);

  const boxX = 88, boxY = 360, boxW = w - 176, boxH = 680;
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.strokeStyle = 'rgba(243,240,232,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 40);
  ctx.fill();
  ctx.stroke();

  const xy = projectTrackToBox(run.filteredTrack, boxX, boxY, boxW, boxH, 86);
  const lineGrad = ctx.createLinearGradient(boxX, boxY + boxH, boxX + boxW, boxY);
  lineGrad.addColorStop(0, '#00e58f');
  lineGrad.addColorStop(0.5, '#ff4500');
  lineGrad.addColorStop(1, '#c8ff00');
  strokeRoute(ctx, xy, lineGrad, 'rgba(255,69,0,0.34)', 12);

  if (xy.length >= 2) {
    const [sx, sy] = xy[0];
    const [ex, ey] = xy[xy.length - 1];
    ctx.fillStyle = '#00e58f';
    ctx.beginPath(); ctx.arc(sx, sy, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff4500';
    ctx.strokeStyle = '#f3f0e8';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(ex, ey, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  ctx.fillStyle = 'rgba(243,240,232,0.5)';
  ctx.font = '600 26px monospace';
  ctx.fillText(`DISTANCE (${distUnit})`, 88, 1140);
  ctx.fillStyle = '#ff4500';
  ctx.font = 'italic 900 186px sans-serif';
  ctx.fillText(distStr, 88, 1300);

  [
    { label: secondaryLbl, val: secondaryVal },
    { label: 'MOVING TIME', val: timeStr },
    { label: `CLIMB (${elevationUnitLabel(units).toUpperCase()})`, val: `+${formatElevation(run.eleGainM, units)}` },
  ].forEach((m, i) => {
    const mx = 88 + i * 318;
    ctx.fillStyle = 'rgba(243,240,232,0.48)';
    ctx.font = '600 22px monospace';
    ctx.fillText(m.label, mx, 1410);
    ctx.fillStyle = '#f3f0e8';
    ctx.font = 'italic 900 72px sans-serif';
    ctx.fillText(m.val, mx, 1485);
  });

  ctx.fillStyle = 'rgba(243,240,232,0.48)';
  ctx.font = '600 22px monospace';
  ctx.fillText(isRide ? 'SPEED ZONE DISTRIBUTION' : 'PACE ZONE DISTRIBUTION', 88, 1590);
  let barX = 88;
  const barW = w - 176;
  insights.zones.forEach((z) => {
    if (z.pct <= 0) return;
    const segW = Math.max(8, (z.pct / 100) * barW);
    ctx.fillStyle = z.color;
    ctx.fillRect(barX, 1614, segW - 4, 24);
    barX += segW;
  });

  ctx.fillStyle = '#00e58f';
  ctx.font = '700 24px monospace';
  ctx.fillText(`GPS LOCK ${run.accuracyStats.confidenceScore}% · EFFORT ${insights.effortScore}`, 88, 1730);
  ctx.fillStyle = 'rgba(243,240,232,0.4)';
  ctx.font = '600 24px monospace';
  ctx.fillText('stride.shri.org.in', 88, 1820);
}

export async function renderShareStoryPng(
  run: RunRecord,
  units: UnitSystem,
  insights: RunInsights,
  template: StoryTemplateId = 'carbon'
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  drawStoryTemplate(canvas, run, units, insights, template);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/**
 * Generates a downloadable 9:16 Reels-ready animated replay video (.mp4 or .webm)
 * completely client-side using HTMLCanvasElement.captureStream(30) + MediaRecorder!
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
    throw new Error('Video recording is not supported in this browser.');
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
    chosenMime ? { mimeType: chosenMime, videoBitsPerSecond: 3_500_000 } : undefined
  );

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const pts = run.filteredTrack;
  const xy = projectTrackToBox(pts, 56, 250, w - 112, 520, 40);
  const isRide = run.activityType === 'ride';

  // Precompute cumulative distance for live ticker
  const cumDist: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cumDist.push(cumDist[i - 1] + haversineDistanceM(pts[i - 1], pts[i]));
  }
  const eles = pts.map((p) => p.ele);
  const minEle = eles.length ? Math.min(...eles) : 0;
  const maxEle = eles.length ? Math.max(...eles) : 100;
  const eleSpan = Math.max(8, maxEle - minEle);

  const totalFrames = 210; // ~7 seconds @ 30fps
  const drawFrame = (frameIdx: number) => {
    const progress = Math.min(1, frameIdx / Math.max(1, totalFrames - 30)); // hold final frame 1s
    const eased = progress < 1 ? 1 - Math.pow(1 - progress, 1.35) : 1;
    const headFloat = eased * Math.max(1, pts.length - 1);
    const headIdx = Math.min(pts.length - 1, Math.floor(headFloat));

    // Background
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#050608');
    bg.addColorStop(0.55, '#0b0e14');
    bg.addColorStop(1, '#050608');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle moving glow
    const glow = ctx.createRadialGradient(w * 0.72, 190, 20, w * 0.72, 190, 360);
    glow.addColorStop(0, 'rgba(255,69,0,0.22)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(243,240,232,0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    // Header
    ctx.fillStyle = '#ff4500';
    ctx.font = '700 18px monospace';
    ctx.fillText(`STRIDE // SOLO · ${isRide ? 'RIDE REPLAY' : 'RUN REPLAY'}`, 56, 92);
    ctx.fillStyle = '#f3f0e8';
    ctx.font = 'italic 900 48px sans-serif';
    ctx.fillText(run.name.toUpperCase().slice(0, 22), 56, 152);
    ctx.fillStyle = 'rgba(243,240,232,0.48)';
    ctx.font = '500 18px monospace';
    ctx.fillText(new Date(run.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' }).toUpperCase(), 56, 186);

    // Route Container
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    ctx.strokeStyle = 'rgba(243,240,232,0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(56, 232, w - 112, 540, 28);
    ctx.fill();
    ctx.stroke();

    // Ghost full route
    if (xy.length >= 2) {
      ctx.strokeStyle = 'rgba(243,240,232,0.14)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      xy.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();

      // Animated drawn pace-colored segments
      for (let i = 1; i <= headIdx; i++) {
        const d = cumDist[i] - cumDist[i - 1];
        const dt = Math.max(0.2, (pts[i].time - pts[i - 1].time) / 1000);
        const pace = d > 1 ? dt / (d / 1000) : 320;
        const col = isRide ? '#c8ff00' : paceToColor(pace);
        ctx.strokeStyle = col;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(xy[i - 1][0], xy[i - 1][1]);
        ctx.lineTo(xy[i][0], xy[i][1]);
        ctx.stroke();
      }

      // Comet head marker
      const [hx, hy] = xy[headIdx];
      ctx.fillStyle = 'rgba(255,69,0,0.4)';
      ctx.beginPath(); ctx.arc(hx, hy, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff4500';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(hx, hy, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Live Telemetry Numbers
    const curDist = cumDist[headIdx] ?? 0;
    const curElapsed = run.durationS * eased;
    const curSpeedMs =
      pts[headIdx]?.speed && pts[headIdx].speed! > 0
        ? pts[headIdx].speed!
        : curElapsed > 0
        ? curDist / curElapsed
        : 0;
    const curPace = curSpeedMs > 0.5 ? 1000 / curSpeedMs : run.avgPaceSecPerKm;

    ctx.fillStyle = 'rgba(243,240,232,0.48)';
    ctx.font = '600 18px monospace';
    ctx.fillText(`DISTANCE (${distanceUnitLabel(units).toUpperCase()})`, 56, 838);
    ctx.fillStyle = '#ff4500';
    ctx.font = 'italic 900 124px sans-serif';
    ctx.fillText(formatDistance(curDist, units), 56, 948);

    const cols = [
      { lbl: isRide ? `SPEED (${speedUnitLabel(units)})` : `PACE (${paceUnitLabel(units)})`, val: isRide ? formatSpeed(curSpeedMs, units) : formatPace(curPace, units) },
      { lbl: 'TIME', val: formatDuration(curElapsed) },
      { lbl: 'ELEV', val: `${formatElevation(pts[headIdx]?.ele ?? 0, units)}${elevationUnitLabel(units)}` },
    ];
    cols.forEach((c, i) => {
      const mx = 56 + i * 212;
      ctx.fillStyle = 'rgba(243,240,232,0.46)';
      ctx.font = '600 15px monospace';
      ctx.fillText(c.lbl.toUpperCase(), mx, 1008);
      ctx.fillStyle = '#f3f0e8';
      ctx.font = 'italic 900 48px sans-serif';
      ctx.fillText(c.val, mx, 1058);
    });

    // Animated Elevation Sparkline
    if (pts.length >= 2) {
      const ex = 56, ey = 1094, ew = w - 112, eh = 78;
      ctx.fillStyle = 'rgba(0,229,143,0.12)';
      ctx.beginPath();
      ctx.moveTo(ex, ey + eh);
      for (let i = 0; i <= headIdx; i++) {
        const px = ex + (i / (pts.length - 1)) * ew;
        const py = ey + eh - ((pts[i].ele - minEle) / eleSpan) * (eh - 12);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(ex + (headIdx / (pts.length - 1)) * ew, ey + eh);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#00e58f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= headIdx; i++) {
        const px = ex + (i / (pts.length - 1)) * ew;
        const py = ey + eh - ((pts[i].ele - minEle) / eleSpan) * (eh - 12);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Progress Bar & Footer
    ctx.fillStyle = 'rgba(243,240,232,0.12)';
    ctx.fillRect(56, 1200, w - 112, 6);
    ctx.fillStyle = '#ff4500';
    ctx.fillRect(56, 1200, (w - 112) * eased, 6);

    ctx.fillStyle = 'rgba(243,240,232,0.45)';
    ctx.font = '600 16px monospace';
    ctx.fillText(`GPS ${run.accuracyStats.confidenceScore}% · EFFORT ${insights.effortScore}`, 56, 1242);
    ctx.textAlign = 'right';
    ctx.fillText('stride.shri.org.in', w - 56, 1242);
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
      // Pace roughly to real-time 30fps so MediaRecorder timestamps advance cleanly
      window.setTimeout(renderNext, 33);
    };
    renderNext();
  });
}

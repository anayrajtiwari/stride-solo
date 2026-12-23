import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, Download, Flame, Play, Share2, ShieldCheck, X } from 'lucide-react';
import type { AppSettings, RunRecord } from '../types';
import { computeRunInsights, renderShareStoryPng } from '../lib/analytics';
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
} from '../lib/format';

interface PostRunStoryModalProps {
  open: boolean;
  run: RunRecord;
  allRuns: RunRecord[];
  settings: AppSettings;
  isJustFinished?: boolean;
  onClose: () => void;
  onOpenReplay?: () => void;
}

function useCountUp(target: number, active: boolean, durationMs = 950): number {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(target * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, active, durationMs]);
  return val;
}

export function PostRunStoryModal({
  open,
  run,
  allRuns,
  settings,
  isJustFinished = false,
  onClose,
  onOpenReplay,
}: PostRunStoryModalProps) {
  const [exporting, setExporting] = useState(false);
  const insights = useMemo(() => computeRunInsights(run, allRuns), [run, allRuns]);

  const animDist = useCountUp(run.distanceM, open, 1000);
  const animTime = useCountUp(run.durationS, open, 950);
  const animEle = useCountUp(run.eleGainM, open, 1100);
  const animEffort = useCountUp(insights.effortScore, open, 1200);

  const svgPath = useMemo(() => {
    const pts = run.filteredTrack;
    if (pts.length < 2) return null;
    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    for (const p of pts) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }
    const latSpan = Math.max(0.0002, maxLat - minLat);
    const lonSpan = Math.max(0.0002, maxLon - minLon);
    const pad = 18;
    const w = 320;
    const h = 190;
    const scale = Math.min((w - pad * 2) / lonSpan, (h - pad * 2) / latSpan);
    const ox = (w - lonSpan * scale) / 2;
    const oy = (h - latSpan * scale) / 2;

    const d = pts
      .filter((_, idx) => idx === 0 || idx === pts.length - 1 || idx % Math.max(1, Math.floor(pts.length / 100)) === 0)
      .map((p, i) => {
        const x = ox + (p.lon - minLon) * scale;
        const y = h - (oy + (p.lat - minLat) * scale);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    return { d, w, h };
  }, [run.filteredTrack]);

  const handleExport = async (tryShare: boolean) => {
    setExporting(true);
    try {
      const blob = await renderShareStoryPng(run, settings.units, insights);
      if (!blob) return;
      const file = new File([blob], `stridesolo-${run.id}.png`, { type: 'image/png' });
      if (tryShare && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: run.name,
          text: `${formatDistance(run.distanceM, settings.units)} ${distanceUnitLabel(settings.units)} · ${formatPace(run.avgPaceSecPerKm, settings.units)}${paceUnitLabel(settings.units)} on StrideSolo`,
        });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `stridesolo-${run.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'run'}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      // user canceled share sheet
    } finally {
      setExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040507]/88 backdrop-blur-xl p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 18 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="relative w-full max-w-md max-h-[92vh] rounded-[32px] hud-glass overflow-hidden flex flex-col"
          >
            {/* Ambient radial glow */}
            <div className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-[var(--primary)]/25 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-[var(--emerald)]/15 blur-3xl" />

            <div className="relative z-10 px-5 pt-5 pb-3 flex items-start justify-between">
              <div>
                <div className="text-[10px] font-mono-num uppercase tracking-[0.26em] text-[var(--volt)] font-bold">
                  {isJustFinished ? 'SESSION LOCKED // COMPLETE' : 'RUN RECAP // STORY'}
                </div>
                <h2 className="font-display text-3xl font-black italic uppercase tracking-tight leading-none mt-1">
                  {run.name}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
                aria-label="Close recap"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative z-10 px-5 pb-5 scroll-area flex flex-col gap-4">
              {/* Self-Drawing Route Canvas */}
              {svgPath && (
                <div className="rounded-2xl bg-[#07090d]/90 border border-[var(--border-strong)] p-3 relative overflow-hidden">
                  <svg viewBox={`0 0 ${svgPath.w} ${svgPath.h}`} className="w-full h-40">
                    <defs>
                      <linearGradient id="storyRouteGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#00e58f" />
                        <stop offset="50%" stopColor="#ff4500" />
                        <stop offset="100%" stopColor="#c8ff00" />
                      </linearGradient>
                    </defs>
                    <motion.path
                      d={svgPath.d}
                      fill="none"
                      stroke="rgba(255,69,0,0.28)"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
                    />
                    <motion.path
                      d={svgPath.d}
                      fill="none"
                      stroke="url(#storyRouteGrad)"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </svg>
                  <div className="absolute bottom-2.5 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-mono-num text-[var(--emerald)]">
                    <ShieldCheck className="w-3 h-3" />
                    {run.accuracyStats.confidenceScore}% LOCK
                  </div>
                </div>
              )}

              {/* Animated Rolling Counter Hero */}
              <div className="text-center py-1">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.24em] text-[var(--muted-foreground)]">
                  Total Distance ({distanceUnitLabel(settings.units)})
                </div>
                <div className="font-display text-7xl font-black italic leading-[0.88] text-[var(--primary)] mt-1">
                  {formatDistance(animDist, settings.units)}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'PACE', val: formatPace(run.avgPaceSecPerKm, settings.units) },
                  { label: 'TIME', val: formatDuration(animTime) },
                  { label: 'CLIMB', val: `+${formatElevation(animEle, settings.units)}` },
                  { label: 'EFFORT', val: String(Math.round(animEffort)), volt: true },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] py-2.5 px-1">
                    <div className="text-[8px] font-mono-num tracking-widest text-[var(--muted-foreground)]">
                      {stat.label}
                    </div>
                    <div className={`font-display text-2xl font-black italic leading-tight mt-0.5 ${stat.volt ? 'text-[var(--volt)]' : ''}`}>
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-around text-[10px] font-mono-num text-[var(--muted-foreground)]">
                <span>MAX {formatSpeed(insights.maxSpeedMs, settings.units)} {speedUnitLabel(settings.units).toUpperCase()}</span>
                <span>·</span>
                <span>{run.calories} KCAL</span>
                <span>·</span>
                <span>{insights.consistencyPct}% EVEN</span>
              </div>

              {/* Pace Zone Bar */}
              <div>
                <div className="flex items-center justify-between text-[10px] font-mono-num text-[var(--muted-foreground)] mb-1.5">
                  <span className="flex items-center gap-1"><Flame className="w-3 h-3 text-[var(--primary)]" /> EFFORT ZONES</span>
                  <span>GRADE {insights.avgGradePct}%</span>
                </div>
                <div className="h-3 rounded-full overflow-hidden flex gap-0.5 bg-white/5">
                  {insights.zones.map((z) =>
                    z.pct > 0 ? (
                      <motion.div
                        key={z.id}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                        style={{ width: `${z.pct}%`, background: z.color, transformOrigin: 'left' }}
                        title={`${z.label}: ${z.pct}%`}
                      />
                    ) : null
                  )}
                </div>
              </div>

              {/* Achievement Badges */}
              {insights.badges.length > 0 && (
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {insights.badges.map((b, i) => (
                    <motion.span
                      key={b.id}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.25 + i * 0.08, type: 'spring', stiffness: 420, damping: 24 }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono-num font-bold border ${
                        b.tone === 'volt'
                          ? 'bg-[var(--volt)]/15 border-[var(--volt)]/45 text-[var(--volt)]'
                          : b.tone === 'emerald'
                          ? 'bg-[var(--emerald)]/15 border-[var(--emerald)]/45 text-[var(--emerald)]'
                          : b.tone === 'sky'
                          ? 'bg-sky-500/15 border-sky-400/45 text-sky-300'
                          : 'bg-[var(--primary)]/15 border-[var(--primary)]/45 text-[var(--primary)]'
                      }`}
                    >
                      <Award className="w-3 h-3" />
                      {b.title}
                    </motion.span>
                  ))}
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 pt-1">
                {onOpenReplay && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenReplay();
                    }}
                    className="flex-1 h-11 rounded-2xl bg-[var(--card-elevated)] border border-[var(--border-strong)] font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 hover:bg-white/10"
                  >
                    <Play className="w-4 h-4 fill-current text-[var(--primary)]" />
                    3D Flyover
                  </button>
                )}
                <button
                  onClick={() => handleExport(false)}
                  disabled={exporting}
                  className="h-11 px-4 rounded-2xl bg-[var(--card-elevated)] border border-[var(--border-strong)] flex items-center justify-center hover:bg-white/10"
                  title="Download 1080×1920 Story PNG"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleExport(true)}
                  disabled={exporting}
                  className="flex-1 h-11 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-[0_8px_24px_rgba(255,69,0,0.4)] disabled:opacity-60"
                >
                  <Share2 className="w-4 h-4" />
                  {exporting ? 'Rendering…' : 'Share Story'}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

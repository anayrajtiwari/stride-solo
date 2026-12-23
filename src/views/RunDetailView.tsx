import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Award,
  Camera,
  Download,
  Eye,
  EyeOff,
  Film,
  Flame,
  Layers,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type { AppSettings, MapLayerId, RunRecord } from '../types';
import { RouteMap } from '../components/RouteMap';
import { LayerPicker } from '../components/LayerPicker';
import { OfflineRegionModal } from '../components/OfflineRegionModal';
import { ElevationPaceChart } from '../components/ElevationPaceChart';
import { PostRunStoryModal } from '../components/PostRunStoryModal';
import { computeRunInsights, exportReplayVideo } from '../lib/analytics';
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
import { downloadTextFile, exportRunToGeoJson, exportRunToGpx } from '../lib/gpx';
import { estimateRollingSpeedMs, speedMsToPaceSecPerKm } from '../lib/gps-filter';

interface RunDetailViewProps {
  run: RunRecord;
  allRuns: RunRecord[];
  settings: AppSettings;
  activeLayer: MapLayerId;
  onChangeLayer: (id: MapLayerId) => void;
  onToggle3D: () => void;
  onToggleTrails: () => void;
  onToggleRawOverlay: () => void;
  onOpenCustomSettings: () => void;
  onBack: () => void;
  onDelete: (id: string) => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 4, 8, 16];

export function RunDetailView({
  run,
  allRuns,
  settings,
  activeLayer,
  onChangeLayer,
  onToggle3D,
  onToggleTrails,
  onToggleRawOverlay,
  onOpenCustomSettings,
  onBack,
  onDelete,
}: RunDetailViewProps) {
  const [layerOpen, setLayerOpen] = useState(false);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [videoPct, setVideoPct] = useState(0);
  const insights = useMemo(() => computeRunInsights(run, allRuns), [run, allRuns]);

  const handleDownloadReplayVideo = async () => {
    setRenderingVideo(true);
    setVideoPct(0);
    try {
      const { blob, ext } = await exportReplayVideo(run, settings.units, insights, setVideoPct);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `stridesolo-replay-${safeSlug}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      // fallback silently if MediaRecorder unsupported
    } finally {
      setRenderingVideo(false);
    }
  };
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [chaseCamera, setChaseCamera] = useState(true);
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [mapBounds, setMapBounds] = useState<[number, number, number, number] | null>(null);
  const [mapZoom, setMapZoom] = useState(14);

  const trackLen = run.filteredTrack.length;

  useEffect(() => {
    if (!playing || trackLen < 2) return;
    let rafId = 0;
    let lastTs = performance.now();
    let floatIdx = replayIndex ?? 0;

    const tick = (now: number) => {
      const dtSec = (now - lastTs) / 1000;
      lastTs = now;
      floatIdx += dtSec * 8 * speed;
      if (floatIdx >= trackLen - 1) {
        setReplayIndex(trackLen - 1);
        setPlaying(false);
        return;
      }
      setReplayIndex(Math.floor(floatIdx));
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, trackLen]);

  const handleTogglePlay = () => {
    if (playing) {
      setPlaying(false);
    } else {
      if (replayIndex === null || replayIndex >= trackLen - 1) {
        setReplayIndex(0);
      }
      setPlaying(true);
    }
  };

  const handleResetReplay = () => {
    setPlaying(false);
    setReplayIndex(null);
    setFitTrigger((n) => n + 1);
  };

  // Live telemetry at replay cursor — uses true path arc-length & trimmed median speed
  let liveSpeedMs = run.durationS > 0 ? run.distanceM / run.durationS : 0;
  let livePace = run.avgPaceSecPerKm;
  let liveEle = run.filteredTrack[0]?.ele ?? 0;
  if (replayIndex !== null && run.filteredTrack[replayIndex]) {
    liveEle = run.filteredTrack[replayIndex].ele;
    const windowSlice = run.filteredTrack.slice(Math.max(0, replayIndex - 4), Math.min(trackLen, replayIndex + 2));
    liveSpeedMs = estimateRollingSpeedMs(windowSlice, 6);
    const p = speedMsToPaceSecPerKm(liveSpeedMs);
    if (p > 0) livePace = p;
  }

  const fastestSplitPace = run.splits.reduce(
    (min, s) => (s.paceSecPerKm > 0 && s.paceSecPerKm < min ? s.paceSecPerKm : min),
    Infinity
  );

  const safeSlug = run.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'solo-run';

  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-40 bg-[var(--background)] flex flex-col overflow-hidden"
    >
      {/* Full-bleed Cinema Flyover Stage */}
      <div className="relative h-[52vh] min-h-[320px] w-full shrink-0 reticle-frame">
        <RouteMap
          layerId={activeLayer}
          customMap={settings.customMap}
          terrain3d={settings.terrain3dEnabled}
          trailsOverlay={settings.trailsOverlay}
          showRawOverlay={settings.showRawOverlay}
          filteredTrack={run.filteredTrack}
          rawTrack={run.rawTrack}
          replayIndex={replayIndex}
          chaseCamera={chaseCamera && playing}
          fitTrigger={fitTrigger}
          onBoundsChange={(b, z) => {
            setMapBounds(b);
            setMapZoom(z);
          }}
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#050608]/75 to-transparent z-10" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#050608]/85 to-transparent z-10" />

        {/* Top controls */}
        <div className="absolute top-0 left-0 right-0 z-20 p-3.5 pt-[max(14px,var(--safe-top))] flex items-center justify-between gap-2">
          <button
            onClick={onBack}
            className="h-10 px-3.5 rounded-2xl hud-glass flex items-center gap-1.5 font-display text-sm font-extrabold uppercase tracking-wider active:scale-95 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            Logbook
          </button>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onToggleRawOverlay}
              className={`h-10 px-3 rounded-2xl hud-glass flex items-center gap-1.5 text-[10px] font-mono-num uppercase font-bold active:scale-95 transition-all ${
                settings.showRawOverlay ? 'text-amber-300 border-amber-400/45' : ''
              }`}
              title="Toggle Raw vs Kalman GPS"
            >
              {settings.showRawOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Diff</span>
            </button>
            <button
              onClick={() => setOfflineOpen(true)}
              className="w-10 h-10 rounded-2xl hud-glass flex items-center justify-center text-[var(--emerald)] active:scale-95 transition-all"
              title="Save area offline"
            >
              <WifiOff className="w-4 h-4" />
            </button>
            <button
              onClick={onToggle3D}
              className={`w-10 h-10 rounded-2xl hud-glass flex items-center justify-center active:scale-95 transition-all ${
                settings.terrain3dEnabled ? 'text-[var(--primary)] border-[var(--primary)]/50' : ''
              }`}
              title="Toggle 3D Terrain"
            >
              <Mountain className="w-4 h-4" />
            </button>
            <button
              onClick={() => setLayerOpen(true)}
              className="w-10 h-10 rounded-2xl hud-glass flex items-center justify-center active:scale-95 transition-all"
              title="Switch Map Layer"
            >
              <Layers className="w-4 h-4 text-[var(--primary)]" />
            </button>
          </div>
        </div>

        {/* Live Flyover Telemetry Badge when scrubbing/playing */}
        {replayIndex !== null && (
          <div className="pointer-events-none absolute top-16 left-3.5 z-20 rounded-2xl hud-glass px-3 py-2 flex items-center gap-3">
            <div>
              <div className="text-[8px] font-mono-num uppercase tracking-widest text-[var(--muted-foreground)]">PACE</div>
              <div className="font-display text-2xl font-black text-[var(--primary)] leading-none">
                {formatPace(livePace, settings.units)}
              </div>
            </div>
            <div className="h-6 w-px bg-[var(--border-strong)]" />
            <div>
              <div className="text-[8px] font-mono-num uppercase tracking-widest text-[var(--muted-foreground)]">SPEED</div>
              <div className="font-display text-2xl font-black text-[var(--foreground)] leading-none">
                {formatSpeed(liveSpeedMs, settings.units)}
                <span className="text-[9px] font-mono-num ml-0.5">{speedUnitLabel(settings.units)}</span>
              </div>
            </div>
            <div className="h-6 w-px bg-[var(--border-strong)]" />
            <div>
              <div className="text-[8px] font-mono-num uppercase tracking-widest text-[var(--muted-foreground)]">ELEV</div>
              <div className="font-display text-2xl font-black text-[var(--emerald)] leading-none">
                {formatElevation(liveEle, settings.units)}
                <span className="text-[10px] font-mono-num ml-0.5">{elevationUnitLabel(settings.units)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Transport Deck */}
        <div className="absolute bottom-3 left-3 right-3 z-20 flex justify-center">
          <div className="w-full max-w-xl rounded-2xl hud-glass p-2.5 flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <button
                onClick={handleTogglePlay}
                className="w-10 h-10 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white flex items-center justify-center shrink-0 shadow-[0_4px_16px_rgba(255,69,0,0.45)] active:scale-95 transition-all"
                aria-label={playing ? 'Pause replay' : 'Play animated flyover'}
              >
                {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              </button>

              <input
                type="range"
                min={0}
                max={Math.max(1, trackLen - 1)}
                value={replayIndex ?? 0}
                onChange={(e) => {
                  setPlaying(false);
                  setReplayIndex(Number(e.target.value));
                }}
                className="flex-1 stride-slider cursor-pointer"
                aria-label="Replay scrub timeline"
              />

              <button
                onClick={() => setChaseCamera((c) => !c)}
                className={`h-8 px-2.5 rounded-lg text-[10px] font-mono-num font-bold flex items-center gap-1 border transition-all ${
                  chaseCamera
                    ? 'border-[var(--primary)]/60 bg-[var(--primary)]/18 text-[var(--primary)]'
                    : 'border-[var(--border)] text-[var(--muted-foreground)]'
                }`}
              >
                <Camera className="w-3 h-3" />
                3D
              </button>

              <button
                onClick={handleResetReplay}
                className="w-8 h-8 rounded-lg border border-[var(--border)] flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                title="Reset overview"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono-num px-0.5">
              <div className="flex items-center gap-1">
                {SPEED_OPTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                      speed === s
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--muted-foreground)] hover:bg-white/10'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
              <span className="text-[var(--muted-foreground)]">
                {replayIndex !== null ? `${Math.round((replayIndex / Math.max(1, trackLen - 1)) * 100)}%` : 'OVERVIEW'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Editorial Analytics Body */}
      <div className="flex-1 scroll-area topo-bg px-4 py-5 pb-[calc(36px+var(--safe-bottom))]">
        <div className="max-w-3xl mx-auto flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-mono-num uppercase tracking-[0.2em] text-[var(--primary)]">
                {new Date(run.createdAt).toLocaleString()} · {(run.activityType === 'ride' ? 'RIDE' : 'RUN')} · {run.presetUsed.toUpperCase()}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-black italic uppercase tracking-tight leading-[0.92] mt-1 break-words">
                {run.name}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                onClick={() => setStoryOpen(true)}
                className="flex-1 sm:flex-initial h-10 sm:h-9 px-3.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-[11px] font-mono-num font-bold flex items-center justify-center gap-1.5 shadow"
              >
                <Share2 className="w-3.5 h-3.5" />
                Templates
              </button>
              <button
                onClick={() => void handleDownloadReplayVideo()}
                disabled={renderingVideo}
                className="flex-1 sm:flex-initial h-10 sm:h-9 px-3 rounded-xl bg-[var(--volt)]/15 border border-[var(--volt)]/45 text-[var(--volt)] text-[11px] font-mono-num font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                title="Download 9:16 animated replay video"
              >
                <Film className="w-3.5 h-3.5" />
                {renderingVideo ? `${videoPct}%` : 'Video'}
              </button>
              <button
                onClick={() => downloadTextFile(`${safeSlug}.gpx`, exportRunToGpx(run, false), 'application/gpx+xml')}
                className="h-10 sm:h-9 px-3 rounded-xl instrument-card text-[11px] font-mono-num font-bold flex items-center gap-1.5 hover:border-[var(--primary)]/50"
              >
                <Download className="w-3.5 h-3.5 text-[var(--primary)]" />
                GPX
              </button>
              <button
                onClick={() => downloadTextFile(`${safeSlug}.geojson`, exportRunToGeoJson(run), 'application/geo+json')}
                className="h-10 sm:h-9 px-3 rounded-xl instrument-card text-[11px] font-mono-num font-bold hover:border-[var(--primary)]/50"
              >
                JSON
              </button>
              <button
                onClick={() => {
                  onDelete(run.id);
                  onBack();
                }}
                className="w-10 h-10 sm:w-9 sm:h-9 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-400 flex items-center justify-center hover:bg-rose-500/20"
                title="Delete session"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Monumental KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'Distance', value: formatDistance(run.distanceM, settings.units), unit: distanceUnitLabel(settings.units) },
              { label: 'Avg Pace', value: formatPace(run.avgPaceSecPerKm, settings.units), unit: paceUnitLabel(settings.units), accent: true },
              { label: 'Moving Time', value: formatDuration(run.durationS), unit: 'H:M:S' },
              { label: 'Elev Gain', value: `+${formatElevation(run.eleGainM, settings.units)}`, unit: elevationUnitLabel(settings.units), emerald: true },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl instrument-card p-3.5">
                <div className="text-[9px] font-mono-num uppercase tracking-[0.2em] text-[var(--muted-foreground)]">
                  {stat.label}
                </div>
                <div
                  className={`font-display text-4xl font-black italic leading-none mt-1 ${
                    stat.accent ? 'text-[var(--primary)]' : stat.emerald ? 'text-[var(--emerald)]' : ''
                  }`}
                >
                  {stat.value}
                </div>
                <div className="text-[9px] font-mono-num text-[var(--muted-foreground)] uppercase mt-1">{stat.unit}</div>
              </div>
            ))}
          </div>

          {/* Effort & Extended Strava-Style Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'Effort Load', value: String(insights.effortScore), unit: 'relative', accent: true },
              { label: 'Max Speed', value: formatSpeed(insights.maxSpeedMs, settings.units), unit: speedUnitLabel(settings.units) },
              { label: 'Calories', value: String(run.calories), unit: 'kcal' },
              { label: 'Consistency', value: `${insights.consistencyPct}%`, unit: `grade ${insights.avgGradePct}%`, emerald: true },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl instrument-card p-3">
                <div className="text-[9px] font-mono-num uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
                  {item.label}
                </div>
                <div
                  className={`font-display text-3xl font-black italic leading-none mt-1 ${
                    item.accent ? 'text-[var(--volt)]' : item.emerald ? 'text-[var(--emerald)]' : ''
                  }`}
                >
                  {item.value}
                </div>
                <div className="text-[9px] font-mono-num uppercase text-[var(--muted-foreground)] mt-0.5">{item.unit}</div>
              </div>
            ))}
          </div>

          {/* Unlocked Achievements */}
          {insights.badges.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {insights.badges.map((b) => (
                <span
                  key={b.id}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-mono-num font-bold border ${
                    b.tone === 'volt'
                      ? 'bg-[var(--volt)]/14 border-[var(--volt)]/40 text-[var(--volt)]'
                      : b.tone === 'emerald'
                      ? 'bg-[var(--emerald)]/14 border-[var(--emerald)]/40 text-[var(--emerald)]'
                      : b.tone === 'sky'
                      ? 'bg-sky-500/14 border-sky-400/40 text-sky-300'
                      : 'bg-[var(--primary)]/14 border-[var(--primary)]/40 text-[var(--primary)]'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  {b.title}
                </span>
              ))}
            </div>
          )}

          {/* Pace Zones Breakdown */}
          <div className="rounded-2xl instrument-card p-4">
            <div className="flex items-center gap-2 mb-3">
              <Flame className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="font-display text-lg font-extrabold uppercase tracking-wide">
                Pace Zone Distribution
              </h2>
            </div>
            <div className="flex flex-col gap-2">
              {insights.zones.map((z) => (
                <div key={z.id} className="flex items-center gap-3 text-[11px] font-mono-num">
                  <span className="w-24 text-[var(--muted-foreground)] truncate">{z.label}</span>
                  <div className="flex-1 h-4 rounded-full bg-white/5 overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      style={{ width: `${Math.max(z.pct > 0 ? 4 : 0, z.pct)}%`, background: z.color, transformOrigin: 'left' }}
                      className="h-full rounded-full"
                    />
                  </div>
                  <span className="w-10 text-right font-bold">{z.pct}%</span>
                  <span className="w-14 text-right text-[10px] text-[var(--muted-foreground)]">{z.range}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Kalman Precision Audit */}
          <div className="rounded-2xl instrument-card border-[var(--emerald)]/30 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--emerald)]" />
                <h2 className="font-display text-lg font-extrabold uppercase tracking-wide">
                  Kalman GPS Signal Audit
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--emerald)]/15 text-[var(--emerald)] text-[11px] font-mono-num font-bold">
                {run.accuracyStats.confidenceScore}% LOCK
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num text-xs">
              <div>
                <div className="text-[9px] uppercase text-[var(--muted-foreground)]">Raw → Filtered</div>
                <div className="font-bold mt-0.5">
                  {formatDistance(run.accuracyStats.rawDistanceM, settings.units)} → {formatDistance(run.distanceM, settings.units)}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-[var(--muted-foreground)]">Drift Cut</div>
                <div className="font-bold text-[var(--emerald)] mt-0.5">
                  -{Math.round(run.accuracyStats.driftRemovedM)}m ({run.accuracyStats.driftRemovedPct.toFixed(1)}%)
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-[var(--muted-foreground)]">Spikes Rejected</div>
                <div className="font-bold text-amber-300 mt-0.5">
                  {run.accuracyStats.rejectedOutliers}/{run.accuracyStats.rawPoints} pts
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-[var(--muted-foreground)]">Avg / Best HDOP</div>
                <div className="font-bold mt-0.5">
                  ±{run.accuracyStats.avgAccuracyM}m / ±{run.accuracyStats.bestAccuracyM}m
                </div>
              </div>
            </div>
          </div>

          <ElevationPaceChart
            track={run.filteredTrack}
            activeIndex={replayIndex}
            units={settings.units}
            onScrub={(idx) => {
              setPlaying(false);
              setReplayIndex(idx);
            }}
          />

          {/* Splits */}
          {run.splits.length > 0 && (
            <div className="rounded-2xl instrument-card p-4">
              <h2 className="font-display text-lg font-extrabold uppercase tracking-wide mb-3">
                Kilometer Splits
              </h2>
              <div className="flex flex-col gap-2">
                {run.splits.map((s) => {
                  const isFastest = s.paceSecPerKm === fastestSplitPace && run.splits.length > 1;
                  const barPct =
                    fastestSplitPace < Infinity
                      ? Math.max(28, Math.min(100, (fastestSplitPace / s.paceSecPerKm) * 100))
                      : 60;
                  return (
                    <div key={s.index} className="flex items-center gap-3 text-xs font-mono-num">
                      <span className="w-7 text-[var(--muted-foreground)]">K{s.index}</span>
                      <div className="flex-1 h-7 rounded-xl bg-white/5 overflow-hidden relative flex items-center">
                        <div
                          className={`h-full rounded-xl ${isFastest ? 'bg-[var(--emerald)]' : 'bg-[var(--primary)]/85'}`}
                          style={{ width: `${barPct}%` }}
                        />
                        <span className={`absolute left-3 font-bold ${isFastest ? 'text-zinc-950' : 'text-white'}`}>
                          {formatPace(s.paceSecPerKm, settings.units)}{paceUnitLabel(settings.units)}
                          {isFastest ? ' · FASTEST' : ''}
                        </span>
                      </div>
                      <span className="w-14 text-right text-[var(--muted-foreground)]">
                        +{formatElevation(s.eleGainM, settings.units)}{elevationUnitLabel(settings.units)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <LayerPicker
        open={layerOpen}
        selectedLayer={activeLayer}
        terrain3d={settings.terrain3dEnabled}
        trailsOverlay={settings.trailsOverlay}
        showRawOverlay={settings.showRawOverlay}
        hasCustomUrl={Boolean(settings.customMap.url.trim())}
        onSelectLayer={onChangeLayer}
        onToggle3D={onToggle3D}
        onToggleTrails={onToggleTrails}
        onToggleRawOverlay={onToggleRawOverlay}
        onOpenOfflineMaps={() => setOfflineOpen(true)}
        onOpenCustomSettings={() => {
          onBack();
          onOpenCustomSettings();
        }}
        onClose={() => setLayerOpen(false)}
      />

      <OfflineRegionModal
        open={offlineOpen}
        layerId={activeLayer}
        customMap={settings.customMap}
        currentBounds={mapBounds}
        currentZoom={mapZoom}
        onClose={() => setOfflineOpen(false)}
      />

      <PostRunStoryModal
        open={storyOpen}
        run={run}
        allRuns={allRuns}
        settings={settings}
        onClose={() => setStoryOpen(false)}
      />
    </motion.div>
  );
}

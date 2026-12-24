import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Bike,
  Check,
  Compass,
  DownloadCloud,
  Film,
  Footprints,
  Layers,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  WifiOff,
} from 'lucide-react';

type TheaterTab = 'signal' | 'routes' | 'maps' | 'reels';
type SportMode = 'run' | 'cycle';
type ReelTemplate = 'obsidian' | 'clear' | 'corner' | 'sand' | 'split';

const TABS: Array<{ id: TheaterTab; num: string; label: string; icon: typeof Activity }> = [
  { id: 'signal', num: '01', label: 'Signal & Auto-Pause', icon: Activity },
  { id: 'routes', num: '02', label: 'VIBGYOR Routing', icon: Compass },
  { id: 'maps', num: '03', label: '10 Open Maps', icon: Layers },
  { id: 'reels', num: '04', label: 'Reels Studio', icon: Film },
];

// Deterministic organic park loop with canyon multipath spikes for Raw vs Kalman comparison
const TRACE_POINTS: Array<[number, number, number, number]> = Array.from({ length: 84 }, (_, i) => {
  const t = (i / 83) * Math.PI * 2;
  const r = 1 + 0.14 * Math.sin(3 * t + 0.5) + 0.08 * Math.cos(2 * t - 0.7);
  const cx = 230 + Math.cos(t) * 155 * r;
  const cy = 148 + Math.sin(t) * 90 * r;
  const spike = i % 11 === 0 ? 23 : 7.5;
  const jx = Math.sin(i * 15.7) * spike;
  const jy = Math.cos(i * 12.1) * spike;
  return [cx, cy, cx + jx, cy + jy];
});

const SMOOTH_TRACE_D = TRACE_POINTS.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
const RAW_TRACE_D = TRACE_POINTS.map(([, , rx, ry], i) => `${i === 0 ? 'M' : 'L'} ${rx.toFixed(1)} ${ry.toFixed(1)}`).join(' ');

const VIBGYOR_PATHS = [
  {
    name: 'Violet · Shortest',
    distanceKm: 3.4,
    elevM: 18,
    bearing: 'NE 48°',
    color: '#8b5cf6',
    runMin: 17,
    cycleMin: 8,
    d: 'M 48 228 C 118 206, 178 158, 244 134 C 304 112, 356 86, 408 56',
  },
  {
    name: 'Blue · Canal Towpath',
    distanceKm: 3.8,
    elevM: 12,
    bearing: 'NE 42°',
    color: '#2563eb',
    runMin: 19,
    cycleMin: 9,
    d: 'M 48 228 C 90 156, 168 122, 236 122 C 302 122, 352 94, 408 56',
  },
  {
    name: 'Green · Park Loop',
    distanceKm: 4.3,
    elevM: 34,
    bearing: 'ENE 56°',
    color: '#16a34a',
    runMin: 22,
    cycleMin: 11,
    d: 'M 48 228 C 80 112, 176 74, 260 88 C 330 100, 366 78, 408 56',
  },
  {
    name: 'Orange · Ridge Climb',
    distanceKm: 4.9,
    elevM: 68,
    bearing: 'E 71°',
    color: '#f97316',
    runMin: 26,
    cycleMin: 13,
    d: 'M 48 228 C 116 238, 206 220, 276 178 C 338 140, 372 104, 408 56',
  },
  {
    name: 'Red · Longest Scenic',
    distanceKm: 5.7,
    elevM: 94,
    bearing: 'ESE 84°',
    color: '#ef4444',
    runMin: 31,
    cycleMin: 16,
    d: 'M 48 228 C 138 262, 258 258, 336 202 C 382 168, 396 116, 408 56',
  },
];

// Real 2x2 tile coordinates around San Francisco Golden Gate Park (z=14, x=2615..2616, y=6331..6332)
const REAL_MAP_PREVIEWS = [
  {
    id: 'trails',
    name: 'Trails',
    tag: 'Default · CyclOSM',
    desc: 'Cycleways, park footpaths, elevation cues, and surface detail.',
    fallback: 'linear-gradient(135deg,#bfdbfe,#fed7aa)',
    isDark: false,
    tiles: [
      'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/14/2615/6331.png',
      'https://b.tile-cyclosm.openstreetmap.fr/cyclosm/14/2616/6331.png',
      'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/14/2615/6332.png',
      'https://b.tile-cyclosm.openstreetmap.fr/cyclosm/14/2616/6332.png',
    ],
  },
  {
    id: 'topo',
    name: 'Topo',
    tag: 'OpenTopoMap',
    desc: 'Topographic contours, ridge lines, and trail gradients.',
    fallback: 'linear-gradient(135deg,#d1fae5,#fde68a)',
    isDark: false,
    tiles: [
      'https://a.tile.opentopomap.org/14/2615/6331.png',
      'https://b.tile.opentopomap.org/14/2616/6331.png',
      'https://a.tile.opentopomap.org/14/2615/6332.png',
      'https://b.tile.opentopomap.org/14/2616/6332.png',
    ],
  },
  {
    id: 'satellite',
    name: 'Satellite',
    tag: 'Esri Imagery',
    desc: 'High-resolution aerial orthophoto layer for trail recon.',
    fallback: 'linear-gradient(135deg,#14532d,#27272a)',
    isDark: true,
    tiles: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/6331/2615',
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/6331/2616',
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/6332/2615',
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/6332/2616',
    ],
  },
  {
    id: 'dark',
    name: 'Dark',
    tag: 'Carto Obsidian',
    desc: 'Low-glare night mode tuned for AMOLED screens and telemetry.',
    fallback: 'linear-gradient(135deg,#0b0d12,#1e2430)',
    isDark: true,
    tiles: [
      'https://a.basemaps.cartocdn.com/dark_all/14/2615/6331.png',
      'https://b.basemaps.cartocdn.com/dark_all/14/2616/6331.png',
      'https://a.basemaps.cartocdn.com/dark_all/14/2615/6332.png',
      'https://b.basemaps.cartocdn.com/dark_all/14/2616/6332.png',
    ],
  },
  {
    id: 'street',
    name: 'Street',
    tag: 'OpenStreetMap',
    desc: 'Standard crisp community street data + OpenFreeMap vectors.',
    fallback: 'linear-gradient(135deg,#e7e5e4,#bbf7d0)',
    isDark: false,
    tiles: [
      'https://a.tile.openstreetmap.org/14/2615/6331.png',
      'https://b.tile.openstreetmap.org/14/2616/6331.png',
      'https://a.tile.openstreetmap.org/14/2615/6332.png',
      'https://b.tile.openstreetmap.org/14/2616/6332.png',
    ],
  },
];

const REEL_TEMPLATES: Array<{ id: ReelTemplate; name: string; desc: string }> = [
  { id: 'obsidian', name: 'Obsidian', desc: 'Matte editorial dark slate' },
  { id: 'clear', name: 'Clear Alpha', desc: 'Transparent PNG over video' },
  { id: 'corner', name: 'Corner HUD', desc: 'Bottom-weighted minimal telemetry' },
  { id: 'sand', name: 'Warm Sand', desc: 'Paper-tone monochrome card' },
  { id: 'split', name: 'Split Bar', desc: 'Bold vertical pace split' },
];

export function ProductTheater() {
  const shouldReduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<TheaterTab>('signal');

  // Signal simulator state
  const [sport, setSport] = useState<SportMode>('run');
  const [showRaw, setShowRaw] = useState(true);
  const [isPausedSim, setIsPausedSim] = useState(false);
  const [step, setStep] = useState(0);

  // Route selector state
  const [routeIdx, setRouteIdx] = useState(0);

  // Maps & offline cache simulation state
  const [mapIdx, setMapIdx] = useState(0);
  const [cacheState, setCacheState] = useState<'idle' | 'caching' | 'ready'>('idle');
  const [cachedTilesCount, setCachedTilesCount] = useState(0);

  // Reels template state
  const [reelTemplate, setReelTemplate] = useState<ReelTemplate>('obsidian');
  const [reelReplayKey, setReelReplayKey] = useState(0);

  useEffect(() => {
    if (shouldReduceMotion || isPausedSim) return;
    const intervalMs = sport === 'cycle' ? 55 : 85;
    const id = window.setInterval(() => {
      setStep((s) => (s + 1) % TRACE_POINTS.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [shouldReduceMotion, isPausedSim, sport]);

  useEffect(() => {
    if (cacheState !== 'caching') return;
    setCachedTilesCount(0);
    const id = window.setInterval(() => {
      setCachedTilesCount((c) => {
        if (c >= 64) {
          window.clearInterval(id);
          setCacheState('ready');
          return 64;
        }
        return c + 8;
      });
    }, 90);
    return () => window.clearInterval(id);
  }, [cacheState]);

  const head = TRACE_POINTS[step];
  const simMetrics = useMemo(() => {
    const progress = step / TRACE_POINTS.length;
    if (sport === 'run') {
      const dist = (1.8 + progress * 6.4).toFixed(2);
      const sec = Math.round(274 + Math.sin(step * 0.25) * 11);
      return {
        dist,
        primaryLabel: 'Avg Pace',
        primaryValue: isPausedSim ? '--:--' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} /km`,
        speed: isPausedSim ? '0.0 km/h' : `${(3600 / sec).toFixed(1)} km/h`,
        driftRemoved: '14.2 m rejected',
      };
    }
    const dist = (8.4 + progress * 24.6).toFixed(2);
    const speed = isPausedSim ? 0 : 28.4 + Math.sin(step * 0.2) * 3.2;
    return {
      dist,
      primaryLabel: 'Speed',
      primaryValue: isPausedSim ? '0.0 km/h' : `${speed.toFixed(1)} km/h`,
      speed: `${Math.round(420 + progress * 190)} kcal`,
      driftRemoved: '18.6 m rejected',
    };
  }, [step, sport, isPausedSim]);

  const selectedRoute = VIBGYOR_PATHS[routeIdx];
  const selectedMap = REAL_MAP_PREVIEWS[mapIdx];

  return (
    <div className="rounded-[28px] bg-[#0b0d12] border border-white/[0.1] shadow-[0_36px_110px_-28px_rgba(0,0,0,0.9)] overflow-hidden">
      {/* Theater Header Bar */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white/[0.015]">
        <div
          role="tablist"
          aria-label="Stride core features"
          className="flex items-center gap-1.5 overflow-x-auto scroll-area py-0.5"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-2 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                  active
                    ? 'bg-[#f4f4f2] text-[#060709] shadow-sm'
                    : 'bg-white/[0.03] text-[#a1a7b3] hover:text-white hover:bg-white/[0.07]'
                }`}
              >
                <span className={`font-mono-num text-[10px] ${active ? 'text-[#f24b1d] font-bold' : 'text-[#727885]'}`}>
                  {tab.num}
                </span>
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="hidden lg:flex items-center gap-2 text-[11px] text-[#9ca2ae]">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>Interactive preview · runs locally in browser &amp; Android APK</span>
        </div>
      </div>

      {/* Stage Body */}
      <div className="p-4 sm:p-6">
        <AnimatePresence mode="wait">
          {activeTab === 'signal' && (
            <motion.div
              key="signal"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
            >
              {/* Left: Live Telemetry Canvas */}
              <div className="lg:col-span-8 rounded-2xl bg-[#07080b] border border-white/[0.07] p-4 flex flex-col justify-between relative overflow-hidden">
                {/* Architectural street block grid behind route */}
                <svg
                  viewBox="0 0 460 296"
                  className="w-full h-[240px] sm:h-[300px]"
                  aria-label="Live Kalman smoothed GPS path compared with raw multipath GPS"
                >
                  <g stroke="rgba(255,255,255,0.045)" strokeWidth="1" fill="none">
                    <path d="M 30 60 L 430 60 M 30 120 L 430 120 M 30 185 L 430 185 M 30 245 L 430 245" />
                    <path d="M 85 20 L 85 275 M 165 20 L 165 275 M 255 20 L 255 275 M 345 20 L 345 275" />
                    <rect x="172" y="66" width="76" height="48" rx="6" fill="rgba(22,163,74,0.06)" stroke="rgba(22,163,74,0.16)" />
                  </g>

                  {showRaw && (
                    <path
                      d={RAW_TRACE_D}
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                      strokeOpacity="0.65"
                    />
                  )}

                  <path
                    d={SMOOTH_TRACE_D}
                    fill="none"
                    stroke="#f24b1d"
                    strokeWidth="3.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  <circle cx={head[0]} cy={head[1]} r={isPausedSim ? 8 : 14} fill={isPausedSim ? 'rgba(251,191,36,0.28)' : 'rgba(242,75,29,0.25)'} />
                  <circle
                    cx={head[0]}
                    cy={head[1]}
                    r="5.5"
                    fill="#f4f4f2"
                    stroke={isPausedSim ? '#fbbf24' : '#f24b1d'}
                    strokeWidth="2.5"
                  />
                </svg>

                {/* Floating HUD Status Bar inside Canvas */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06] text-xs">
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1.5 text-[#f4f4f2] font-medium">
                      <span className="w-3 h-0.5 bg-[#f24b1d] inline-block" /> Kalman + Doppler
                    </span>
                    {showRaw && (
                      <span className="inline-flex items-center gap-1.5 text-[#fbbf24]">
                        <span className="w-3 h-0.5 border-b border-dashed border-[#fbbf24] inline-block" /> Raw multipath spikes
                      </span>
                    )}
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                      isPausedSim
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-400/25'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                    }`}
                  >
                    {isPausedSim ? 'AUTO-PAUSED · stationary (< 0.45 m/s)' : 'TRACKING · GPS lock active'}
                  </span>
                </div>
              </div>

              {/* Right: Live Controls & Telemetry Cards */}
              <div className="lg:col-span-4 flex flex-col justify-between gap-4">
                <div className="rounded-2xl bg-[#07080b] border border-white/[0.07] p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#a1a7b3]">Sport profile</span>
                    <div className="inline-flex p-0.5 rounded-full bg-white/[0.05] border border-white/[0.07]">
                      <button
                        onClick={() => setSport('run')}
                        className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                          sport === 'run' ? 'bg-[#f4f4f2] text-[#060709]' : 'text-[#a1a7b3] hover:text-white'
                        }`}
                      >
                        <Footprints className="w-3 h-3" /> Run
                      </button>
                      <button
                        onClick={() => setSport('cycle')}
                        className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                          sport === 'cycle' ? 'bg-[#f4f4f2] text-[#060709]' : 'text-[#a1a7b3] hover:text-white'
                        }`}
                      >
                        <Bike className="w-3 h-3" /> Cycle
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-[#8b919d]">Distance</div>
                      <div className="font-display text-2xl font-bold tabular-nums text-[#f4f4f2] mt-0.5">
                        {simMetrics.dist} km
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-[#8b919d]">{simMetrics.primaryLabel}</div>
                      <div className="font-display text-2xl font-bold tabular-nums text-[#f24b1d] mt-0.5">
                        {simMetrics.primaryValue}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-[#8b919d]">{sport === 'run' ? 'Speed' : 'Energy'}</div>
                      <div className="font-mono-num text-sm font-semibold text-[#f4f4f2] mt-0.5">
                        {simMetrics.speed}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-[#8b919d]">Drift Filter</div>
                      <div className="font-mono-num text-sm font-semibold text-emerald-400 mt-0.5">
                        {simMetrics.driftRemoved}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => setIsPausedSim((p) => !p)}
                    className="h-11 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-semibold text-[#f4f4f2] inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                  >
                    {isPausedSim ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-300" />}
                    <span>{isPausedSim ? 'Resume Move' : 'Simulate Stop'}</span>
                  </button>
                  <button
                    onClick={() => setShowRaw((r) => !r)}
                    className="h-11 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-semibold text-[#f4f4f2] inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                  >
                    <span>{showRaw ? 'Hide Raw GPS' : 'Show Raw GPS'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'routes' && (
            <motion.div
              key="routes"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
            >
              <div className="lg:col-span-7 rounded-2xl bg-[#07080b] border border-white/[0.07] p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[#a1a7b3] mb-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#f4f4f2]">
                    <MapPin className="w-3.5 h-3.5 text-[#8b5cf6]" /> Tap any VIBGYOR path
                  </span>
                  <span>Violet = shortest · Red = longest</span>
                </div>

                <svg viewBox="0 0 460 280" className="w-full h-[240px] sm:h-[280px]">
                  <g stroke="rgba(255,255,255,0.04)" strokeWidth="1" fill="none">
                    <path d="M 20 80 L 440 80 M 20 155 L 440 155 M 20 225 L 440 225" />
                    <path d="M 110 20 L 110 265 M 225 20 L 225 265 M 340 20 L 340 265" />
                  </g>

                  {VIBGYOR_PATHS.map((p, idx) => {
                    const selected = idx === routeIdx;
                    return (
                      <g
                        key={p.name}
                        className="cursor-pointer"
                        onClick={() => setRouteIdx(idx)}
                      >
                        <path d={p.d} fill="none" stroke="transparent" strokeWidth="18" />
                        {selected && (
                          <path
                            d={p.d}
                            fill="none"
                            stroke={p.color}
                            strokeWidth="11"
                            strokeOpacity="0.22"
                            strokeLinecap="round"
                          />
                        )}
                        <motion.path
                          d={p.d}
                          fill="none"
                          stroke={p.color}
                          strokeWidth={selected ? 4.5 : 2.5}
                          strokeOpacity={selected ? 1 : 0.48}
                          strokeLinecap="round"
                          initial={shouldReduceMotion ? undefined : { pathLength: 0.7 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.28 }}
                        />
                      </g>
                    );
                  })}

                  <circle cx="48" cy="228" r="6.5" fill="#f4f4f2" stroke="#07080b" strokeWidth="2" />
                  <circle cx="408" cy="56" r="7.5" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
                </svg>

                <div className="flex items-center justify-between text-xs text-[#9ca2ae] pt-3 border-t border-white/[0.06]">
                  <span>Origin: Current GPS Lock</span>
                  <span>Destination: Observatory Ridge</span>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  {VIBGYOR_PATHS.map((p, idx) => {
                    const selected = idx === routeIdx;
                    return (
                      <button
                        key={p.name}
                        onClick={() => setRouteIdx(idx)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                          selected
                            ? 'bg-white/[0.08] border-white/25 text-white'
                            : 'bg-[#07080b] border-white/[0.06] text-[#a1a7b3] hover:border-white/15 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} />
                          <span className="text-xs font-medium">{p.name}</span>
                        </div>
                        <div className="text-xs font-mono-num tabular-nums flex items-center gap-3">
                          <span>{p.distanceKm.toFixed(1)} km</span>
                          <span className="text-[#8b919d]">+{p.elevM}m</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-[#07080b] border border-white/[0.07] p-3.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="text-[#8b919d]">Compass &amp; ETA</div>
                    <div className="font-display text-base font-semibold text-[#f4f4f2] mt-0.5">
                      {selectedRoute.bearing} · {selectedRoute.runMin} min run / {selectedRoute.cycleMin} min ride
                    </div>
                  </div>
                  <Compass className="w-5 h-5 text-[#f24b1d]" />
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'maps' && (
            <motion.div
              key="maps"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
            >
              {/* Live stitched 2x2 real open map tiles */}
              <div
                className="lg:col-span-7 rounded-2xl border border-white/[0.08] overflow-hidden relative min-h-[280px] sm:min-h-[320px] flex flex-col justify-between p-4"
                style={{ background: selectedMap.fallback }}
              >
                <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 pointer-events-none">
                  {selectedMap.tiles.map((src) => (
                    <img
                      key={src}
                      src={src}
                      alt=""
                      loading="lazy"
                      className="w-full h-full object-cover opacity-90"
                    />
                  ))}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />
                </div>

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white">
                    <WifiOff className="w-3 h-3 text-emerald-400" />
                    Zero API keys · Live open tiles
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-medium text-[#f4f4f2]">
                    {selectedMap.tag}
                  </span>
                </div>

                <svg viewBox="0 0 420 140" className="relative z-10 w-full h-28 drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]">
                  <path
                    d="M 28 112 C 102 98, 138 40, 218 56 C 296 72, 336 24, 394 36"
                    fill="none"
                    stroke="#f24b1d"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                  <circle cx="28" cy="112" r="5.5" fill="#ffffff" />
                  <circle cx="394" cy="36" r="6.5" fill="#f24b1d" stroke="#ffffff" strokeWidth="2.5" />
                </svg>

                <div className="relative z-10 rounded-xl bg-black/75 backdrop-blur-md border border-white/15 px-3.5 py-2.5 flex items-center justify-between text-xs text-white">
                  <div>
                    <div className="font-semibold">{selectedMap.name}</div>
                    <div className="text-[11px] text-white/75">{selectedMap.desc}</div>
                  </div>
                </div>
              </div>

              {/* Map switcher & offline tile caching demo */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#a1a7b3] mb-1">
                    Preview 5 of 10 built-in open layers
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
                    {REAL_MAP_PREVIEWS.map((m, idx) => {
                      const active = idx === mapIdx;
                      return (
                        <button
                          key={m.id}
                          onClick={() => setMapIdx(idx)}
                          className={`p-3 rounded-xl border text-left transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                            active
                              ? 'bg-white/[0.08] border-white/30 text-white'
                              : 'bg-[#07080b] border-white/[0.07] text-[#a1a7b3] hover:text-white'
                          }`}
                        >
                          <div className="text-xs font-semibold">{m.name}</div>
                          <div className="text-[11px] text-[#8b919d] truncate">{m.tag}</div>
                        </button>
                      );
                    })}
                    <div className="p-3 rounded-xl border border-dashed border-white/[0.1] bg-[#07080b]/60 flex flex-col justify-center">
                      <div className="text-xs font-medium text-[#f4f4f2]">+5 more layers</div>
                      <div className="text-[11px] text-[#8b919d]">Hybrid, Liberty, Bright, Mono, Light</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#07080b] border border-white/[0.07] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#f4f4f2]">Viewport offline pin</span>
                    <span className="text-[#8b919d] font-mono-num">
                      {cacheState === 'ready'
                        ? '64 / 64 tiles saved'
                        : cacheState === 'caching'
                          ? `${cachedTilesCount} / 64 tiles`
                          : 'IndexedDB store'}
                    </span>
                  </div>
                  <button
                    onClick={() => setCacheState(cacheState === 'ready' ? 'idle' : 'caching')}
                    className="w-full h-10 rounded-xl bg-[#f4f4f2] hover:bg-white text-[#060709] text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                  >
                    {cacheState === 'ready' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Cached Offline · Ready without signal</span>
                      </>
                    ) : cacheState === 'caching' ? (
                      <span>Caching viewport tiles…</span>
                    ) : (
                      <>
                        <DownloadCloud className="w-3.5 h-3.5" />
                        <span>Pin Current Map Offline</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'reels' && (
            <motion.div
              key="reels"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
            >
              {/* 9:16 Export Stage */}
              <div className="lg:col-span-6 flex justify-center py-2">
                <div
                  className={`w-[210px] h-[332px] rounded-[26px] border p-4 flex flex-col justify-between relative overflow-hidden shadow-2xl ${
                    reelTemplate === 'sand'
                      ? 'bg-[#f4f1ea] text-[#111214] border-black/15'
                      : reelTemplate === 'clear'
                        ? 'border-white/25 text-white'
                        : reelTemplate === 'split'
                          ? 'bg-gradient-to-br from-[#0e1017] to-[#191d28] text-white border-white/15'
                          : 'bg-gradient-to-b from-[#13161f] to-[#08090d] text-white border-white/15'
                  }`}
                  style={
                    reelTemplate === 'clear'
                      ? {
                          backgroundImage:
                            'linear-gradient(45deg, #1b1e26 25%, transparent 25%), linear-gradient(-45deg, #1b1e26 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b1e26 75%), linear-gradient(-45deg, transparent 75%, #1b1e26 75%)',
                          backgroundSize: '16px 16px',
                          backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                          backgroundColor: '#12141a',
                        }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between text-[10px] font-medium opacity-75">
                    <span>STRIDE · 1080×1920</span>
                    <span>{reelTemplate === 'clear' ? 'ALPHA PNG' : 'REPLAY'}</span>
                  </div>

                  <svg key={reelReplayKey} viewBox="0 0 180 120" className="w-full h-28">
                    <motion.path
                      d="M 18 96 C 48 94, 56 32, 96 38 C 132 44, 134 78, 164 20"
                      fill="none"
                      stroke={reelTemplate === 'sand' ? '#d9481d' : '#f24b1d'}
                      strokeWidth="4.2"
                      strokeLinecap="round"
                      initial={shouldReduceMotion ? undefined : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </svg>

                  {reelTemplate === 'corner' ? (
                    <div className="self-end text-right">
                      <div className="font-display text-2xl font-bold leading-none">8.42 km</div>
                      <div className="text-[10px] opacity-75 mt-1">4:41 /km · 39:26</div>
                    </div>
                  ) : reelTemplate === 'split' ? (
                    <div className="grid grid-cols-2 gap-2 border-t border-white/15 pt-2.5">
                      <div>
                        <div className="text-[9px] uppercase opacity-65">Dist</div>
                        <div className="font-display text-xl font-bold leading-none">8.42</div>
                      </div>
                      <div>
                        <div className="text-[9px] uppercase opacity-65">Pace</div>
                        <div className="font-display text-xl font-bold leading-none">4:41</div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="font-display text-3xl font-bold leading-none">8.42 km</div>
                      <div className="text-[11px] opacity-75 mt-1">4:41 /km · 39:26 · +84 m</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Template Picker & Replay Control */}
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <div className="text-xs font-medium text-[#f24b1d] mb-1">Zero separate editor apps</div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-[#f4f4f2]">
                    Transparent Reels PNGs &amp; downloadable replay clips.
                  </h3>
                  <p className="text-sm text-[#9ca2ae] leading-relaxed mt-2">
                    Pick from 5 1080×1920 layouts directly in your activity logbook—including a true alpha-channel overlay you can drop straight onto your camera footage.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {REEL_TEMPLATES.map((tpl) => {
                    const active = reelTemplate === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        onClick={() => setReelTemplate(tpl.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                          active
                            ? 'bg-white/[0.1] border-white/30 text-white'
                            : 'bg-[#07080b] border-white/[0.07] text-[#a1a7b3] hover:text-white'
                        }`}
                      >
                        <div className="text-xs font-semibold">{tpl.name}</div>
                        <div className="text-[10px] text-[#8b919d] truncate">{tpl.desc}</div>
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => setReelReplayKey((k) => k + 1)}
                  className="h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-semibold text-[#f4f4f2] inline-flex items-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Replay Route Animation</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

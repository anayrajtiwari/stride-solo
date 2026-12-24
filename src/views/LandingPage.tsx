import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Download,
  DownloadCloud,
  FileCode2,
  RotateCcw,
  X,
} from 'lucide-react';
import { APP_VERSION_FALLBACK } from '../lib/constants';
import { HeroCanvas } from '../components/landing/HeroCanvas';
import { LiveMapStage } from '../components/landing/LiveMapStage';

interface LandingPageProps {
  onOpenWebApp: () => void;
}

type ReelTemplate = 'obsidian' | 'clear' | 'corner' | 'sand' | 'split';

const APK_SHA256_SHORT = 'ab0ca0e2…4a26f8';
const APK_SHA256_FULL = 'ab0ca0e23bb9c4810acbbe6db1f601837fa23a0d246ffd0fc0eeb34cd94a26f8';

// Deterministic pace waveform comparison for Chapter 01
const WAVE_POINTS = Array.from({ length: 48 }, (_, i) => {
  const x = 16 + (i / 47) * 428;
  const smoothY = 104 - Math.sin(i * 0.19) * 18 - Math.cos(i * 0.08) * 12;
  const jitter = ((i % 7 === 0 ? 34 : 11) * Math.sin(i * 4.3));
  const rawY = Math.max(22, Math.min(168, smoothY + jitter));
  return { x, smoothY, rawY };
});

const SMOOTH_WAVE_D = WAVE_POINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.smoothY.toFixed(1)}`).join(' ');
const RAW_WAVE_D = WAVE_POINTS.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.rawY.toFixed(1)}`).join(' ');

// Live tile stacks from verified zero-key open servers in src/lib/maps.ts (Golden Gate Park z=14 x=2617 y=6332)
const TILE_STACKS = [
  {
    name: 'Trails · CyclOSM',
    note: 'Default boot layer',
    tile: 'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/14/2617/6332.png',
    fallback: 'linear-gradient(135deg,#bfdbfe,#fed7aa)',
  },
  {
    name: 'Topo · OpenTopoMap',
    note: 'Elevation contours',
    tile: 'https://a.tile.opentopomap.org/14/2617/6332.png',
    fallback: 'linear-gradient(135deg,#d1fae5,#fde68a)',
  },
  {
    name: 'Satellite · Esri Imagery',
    note: 'Aerial recon layer',
    tile: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/6332/2617',
    fallback: 'linear-gradient(135deg,#14532d,#27272a)',
  },
  {
    name: 'Dark · Carto Obsidian',
    note: 'Low-glare night mode',
    tile: 'https://a.basemaps.cartocdn.com/dark_all/14/2617/6332.png',
    fallback: 'linear-gradient(135deg,#0b0d12,#1e2430)',
  },
];

const REEL_TEMPLATES: Array<{ id: ReelTemplate; name: string; tag: string }> = [
  { id: 'obsidian', name: 'Obsidian', tag: 'Matte editorial dark' },
  { id: 'clear', name: 'Clear Alpha', tag: 'Transparent PNG layer' },
  { id: 'corner', name: 'Corner HUD', tag: 'Minimal edge telemetry' },
  { id: 'sand', name: 'Warm Sand', tag: 'Daylight stone card' },
  { id: 'split', name: 'Split Bar', tag: 'Vertical pace split' },
];

export function LandingPage({ onOpenWebApp }: LandingPageProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const [downloaded, setDownloaded] = useState(false);
  const [showInstallTip, setShowInstallTip] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  // Interactive Chapter states
  const [showRawWave, setShowRawWave] = useState(true);
  const [cacheState, setCacheState] = useState<'idle' | 'caching' | 'ready'>('idle');
  const [cachedCount, setCachedCount] = useState(0);
  const [reelTpl, setReelTpl] = useState<ReelTemplate>('obsidian');
  const [replaySeed, setReplaySeed] = useState(0);

  const { scrollYProgress } = useScroll({ container: scrollRef });
  const heroShiftY = useTransform(scrollYProgress, [0, 0.25], [0, shouldReduceMotion ? 0 : -24]);

  useEffect(() => {
    if (cacheState !== 'caching') return;
    setCachedCount(0);
    const id = window.setInterval(() => {
      setCachedCount((n) => {
        if (n >= 64) {
          window.clearInterval(id);
          setCacheState('ready');
          return 64;
        }
        return n + 8;
      });
    }, 80);
    return () => window.clearInterval(id);
  }, [cacheState]);

  const handleDownloadApk = () => {
    setDownloaded(true);
    setShowInstallTip(true);
    window.setTimeout(() => setDownloaded(false), 3500);
  };

  const handleCopySha = async () => {
    try {
      await navigator.clipboard.writeText(APK_SHA256_FULL);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2200);
    } catch {
      // Clipboard API unavailable
    }
  };

  const cacheProgressPct = useMemo(() => Math.round((cachedCount / 64) * 100), [cachedCount]);

  return (
    <div
      ref={scrollRef}
      className="h-full w-full scroll-area bg-[#ffffff] text-[#0b0c0f] selection:bg-[#f24b1d]/15"
    >
      {/* Minimal Gallery Header */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-xl border-b border-black/[0.06]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            className="flex items-center gap-2 sm:gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
          >
            <img src="/icon.svg" alt="Stride" className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl shadow-sm" />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0b0c0f]">Stride</span>
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#545863]">
            <a href="#live-map" className="hover:text-[#0b0c0f] transition-colors">
              Live Map
            </a>
            <a href="#signal-chapter" className="hover:text-[#0b0c0f] transition-colors">
              Signal
            </a>
            <a href="#offline-chapter" className="hover:text-[#0b0c0f] transition-colors">
              Offline Maps
            </a>
            <a href="#reels-chapter" className="hover:text-[#0b0c0f] transition-colors">
              Reels Studio
            </a>
            <a
              href="https://github.com/anayrajtiwari/stride-solo"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#0b0c0f] transition-colors"
            >
              GitHub <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              onClick={onOpenWebApp}
              className="h-9 px-2.5 sm:px-4 rounded-full text-xs sm:text-[13px] font-medium text-[#3f434d] hover:text-[#0b0c0f] hover:bg-black/[0.04] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
            >
              Web app
            </button>
            <a
              href="/Stride.apk"
              download="Stride.apk"
              onClick={handleDownloadApk}
              className="h-9 px-3 sm:px-4 rounded-full bg-[#0b0c0f] hover:bg-[#23262e] text-white text-xs sm:text-[13px] font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] focus-visible:ring-offset-2"
            >
              {downloaded ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Download className="w-3.5 h-3.5" />}
              <span>{downloaded ? 'Downloading…' : 'Download APK'}</span>
            </a>
          </div>
        </div>
        <motion.div
          style={{ scaleX: scrollYProgress, transformOrigin: '0% 50%' }}
          className="h-[1.5px] bg-[#0b0c0f]"
        />
      </header>

      {/* Gallery-White Particle Field Hero */}
      <section id="top" className="relative overflow-hidden bg-white">
        <HeroCanvas />

        <motion.div
          style={{ y: heroShiftY }}
          className="relative z-10 max-w-5xl mx-auto px-4 sm:px-8 pt-12 pb-10 sm:pt-28 sm:pb-16 text-center flex flex-col items-center"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5c616d] mb-4 sm:mb-6">
            Stride {APP_VERSION_FALLBACK} · Android &amp; Web
          </p>

          <h1 className="font-display text-[42px] sm:text-7xl lg:text-[86px] font-bold tracking-[-0.045em] leading-[0.95] sm:leading-[0.94] text-[#0b0c0f] max-w-4xl">
            Every mile, uninterrupted.
          </h1>

          <p className="text-[15px] sm:text-[20px] text-[#4e535e] leading-[1.55] mt-4 sm:mt-6 max-w-2xl font-normal">
            A private GPS tracker for runners and cyclists. Smooths signal drift in real time, caches 10 open maps offline, plots VIBGYOR routes, and exports 9:16 Reels directly on your phone.
          </p>

          {/* Signature Black Pill CTA */}
          <div className="flex flex-col sm:flex-row w-full sm:w-auto items-center justify-center gap-2.5 sm:gap-3 mt-7 sm:mt-9">
            <a
              href="/Stride.apk"
              download="Stride.apk"
              onClick={handleDownloadApk}
              className="group h-12 sm:h-13 w-full sm:w-auto px-7 sm:px-8 rounded-full bg-[#0b0c0f] hover:bg-[#23262e] text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-[0_14px_34px_-12px_rgba(11,12,15,0.45)] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] focus-visible:ring-offset-2"
            >
              {downloaded ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Download className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
              )}
              <span>{downloaded ? 'Downloading Stride.apk…' : 'Download APK'}</span>
              <span className="text-xs font-medium text-white/60 pl-2 border-l border-white/20">
                16 MB
              </span>
            </a>

            <button
              onClick={onOpenWebApp}
              className="h-12 sm:h-13 w-full sm:w-auto px-7 rounded-full bg-white/90 hover:bg-[#f4f5f6] border border-black/[0.14] text-sm font-medium text-[#0b0c0f] inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
            >
              <span>Open Web App</span>
              <ArrowRight className="w-4 h-4 text-[#5c616d]" />
            </button>
          </div>

          {/* Grounded Build Verification Line */}
          <div className="mt-5 sm:mt-6 flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-5 gap-y-1.5 text-xs text-[#5c616d]">
            <span>Android 8.0+</span>
            <span aria-hidden="true">·</span>
            <span>No login or account</span>
            <span aria-hidden="true">·</span>
            <button
              onClick={handleCopySha}
              title={APK_SHA256_FULL}
              className="inline-flex items-center gap-1.5 hover:text-[#0b0c0f] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>{copiedHash ? 'SHA-256 copied' : `SHA-256 ${APK_SHA256_SHORT}`}</span>
            </button>
          </div>

          {/* Non-blocking Android Sideload Guide triggered on Download Click */}
          <AnimatePresence>
            {showInstallTip && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.2 }}
                className="mt-6 sm:mt-7 w-full max-w-xl rounded-2xl bg-[#f7f7f5] border border-black/[0.1] px-4 sm:px-5 py-3.5 text-left flex items-start justify-between gap-3 sm:gap-4"
              >
                <div className="text-xs text-[#3f434d] leading-relaxed">
                  <div className="font-semibold text-[#0b0c0f] mb-0.5">Installing Stride.apk</div>
                  <div>
                    1. Open <span className="font-medium text-[#0b0c0f]">Stride.apk</span> from your downloads bar.{' '}
                    2. Permit browser installs once if Android asks.{' '}
                    3. Launch — CyclOSM Trails loads immediately with zero sign-up.
                  </div>
                </div>
                <button
                  onClick={() => setShowInstallTip(false)}
                  aria-label="Dismiss install guide"
                  className="p-1 rounded-lg text-[#5c616d] hover:text-[#0b0c0f] hover:bg-black/[0.06]"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Live Interactive MapLibre Stage */}
        <div id="live-map" className="relative z-10 max-w-6xl mx-auto px-3 sm:px-8 pb-14 sm:pb-28">
          <LiveMapStage />
        </div>
      </section>

      {/* Chapter 01 — Signal Integrity */}
      <section
        id="signal-chapter"
        className="bg-[#f7f7f5] border-t border-black/[0.08] py-14 sm:py-28"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
          <div className="lg:col-span-5 space-y-4">
            <div className="text-xs font-semibold tracking-[0.14em] uppercase text-[#f24b1d]">
              01 · Signal Pipeline
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] text-[#0b0c0f]">
              Clean pace even under dense trees and glass.
            </h2>
            <p className="text-[15px] sm:text-base text-[#4e535e] leading-relaxed">
              Phone GPS jumps laterally between reflections. Stride fuses raw coordinates with a 2D Kalman state model and hardware Doppler velocity, rejects unnatural speed spikes, and automatically pauses recording whenever you stop moving.
            </p>
            <div className="pt-2">
              <button
                onClick={() => setShowRawWave((v) => !v)}
                className="h-10 px-5 rounded-full bg-white hover:bg-[#ededeb] border border-black/[0.12] text-xs font-semibold text-[#0b0c0f] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
              >
                {showRawWave ? 'Hide raw multipath jitter' : 'Compare against raw GPS'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl sm:rounded-3xl bg-white border border-black/[0.08] p-4 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-[#5c616d] mb-3 sm:mb-4">
              <span className="font-medium text-[#0b0c0f]">Instantaneous pace response (min/km)</span>
              <span className="font-mono-num">Kalman 2D vs raw sensor</span>
            </div>
            <svg viewBox="0 0 460 190" className="w-full h-36 sm:h-52">
              <g stroke="rgba(11,12,15,0.06)" strokeWidth="1">
                <line x1="16" y1="45" x2="444" y2="45" />
                <line x1="16" y1="95" x2="444" y2="95" />
                <line x1="16" y1="145" x2="444" y2="145" />
              </g>
              {showRawWave && (
                <path
                  d={RAW_WAVE_D}
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="1.6"
                  strokeDasharray="4 4"
                  strokeOpacity="0.75"
                />
              )}
              <path
                d={SMOOTH_WAVE_D}
                fill="none"
                stroke="#f24b1d"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/[0.07] text-xs text-[#5c616d]">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-[#0b0c0f] font-medium">
                  <span className="w-3 h-0.5 bg-[#f24b1d] inline-block" /> Stabilized line
                </span>
                {showRawWave && (
                  <span className="inline-flex items-center gap-1.5 text-[#b45309]">
                    <span className="w-3 h-0.5 border-b border-dashed border-[#d97706] inline-block" /> Raw sensor spikes
                  </span>
                )}
              </div>
              <span className="font-mono-num">Auto-pause &lt; 0.45 m/s</span>
            </div>
          </div>
        </div>
      </section>

      {/* Chapter 02 — Offline Cartography */}
      <section
        id="offline-chapter"
        className="bg-white border-t border-black/[0.08] py-14 sm:py-28"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
          {/* Interactive Tile Gallery */}
          <div className="lg:col-span-7 order-2 lg:order-1 space-y-3.5 sm:space-y-4">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
              {TILE_STACKS.map((layer) => (
                <div
                  key={layer.name}
                  className="rounded-2xl border border-black/[0.08] overflow-hidden bg-[#f7f7f5]"
                >
                  <div
                    className="h-28 sm:h-40 relative overflow-hidden"
                    style={{ background: layer.fallback }}
                  >
                    <img
                      src={layer.tile}
                      alt={layer.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="px-3 sm:px-3.5 py-2 sm:py-2.5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-0.5">
                    <span className="text-xs font-semibold text-[#0b0c0f] truncate">{layer.name}</span>
                    <span className="text-[11px] text-[#5c616d] truncate">{layer.note}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-[#f7f7f5] border border-black/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0b0c0f]">IndexedDB offline tile store</span>
                  <span className="font-mono-num text-[#5c616d]">
                    {cacheState === 'ready'
                      ? '64 / 64 tiles pinned'
                      : cacheState === 'caching'
                        ? `${cacheProgressPct}%`
                        : 'Zero API keys'}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-black/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[#0b0c0f] transition-all duration-150"
                    style={{ width: cacheState === 'idle' ? '0%' : `${cacheProgressPct}%` }}
                  />
                </div>
              </div>
              <button
                onClick={() => setCacheState(cacheState === 'ready' ? 'idle' : 'caching')}
                className="shrink-0 h-10 px-4 rounded-full bg-[#0b0c0f] hover:bg-[#23262e] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
              >
                {cacheState === 'ready' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Offline Ready</span>
                  </>
                ) : (
                  <>
                    <DownloadCloud className="w-3.5 h-3.5" />
                    <span>{cacheState === 'caching' ? 'Pinning tiles…' : 'Pin Viewport Offline'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
            <div className="text-xs font-semibold tracking-[0.14em] uppercase text-[#f24b1d]">
              02 · Open Cartography
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] text-[#0b0c0f]">
              Ten verified open maps. Zero API keys.
            </h2>
            <p className="text-[15px] sm:text-base text-[#4e535e] leading-relaxed">
              Stride boots directly onto CyclOSM Trails so cycleways, footpaths, and elevation cues appear immediately. Switch freely across Topo, Satellite, Hybrid, Dark, OpenFreeMap vectors, or pin any viewport offline before losing signal.
            </p>
          </div>
        </div>
      </section>

      {/* Chapter 03 — Post-Run Reels Studio */}
      <section
        id="reels-chapter"
        className="bg-[#f7f7f5] border-t border-black/[0.08] py-14 sm:py-28"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="text-xs font-semibold tracking-[0.14em] uppercase text-[#f24b1d]">
              03 · Reels Studio
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] text-[#0b0c0f]">
              Story-grade exports without third-party clutter.
            </h2>
            <p className="text-[15px] sm:text-base text-[#4e535e] leading-relaxed">
              Download an animated 9:16 replay video directly from your logbook, or export 1080×1920 overlay cards—including transparent alpha PNGs built to drop straight onto mobile video timelines.
            </p>

            <div className="flex flex-wrap gap-2">
              {REEL_TEMPLATES.map((t) => {
                const active = reelTpl === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setReelTpl(t.id)}
                    className={`px-3.5 py-2 rounded-full text-xs font-medium border transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                      active
                        ? 'bg-[#0b0c0f] text-white border-[#0b0c0f]'
                        : 'bg-white text-[#3f434d] border-black/[0.1] hover:border-black/25'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>

            <div>
              <button
                onClick={() => setReplaySeed((s) => s + 1)}
                className="h-10 px-4 rounded-full bg-white hover:bg-[#ededeb] border border-black/[0.12] text-xs font-semibold text-[#0b0c0f] inline-flex items-center gap-2 active:scale-[0.98] transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Route Animation</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 flex justify-center">
            <div className="rounded-2xl sm:rounded-3xl bg-white border border-black/[0.08] p-5 sm:p-10 w-full flex justify-center">
              <div
                className={`w-[216px] h-[368px] sm:w-[232px] sm:h-[396px] rounded-[28px] sm:rounded-[30px] border p-5 flex flex-col justify-between relative overflow-hidden shadow-[0_24px_60px_-20px_rgba(11,12,15,0.28)] ${
                  reelTpl === 'sand'
                    ? 'bg-[#f4f1ea] text-[#111214] border-black/15'
                    : reelTpl === 'clear'
                      ? 'text-white border-black/20'
                      : 'bg-[#0b0c0f] text-white border-black/20'
                }`}
                style={
                  reelTpl === 'clear'
                    ? {
                        backgroundImage:
                          'linear-gradient(45deg, #272b36 25%, transparent 25%), linear-gradient(-45deg, #272b36 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #272b36 75%), linear-gradient(-45deg, transparent 75%, #272b36 75%)',
                        backgroundSize: '18px 18px',
                        backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
                        backgroundColor: '#1b1f28',
                      }
                    : reelTpl === 'obsidian' || reelTpl === 'corner' || reelTpl === 'split'
                      ? {
                          backgroundImage:
                            'linear-gradient(to bottom, rgba(11,12,15,0.58), rgba(11,12,15,0.9)), url(https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/14/6332/2617)',
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }
                      : undefined
                }
              >
                <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase opacity-80">
                  <span>Stride · 1080×1920</span>
                  <span>{reelTpl === 'clear' ? 'Transparent PNG' : 'MP4 / WebM'}</span>
                </div>

                <svg key={replaySeed} viewBox="0 0 180 130" className="w-full h-32">
                  <motion.path
                    d="M 18 104 C 48 102, 58 34, 96 42 C 134 50, 136 82, 166 20"
                    fill="none"
                    stroke={reelTpl === 'sand' ? '#d9481d' : '#f24b1d'}
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    initial={shouldReduceMotion ? undefined : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                  />
                </svg>

                {reelTpl === 'corner' ? (
                  <div className="self-end text-right">
                    <div className="font-display text-3xl font-bold leading-none">8.42 km</div>
                    <div className="text-[11px] opacity-80 mt-1">4:41 /km · 39:26</div>
                  </div>
                ) : reelTpl === 'split' ? (
                  <div className="grid grid-cols-2 gap-3 border-t border-white/20 pt-3">
                    <div>
                      <div className="text-[9px] uppercase tracking-wider opacity-70">Distance</div>
                      <div className="font-display text-2xl font-bold leading-none mt-0.5">8.42</div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase tracking-wider opacity-70">Avg Pace</div>
                      <div className="font-display text-2xl font-bold leading-none mt-0.5">4:41</div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="font-display text-4xl font-bold leading-none">8.42 km</div>
                    <div className="text-xs opacity-80 mt-1.5">4:41 /km · 39:26 · +84 m</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Specification Strip */}
      <section className="bg-white border-t border-black/[0.08] py-12 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
          <div>
            <div className="text-xs font-medium text-[#5c616d]">Package</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-[#0b0c0f] mt-1">16 MB</div>
            <div className="text-xs text-[#4e535e] mt-1">Signed Android APK · Silent OTA</div>
          </div>
          <div>
            <div className="text-xs font-medium text-[#5c616d]">Accounts</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-[#0b0c0f] mt-1">None</div>
            <div className="text-xs text-[#4e535e] mt-1">100% local IndexedDB storage</div>
          </div>
          <div>
            <div className="text-xs font-medium text-[#5c616d]">Sports &amp; Routing</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-[#0b0c0f] mt-1">Run &amp; Cycle</div>
            <div className="text-xs text-[#4e535e] mt-1">VIBGYOR multi-route pathfinder</div>
          </div>
          <div>
            <div className="text-xs font-medium text-[#5c616d]">Portable Exports</div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-[#0b0c0f] mt-1">GPX · JSON</div>
            <div className="text-xs text-[#4e535e] mt-1">GeoJSON, GPX 1.1 &amp; Reels PNG</div>
          </div>
        </div>
      </section>

      {/* Concluding Gallery Download Band */}
      <section className="bg-[#f7f7f5] border-t border-black/[0.08] py-16 sm:py-28 px-4 sm:px-8 text-center">
        <div className="max-w-3xl mx-auto">
          <h2 className="font-display text-[34px] sm:text-6xl font-bold tracking-[-0.04em] leading-[1.02] sm:leading-[0.98] text-[#0b0c0f]">
            Ready when you step outside.
          </h2>
          <p className="text-[15px] sm:text-base text-[#4e535e] mt-3.5 sm:mt-4 max-w-md mx-auto">
            Download the Android APK directly or start logging right inside your browser.
          </p>
          <div className="flex flex-col sm:flex-row w-full sm:w-auto items-center justify-center gap-2.5 sm:gap-3 mt-7 sm:mt-8">
            <a
              href="/Stride.apk"
              download="Stride.apk"
              onClick={handleDownloadApk}
              className="h-12 w-full sm:w-auto px-8 rounded-full bg-[#0b0c0f] hover:bg-[#23262e] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
            >
              <Download className="w-4 h-4" />
              <span>Download Stride.apk</span>
            </a>
            <button
              onClick={onOpenWebApp}
              className="h-12 w-full sm:w-auto px-7 rounded-full bg-white hover:bg-[#ededeb] border border-black/[0.14] text-sm font-medium text-[#0b0c0f] inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
            >
              <span>Open Web App</span>
              <ArrowRight className="w-4 h-4 text-[#5c616d]" />
            </button>
          </div>
        </div>
      </section>

      {/* Minimal Gallery Footer */}
      <footer className="bg-white border-t border-black/[0.08] py-7 sm:py-8 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5c616d]">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="Stride" className="w-5 h-5 rounded-md" />
            <span>Stride · v{APP_VERSION_FALLBACK}</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="/Stride.apk" download="Stride.apk" className="hover:text-[#0b0c0f] transition-colors">
              Android APK
            </a>
            <button onClick={onOpenWebApp} className="hover:text-[#0b0c0f] transition-colors">
              Web App
            </button>
            <a
              href="https://github.com/anayrajtiwari/stride-solo"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0b0c0f] transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

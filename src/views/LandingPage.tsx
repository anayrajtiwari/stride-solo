import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Bike,
  Check,
  Compass,
  Download,
  Film,
  Footprints,
  Layers,
  MapPin,
  Shield,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { APP_VERSION_FALLBACK } from '../lib/constants';

interface LandingPageProps {
  onOpenWebApp: () => void;
}

// Deterministic organic park loop for interactive hero & Kalman comparison preview
const ROUTE_POINTS: Array<[number, number, number, number]> = Array.from({ length: 72 }, (_, i) => {
  const t = (i / 71) * Math.PI * 2;
  const r = 1 + 0.16 * Math.sin(3 * t + 0.4) + 0.08 * Math.cos(2 * t - 0.6);
  const cx = 210 + Math.cos(t) * 145 * r;
  const cy = 140 + Math.sin(t) * 86 * r;
  // Deterministic jitter for Raw GPS comparison
  const jx = Math.sin(i * 17.3) * (i % 13 === 0 ? 22 : 6.5);
  const jy = Math.cos(i * 11.7) * (i % 13 === 0 ? 19 : 6.5);
  return [cx, cy, cx + jx, cy + jy];
});

const SMOOTH_D = ROUTE_POINTS.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
const RAW_D = ROUTE_POINTS.map(([, , rx, ry], i) => `${i === 0 ? 'M' : 'L'} ${rx.toFixed(1)} ${ry.toFixed(1)}`).join(' ');

const SHOWCASE_TABS = [
  { id: 'routes', label: 'VIBGYOR Routing' },
  { id: 'maps', label: '10 Open Maps' },
  { id: 'reels', label: 'Reels Studio' },
] as const;

const VIBGYOR_DEMO_PATHS = [
  {
    label: 'Shortest · 3.4 km',
    color: '#8b5cf6',
    d: 'M 52 212 C 110 198, 172 150, 232 132 C 288 116, 332 90, 378 66',
    eta: '18 min',
  },
  {
    label: 'Balanced · 3.9 km',
    color: '#16a34a',
    d: 'M 52 212 C 88 142, 165 110, 230 112 C 296 114, 336 92, 378 66',
    eta: '21 min',
  },
  {
    label: 'Scenic · 4.6 km',
    color: '#ef4444',
    d: 'M 52 212 C 92 232, 200 236, 266 196 C 326 160, 354 114, 378 66',
    eta: '25 min',
  },
];

const MAP_SWATCHES = [
  { name: 'Trails', sub: 'Default · CyclOSM paths', grad: 'linear-gradient(135deg,#bfdbfe,#fed7aa)' },
  { name: 'Topo', sub: 'Contours & peaks', grad: 'linear-gradient(135deg,#d1fae5,#fde68a)' },
  { name: 'Satellite', sub: 'Aerial imagery', grad: 'linear-gradient(135deg,#14532d,#27272a)' },
  { name: 'Dark', sub: 'Night high-contrast', grad: 'linear-gradient(135deg,#0b0d12,#1e2430)' },
  { name: 'Liberty', sub: 'Crisp vector streets', grad: 'linear-gradient(135deg,#dbeafe,#bbf7d0)' },
];

export function LandingPage({ onOpenWebApp }: LandingPageProps) {
  const [downloaded, setDownloaded] = useState(false);
  const [showRaw, setShowRaw] = useState(true);
  const [activeTab, setActiveTab] = useState<(typeof SHOWCASE_TABS)[number]['id']>('routes');
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [selectedMapIdx, setSelectedMapIdx] = useState(0);
  const [mousePos, setMousePos] = useState({ x: 50, y: 30 });
  const heroRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress } = useScroll();
  const heroY = useTransform(scrollYProgress, [0, 0.25], [0, -32]);

  // Subtle interactive ambient light tracking mouse
  const handleHeroMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMousePos({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    });
  };

  // Animated progress counter along hero path
  const [traceStep, setTraceStep] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      setTraceStep((s) => (s + 1) % ROUTE_POINTS.length);
    }, 85);
    return () => window.clearInterval(id);
  }, []);

  const headPt = ROUTE_POINTS[traceStep];
  const liveDist = useMemo(() => (1.2 + (traceStep / ROUTE_POINTS.length) * 4.8).toFixed(2), [traceStep]);
  const livePace = useMemo(() => {
    const sec = Math.round(272 + Math.sin(traceStep * 0.22) * 14);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }, [traceStep]);

  const handleDownloadApk = () => {
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3500);
  };

  return (
    <div className="h-full w-full scroll-area bg-[#060709] text-[#f4f4f2] selection:bg-[#f24b1d]/30">
      {/* Top Minimal Sticky Header */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#060709]/78 border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="Stride" className="w-8 h-8 rounded-xl" />
            <span className="font-display text-lg font-bold tracking-tight">Stride</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#8b919d]">
            <a href="#precision" className="hover:text-[#f4f4f2] transition-colors">Precision</a>
            <a href="#routing" className="hover:text-[#f4f4f2] transition-colors">Routing</a>
            <a href="#studio" className="hover:text-[#f4f4f2] transition-colors">Reels Studio</a>
            <a
              href="https://github.com/anayrajtiwari/stride-solo"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#f4f4f2] transition-colors"
            >
              GitHub <ArrowUpRight className="w-3 h-3" />
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenWebApp}
              className="h-9 px-3.5 rounded-full text-xs font-medium text-[#c8ccd4] hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              Web app
            </button>
            <a
              href="/Stride.apk"
              download="Stride.apk"
              onClick={handleDownloadApk}
              className="h-9 px-4 rounded-full bg-[#f4f4f2] hover:bg-white text-[#060709] text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95"
            >
              {downloaded ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Download className="w-3.5 h-3.5" />}
              <span>{downloaded ? 'Downloading…' : 'Download APK'}</span>
            </a>
          </div>
        </div>
      </header>

      {/* Immersive Dynamic Hero */}
      <section
        id="top"
        ref={heroRef}
        onMouseMove={handleHeroMove}
        className="relative overflow-hidden border-b border-white/[0.06]"
      >
        {/* Interactive subtle radial light following cursor */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            background: `radial-gradient(640px circle at ${mousePos.x}% ${mousePos.y}%, rgba(242,75,29,0.13), transparent 60%)`,
          }}
        />

        <motion.div
          style={{ y: heroY }}
          className="relative max-w-6xl mx-auto px-5 pt-14 pb-16 sm:pt-20 sm:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center"
        >
          {/* Left: Authoritative Editorial Copy + Download CTA */}
          <div className="lg:col-span-6">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.09] text-[11px] font-medium text-[#b4b8c2] mb-6"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#f24b1d]" />
              <span>v{APP_VERSION_FALLBACK} for Android · Free &amp; Open Maps</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-5xl sm:text-6xl lg:text-[68px] font-bold tracking-tight leading-[0.98] text-[#f4f4f2]"
            >
              Track every mile.
              <br />
              <span className="text-[#8b919d]">Own every map.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="text-base sm:text-lg text-[#9ca2ae] leading-relaxed mt-5 max-w-xl"
            >
              A fast, zero-login GPS instrument for solo runners and cyclists. Smooths noisy signal drift, downloads trail maps offline, maps multi-color routes, and renders ready-to-post Reels overlays on your device.
            </motion.p>

            {/* Primary Download & Web App CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-wrap items-center gap-3 mt-8"
            >
              <a
                href="/Stride.apk"
                download="Stride.apk"
                onClick={handleDownloadApk}
                className="group h-13 px-7 rounded-full bg-[#f4f4f2] hover:bg-white text-[#060709] text-sm font-semibold inline-flex items-center gap-2.5 shadow-[0_12px_36px_rgba(244,244,242,0.16)] active:scale-[0.98] transition-all"
              >
                {downloaded ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Download className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
                )}
                <span>{downloaded ? 'Downloading Stride.apk…' : 'Download APK for Android'}</span>
              </a>

              <button
                onClick={onOpenWebApp}
                className="h-13 px-6 rounded-full bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.11] text-sm font-medium text-[#f4f4f2] inline-flex items-center gap-2 active:scale-[0.98] transition-all"
              >
                <span>Launch Web App</span>
                <ArrowRight className="w-4 h-4 text-[#8b919d]" />
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.25 }}
              className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#727885]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" /> Android 8.0+ · 16 MB
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" /> No account · Local IndexedDB
              </span>
              <span>Silent OTA updates</span>
            </motion.div>
          </div>

          {/* Right: Live Dynamic Interactive Telemetry Stage */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <div className="rounded-[28px] bg-[#0c0e13] border border-white/[0.09] p-4 sm:p-5 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.85)]">
              {/* Interactive Preview Switcher */}
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.07]">
                <div className="flex items-center gap-1.5 p-1 rounded-full bg-white/[0.04] border border-white/[0.06]">
                  {SHOWCASE_TABS.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all ${
                          active ? 'bg-[#f4f4f2] text-[#060709]' : 'text-[#8b919d] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#8b919d] tabular-nums">
                  <Footprints className="w-3.5 h-3.5 text-[#f24b1d]" />
                  <span>{liveDist} km</span>
                  <span>·</span>
                  <span>{livePace} /km</span>
                </div>
              </div>

              {/* Stage Canvas */}
              <div className="mt-4 rounded-2xl bg-[#07080b] border border-white/[0.06] overflow-hidden relative h-[280px] sm:h-[300px]">
                {activeTab === 'routes' && (
                  <div className="h-full w-full flex flex-col justify-between p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#c8ccd4] font-medium">
                        <MapPin className="w-3.5 h-3.5 text-[#8b5cf6]" />
                        Multi-route pathfinder
                      </span>
                      <span className="text-[11px] text-[#8b919d]">Violet = shortest · Red = longest</span>
                    </div>

                    <svg viewBox="0 0 430 260" className="w-full flex-1">
                      {VIBGYOR_DEMO_PATHS.map((p, idx) => {
                        const isSel = idx === selectedRouteIdx;
                        return (
                          <g key={p.label} className="cursor-pointer" onClick={() => setSelectedRouteIdx(idx)}>
                            {isSel && (
                              <path d={p.d} fill="none" stroke={p.color} strokeWidth="10" strokeOpacity="0.24" strokeLinecap="round" />
                            )}
                            <path
                              d={p.d}
                              fill="none"
                              stroke={p.color}
                              strokeWidth={isSel ? '4.5' : '2.8'}
                              strokeOpacity={isSel ? 1 : 0.55}
                              strokeLinecap="round"
                            />
                          </g>
                        );
                      })}
                      <circle cx="52" cy="212" r="6" fill="#f4f4f2" />
                      <circle cx="378" cy="66" r="7" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
                    </svg>

                    <div className="flex flex-wrap gap-1.5">
                      {VIBGYOR_DEMO_PATHS.map((p, idx) => (
                        <button
                          key={p.label}
                          onClick={() => setSelectedRouteIdx(idx)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium tabular-nums inline-flex items-center gap-1.5 border transition-all ${
                            idx === selectedRouteIdx
                              ? 'bg-white/[0.1] border-white/30 text-white'
                              : 'bg-white/[0.02] border-white/[0.08] text-[#8b919d]'
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
                          <span>{p.label}</span>
                          <span className="opacity-65">· {p.eta}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'maps' && (
                  <div className="h-full w-full flex flex-col justify-between p-4">
                    <div
                      className="flex-1 rounded-xl border border-white/[0.08] p-4 relative overflow-hidden flex flex-col justify-between transition-all duration-300"
                      style={{ background: MAP_SWATCHES[selectedMapIdx].grad }}
                    >
                      <div className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-black/65 backdrop-blur text-[11px] font-medium text-white">
                        <WifiOff className="w-3 h-3" />
                        <span>Cached offline · Zero API keys</span>
                      </div>

                      <svg viewBox="0 0 420 140" className="w-full h-28 drop-shadow">
                        <path
                          d="M 30 110 C 95 95, 130 35, 215 55 C 295 75, 325 22, 390 36"
                          fill="none"
                          stroke="#f24b1d"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                        />
                        <circle cx="30" cy="110" r="5" fill="#ffffff" />
                        <circle cx="390" cy="36" r="6" fill="#f24b1d" stroke="#ffffff" strokeWidth="2" />
                      </svg>

                      <div className="flex items-center justify-between text-xs bg-black/65 backdrop-blur rounded-xl px-3 py-2 text-white">
                        <span className="font-semibold">{MAP_SWATCHES[selectedMapIdx].name}</span>
                        <span className="text-[11px] text-white/75">{MAP_SWATCHES[selectedMapIdx].sub}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 mt-3">
                      {MAP_SWATCHES.map((m, idx) => (
                        <button
                          key={m.name}
                          onClick={() => setSelectedMapIdx(idx)}
                          className={`py-1.5 rounded-xl text-[11px] font-medium border transition-all ${
                            idx === selectedMapIdx
                              ? 'border-white/40 bg-white/[0.1] text-white'
                              : 'border-white/[0.06] text-[#8b919d] hover:text-white'
                          }`}
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'reels' && (
                  <div className="h-full w-full p-4 grid grid-cols-2 gap-4 items-center">
                    <div className="h-full rounded-xl bg-gradient-to-b from-[#14171f] to-[#090a0d] border border-white/10 p-3.5 flex flex-col justify-between">
                      <div className="text-[10px] text-[#8b919d]">Run · 9:16 Export</div>
                      <svg viewBox="0 0 200 110" className="w-full h-24">
                        <path
                          d="M 20 88 C 60 88, 70 30, 112 36 C 148 42, 154 70, 182 22"
                          fill="none"
                          stroke="#f24b1d"
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      </svg>
                      <div>
                        <div className="font-display text-3xl font-bold leading-none">8.42 km</div>
                        <div className="text-[11px] text-[#8b919d] mt-1">4:41 /km · 39:26</div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5 text-xs">
                      <div className="font-display text-base font-semibold">Ready for Reels &amp; Shorts</div>
                      <p className="text-[11px] text-[#8b919d] leading-relaxed">
                        Export 5 high-res 1080×1920 templates (including transparent alpha PNGs) or render a 9:16 animated replay video directly on your phone.
                      </p>
                      <div className="flex flex-wrap gap-1.5 text-[10px] text-[#c8ccd4]">
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06]">Obsidian</span>
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06]">Clear Alpha</span>
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06]">Corner</span>
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06]">Sand</span>
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.06]">Split</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* Interactive GPS Signal Clarity Demo */}
      <section id="precision" className="max-w-6xl mx-auto px-5 py-16 sm:py-24 border-b border-white/[0.06]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="text-xs font-medium text-[#f24b1d] mb-2">Signal engine</div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
              Cleaner tracks without touching a setting.
            </h2>
            <p className="text-sm sm:text-base text-[#8b919d] leading-relaxed mt-3">
              Raw phone GPS jumps under trees and buildings. Stride runs a 2D Kalman filter fused with hardware Doppler velocity, rejects impossible speed spikes, and pauses automatically the moment you stop moving.
            </p>

            <div className="mt-6 flex items-center gap-2">
              <button
                onClick={() => setShowRaw((v) => !v)}
                className={`h-9 px-4 rounded-full text-xs font-medium border transition-all ${
                  showRaw
                    ? 'bg-white/[0.08] border-white/25 text-white'
                    : 'bg-white/[0.02] border-white/10 text-[#8b919d]'
                }`}
              >
                {showRaw ? 'Showing Raw vs Filtered' : 'Show Raw GPS comparison'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-[#0c0e13] border border-white/[0.08] p-5">
            <svg viewBox="0 0 420 270" className="w-full h-56 sm:h-64">
              {showRaw && (
                <path
                  d={RAW_D}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="1.6"
                  strokeDasharray="4 4"
                  strokeOpacity="0.65"
                />
              )}
              <path
                d={SMOOTH_D}
                fill="none"
                stroke="#f24b1d"
                strokeWidth="3.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={headPt[0]} cy={headPt[1]} r="12" fill="rgba(242,75,29,0.28)" />
              <circle cx={headPt[0]} cy={headPt[1]} r="5" fill="#f4f4f2" stroke="#f24b1d" strokeWidth="2" />
            </svg>
            <div className="flex items-center justify-between text-xs text-[#8b919d] pt-3 border-t border-white/[0.06]">
              <span>Dashed: raw multipath jitter · Solid: smoothed line</span>
              <span className="tabular-nums text-[#f4f4f2] font-medium">Run &amp; Cycle modes</span>
            </div>
          </div>
        </div>
      </section>

      {/* Productivity Feature Grid */}
      <section id="routing" className="max-w-6xl mx-auto px-5 py-16 sm:py-24 border-b border-white/[0.06]">
        <div className="max-w-2xl mb-10">
          <div className="text-xs font-medium text-[#f24b1d] mb-2">Built to get out of your way</div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
            Everything you need before, during, and after a session.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              icon: Compass,
              title: 'VIBGYOR multi-route planner',
              desc: 'Drop a pin or search any destination. Stride computes distinct paths and colors them from Violet (shortest) to Red (longest) with live compass bearing and ETA.',
            },
            {
              icon: Layers,
              title: '10 free offline open maps',
              desc: 'Starts on CyclOSM Trails with Topo, Satellite, Hybrid, OpenStreetMap, and OpenFreeMap vectors ready. Pin any viewport offline with zero API keys.',
            },
            {
              icon: Bike,
              title: 'Running & cycling modes',
              desc: 'Switch sports in one tap. Adjusts speed ceilings, auto-pause thresholds, calorie math, pace/speed zones, and bike vs foot routing.',
            },
            {
              icon: Film,
              title: 'Downloadable 9:16 replay videos',
              desc: 'Export an animated route replay video or pick from 5 editorial PNG overlays—including true transparent alpha layers for Reels.',
              id: 'studio',
            },
            {
              icon: Shield,
              title: 'Zero accounts. Zero cloud.',
              desc: 'Your runs, splits, personal bests, and cached map tiles live strictly inside IndexedDB on your device. Export GPX, GeoJSON, or JSON anytime.',
            },
            {
              icon: Smartphone,
              title: 'Silent updates, zero data loss',
              desc: 'When online, the Android app quietly pulls the newest bundle in the background without ever touching your saved activities or streaks.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                id={card.id}
                className="rounded-3xl bg-[#0c0e13] border border-white/[0.08] p-6 flex flex-col gap-3 hover:border-white/[0.16] transition-colors"
              >
                <div className="w-9 h-9 rounded-2xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center">
                  <Icon className="w-4 h-4 text-[#f24b1d]" />
                </div>
                <h3 className="font-display text-lg font-semibold tracking-tight">{card.title}</h3>
                <p className="text-sm text-[#8b919d] leading-relaxed">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Download Callout */}
      <section className="max-w-4xl mx-auto px-5 py-20 text-center">
        <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight">
          Ready for your next mile.
        </h2>
        <p className="text-sm sm:text-base text-[#8b919d] mt-3 max-w-md mx-auto">
          Install the Android APK directly or open Stride right in your browser.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
          <a
            href="/Stride.apk"
            download="Stride.apk"
            onClick={handleDownloadApk}
            className="h-12 px-7 rounded-full bg-[#f4f4f2] hover:bg-white text-[#060709] text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-all"
          >
            <Download className="w-4 h-4" />
            <span>Download Stride APK</span>
          </a>
          <button
            onClick={onOpenWebApp}
            className="h-12 px-6 rounded-full bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.1] text-sm font-medium inline-flex items-center gap-2"
          >
            <span>Open Web App</span>
            <ArrowRight className="w-4 h-4 text-[#8b919d]" />
          </button>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-white/[0.06] py-8 px-5">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#686e7a]">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="Stride" className="w-5 h-5 rounded-md" />
            <span>Stride · v{APP_VERSION_FALLBACK}</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="/Stride.apk" download="Stride.apk" className="hover:text-[#f4f4f2] transition-colors">
              Android APK
            </a>
            <button onClick={onOpenWebApp} className="hover:text-[#f4f4f2] transition-colors">
              Web App
            </button>
            <a
              href="https://github.com/anayrajtiwari/stride-solo"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#f4f4f2] transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

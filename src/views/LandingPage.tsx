import { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Bike,
  Check,
  Compass,
  Download,
  FileCode2,
  Film,
  Layers,
  RefreshCw,
  Shield,
  Smartphone,
  X,
} from 'lucide-react';
import { APP_VERSION_FALLBACK } from '../lib/constants';
import { HeroCanvas } from '../components/landing/HeroCanvas';
import { ProductTheater } from '../components/landing/ProductTheater';

interface LandingPageProps {
  onOpenWebApp: () => void;
}

const APK_SHA256_SHORT = 'ab0ca0e2…4a26f8';
const APK_SHA256_FULL = 'ab0ca0e23bb9c4810acbbe6db1f601837fa23a0d246ffd0fc0eeb34cd94a26f8';

const CAPABILITY_CARDS = [
  {
    icon: Compass,
    title: 'VIBGYOR multi-route planner',
    desc: 'Drop a pin or search any destination. Computes distinct paths from Violet (shortest) to Red (longest) with live compass bearing and ETA.',
  },
  {
    icon: Layers,
    title: '10 free offline open maps',
    desc: 'Starts on CyclOSM Trails with Topo, Satellite, Hybrid, OpenStreetMap, and OpenFreeMap vectors ready. Pin any region offline without API keys.',
  },
  {
    icon: Bike,
    title: 'Running & cycling modes',
    desc: 'Switch sports in one tap. Adjusts speed ceilings, auto-pause thresholds, calorie math, pace zones, and bike vs foot pathing.',
  },
  {
    icon: Film,
    title: 'Downloadable 9:16 replay videos',
    desc: 'Render animated route replays right on your device or export 5 high-res 1080×1920 PNG templates—including transparent alpha layers.',
    id: 'studio',
  },
  {
    icon: Shield,
    title: 'Zero accounts. Local IndexedDB.',
    desc: 'Every session, split, personal best, and cached map tile stays strictly on your phone. Nothing leaves your device unless you export it.',
  },
  {
    icon: RefreshCw,
    title: 'Silent updates, zero data loss',
    desc: 'On Android, Stride checks for newer web bundles quietly in the background when online while keeping all stored workouts intact.',
  },
];

const WORKFLOW_SPECS = [
  { label: 'APK footprint', value: '16 MB', note: 'Single signed package · Android 8.0+' },
  { label: 'Signal pipeline', value: 'Kalman 2D', note: 'Fused with hardware Doppler velocity' },
  { label: 'Open map layers', value: '10 Free', note: 'CyclOSM Trails default · Zero API keys' },
  { label: 'Data portability', value: 'GPX · JSON', note: 'Instant GPX 1.1, GeoJSON, and full backup' },
];

export function LandingPage({ onOpenWebApp }: LandingPageProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const [downloaded, setDownloaded] = useState(false);
  const [showInstallTip, setShowInstallTip] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  const { scrollYProgress } = useScroll({ container: scrollRef });
  const heroTextY = useTransform(scrollYProgress, [0, 0.25], [0, shouldReduceMotion ? 0 : -28]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.22], [1, shouldReduceMotion ? 1 : 0.84]);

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
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div
      ref={scrollRef}
      className="h-full w-full scroll-area bg-[#060709] text-[#f4f4f2] selection:bg-[#f24b1d]/30"
    >
      {/* Top Minimal Sticky Header + Scroll Progress Hairline */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#060709]/80 border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
          >
            <img src="/icon.svg" alt="Stride" className="w-8 h-8 rounded-xl" />
            <span className="font-display text-lg font-bold tracking-tight">Stride</span>
          </a>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-xs font-medium text-[#a1a7b3]">
            <a href="#theater" className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1 py-0.5">
              Interactive Tour
            </a>
            <a href="#architecture" className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1 py-0.5">
              Architecture
            </a>
            <a href="#capabilities" className="hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1 py-0.5">
              Capabilities
            </a>
            <a
              href="https://github.com/anayrajtiwari/stride-solo"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1 py-0.5"
            >
              GitHub <ArrowUpRight className="w-3 h-3" />
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenWebApp}
              className="h-9 px-3.5 rounded-full text-xs font-medium text-[#d4d8e0] hover:text-white hover:bg-white/[0.07] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
            >
              Web app
            </button>
            <a
              href="/Stride.apk"
              download="Stride.apk"
              onClick={handleDownloadApk}
              className="h-9 px-4 rounded-full bg-[#f4f4f2] hover:bg-white text-[#060709] text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#060709]"
            >
              {downloaded ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Download className="w-3.5 h-3.5" />}
              <span>{downloaded ? 'Downloading…' : 'Download APK'}</span>
            </a>
          </div>
        </div>
        <motion.div
          style={{ scaleX: scrollYProgress, transformOrigin: '0% 50%' }}
          className="h-[1.5px] bg-gradient-to-r from-[#f24b1d] via-[#fb923c] to-[#8b5cf6]"
        />
      </header>

      {/* Full-Bleed Kinetic Canvas Hero */}
      <section id="top" className="relative overflow-hidden border-b border-white/[0.06]">
        <HeroCanvas />

        <motion.div
          style={{ y: heroTextY, opacity: heroOpacity }}
          className="relative z-10 max-w-5xl mx-auto px-5 pt-16 pb-14 sm:pt-24 sm:pb-20 text-center flex flex-col items-center"
        >
          <motion.div
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.05] backdrop-blur-md border border-white/[0.1] text-xs font-medium text-[#d4d8e0] mb-7"
          >
            <span className="w-2 h-2 rounded-full bg-[#f24b1d]" />
            <span>Stride v{APP_VERSION_FALLBACK} for Android · Zero-Account Solo Instrument</span>
          </motion.div>

          <motion.h1
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
            className="font-display text-5xl sm:text-7xl lg:text-[84px] font-bold tracking-[-0.04em] leading-[0.95] text-[#f4f4f2] max-w-4xl"
          >
            Precision movement.
            <br />
            <span className="text-[#9ca2ae]">Zero noise.</span>
          </motion.h1>

          <motion.p
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="text-base sm:text-xl text-[#a1a7b3] leading-relaxed mt-6 max-w-2xl"
          >
            An offline-first GPS tracker built for solo runners and cyclists. Filters signal drift in real time, navigates multi-color VIBGYOR routes without API keys, and exports transparent 9:16 Reels overlays straight from your phone.
          </motion.p>

          {/* Primary Conversion Actions */}
          <motion.div
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center justify-center gap-3 mt-9"
          >
            <a
              href="/Stride.apk"
              download="Stride.apk"
              onClick={handleDownloadApk}
              className="group h-13 px-8 rounded-full bg-[#f4f4f2] hover:bg-white text-[#060709] text-sm font-semibold inline-flex items-center gap-2.5 shadow-[0_14px_42px_rgba(244,244,242,0.18)] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] focus-visible:ring-offset-2 focus-visible:ring-offset-[#060709]"
            >
              {downloaded ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Download className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
              )}
              <span>{downloaded ? 'Downloading Stride.apk…' : 'Download APK for Android'}</span>
              <span className="text-[11px] font-medium text-[#525866] pl-1 border-l border-black/15">
                16 MB
              </span>
            </a>

            <button
              onClick={onOpenWebApp}
              className="h-13 px-7 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.14] text-sm font-medium text-[#f4f4f2] inline-flex items-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
            >
              <span>Launch Web App</span>
              <ArrowRight className="w-4 h-4 text-[#a1a7b3]" />
            </button>
          </motion.div>

          {/* Trust & Build Metadata Strip */}
          <motion.div
            initial={shouldReduceMotion ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#8b919d]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#f24b1d]" /> Android 8.0+
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-emerald-400" /> No login · 100% on-device storage
            </span>
            <button
              onClick={handleCopySha}
              title={APK_SHA256_FULL}
              className="inline-flex items-center gap-1.5 hover:text-[#f4f4f2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>{copiedHash ? 'SHA-256 copied' : `SHA-256: ${APK_SHA256_SHORT}`}</span>
            </button>
          </motion.div>

          {/* Non-blocking Install Quick-Guide shown after Download Click */}
          <AnimatePresence>
            {showInstallTip && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="mt-6 w-full max-w-xl rounded-2xl bg-[#0e1117]/95 border border-white/[0.14] px-4 py-3 text-left flex items-start justify-between gap-3 shadow-2xl"
              >
                <div className="text-xs text-[#d4d8e0] leading-relaxed">
                  <div className="font-semibold text-white mb-0.5">Installing Stride.apk on Android</div>
                  <div>
                    1. Tap <span className="text-white font-medium">Stride.apk</span> in your browser downloads.{' '}
                    2. Allow installs from your browser if prompted.{' '}
                    3. Open Stride — maps load immediately with zero sign-up.
                  </div>
                </div>
                <button
                  onClick={() => setShowInstallTip(false)}
                  aria-label="Dismiss install guide"
                  className="p-1 rounded-lg text-[#8b919d] hover:text-white hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Interactive Product Theater */}
        <div id="theater" className="relative z-10 max-w-6xl mx-auto px-5 pb-16 sm:pb-24">
          <ProductTheater />
        </div>
      </section>

      {/* Architecture Specs Band */}
      <section id="architecture" className="border-b border-white/[0.06] bg-[#08090d]">
        <div className="max-w-6xl mx-auto px-5 py-12 sm:py-16 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {WORKFLOW_SPECS.map((spec) => (
            <div key={spec.label} className="space-y-1">
              <div className="text-xs font-medium text-[#8b919d]">{spec.label}</div>
              <div className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#f4f4f2]">
                {spec.value}
              </div>
              <div className="text-xs text-[#a1a7b3]">{spec.note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Productivity Feature Grid */}
      <section id="capabilities" className="max-w-6xl mx-auto px-5 py-16 sm:py-24 border-b border-white/[0.06]">
        <motion.div
          initial={shouldReduceMotion ? undefined : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25, root: scrollRef }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl mb-12"
        >
          <div className="text-xs font-medium text-[#f24b1d] mb-2">Engineered to stay out of your way</div>
          <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">
            Built for focus before, during, and after every session.
          </h2>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CAPABILITY_CARDS.map((card, i) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                id={card.id}
                initial={shouldReduceMotion ? undefined : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.18, root: scrollRef }}
                transition={{
                  duration: 0.24,
                  delay: shouldReduceMotion ? 0 : Math.min(i * 0.035, 0.2),
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="rounded-3xl bg-[#0b0d12] border border-white/[0.08] p-6 flex flex-col gap-3 hover:border-white/[0.18] transition-colors"
              >
                <div className="w-10 h-10 rounded-2xl bg-white/[0.05] border border-white/[0.09] flex items-center justify-center">
                  <Icon className="w-4 h-4 text-[#f24b1d]" />
                </div>
                <h3 className="font-display text-lg font-semibold tracking-tight text-[#f4f4f2]">
                  {card.title}
                </h3>
                <p className="text-sm text-[#a1a7b3] leading-relaxed">{card.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Final Download CTA */}
      <section className="max-w-4xl mx-auto px-5 py-20 sm:py-28 text-center">
        <h2 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#f4f4f2]">
          Ready when you step outside.
        </h2>
        <p className="text-sm sm:text-base text-[#a1a7b3] mt-4 max-w-md mx-auto">
          Install the 16 MB Android APK with silent background updates, or start a session straight from your browser.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 mt-8">
          <a
            href="/Stride.apk"
            download="Stride.apk"
            onClick={handleDownloadApk}
            className="h-12 px-8 rounded-full bg-[#f4f4f2] hover:bg-white text-[#060709] text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
          >
            <Download className="w-4 h-4" />
            <span>Download Stride APK</span>
          </a>
          <button
            onClick={onOpenWebApp}
            className="h-12 px-7 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-sm font-medium text-[#f4f4f2] inline-flex items-center gap-2 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
          >
            <span>Open Web App</span>
            <ArrowRight className="w-4 h-4 text-[#a1a7b3]" />
          </button>
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-white/[0.06] py-8 px-5">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8b919d]">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="Stride" className="w-5 h-5 rounded-md" />
            <span>Stride · v{APP_VERSION_FALLBACK}</span>
          </div>
          <div className="flex items-center gap-6">
            <a
              href="/Stride.apk"
              download="Stride.apk"
              className="hover:text-[#f4f4f2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1"
            >
              Android APK
            </a>
            <button
              onClick={onOpenWebApp}
              className="hover:text-[#f4f4f2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1"
            >
              Web App
            </button>
            <a
              href="https://github.com/anayrajtiwari/stride-solo"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#f4f4f2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] rounded px-1"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface AppScreenshot {
  id: string;
  src: string;
  title: string;
  caption: string;
  alt: string;
  elevated?: boolean;
}

const APP_SCREENSHOTS: AppScreenshot[] = [
  {
    id: 'record',
    src: '/screenshots/record.webp',
    title: 'Record',
    caption: 'Live Trails map with GPS lock & auto-pause',
    alt: 'Real Stride Record screen showing CyclOSM Trails map, ±4 m GPS badge, RUN and CYCLE toggle, and Start run button',
  },
  {
    id: 'activities',
    src: '/screenshots/activities.webp',
    title: 'Activities',
    caption: 'Local logbook with route previews & GPX import',
    alt: 'Real Stride Activities screen showing Cubbon Park Morning Loop and Marin Headlands Ridge with route SVGs and pace stats',
    elevated: true,
  },
  {
    id: 'stats',
    src: '/screenshots/stats.webp',
    title: 'Stats & PRs',
    caption: '7-day volume chart and personal bests',
    alt: 'Real Stride Stats screen showing 46.4 km total distance, Last 7 days bar chart, and personal best splits',
    elevated: true,
  },
  {
    id: 'replay',
    src: '/screenshots/replay.webp',
    title: '3D Replay & Export',
    caption: 'Scrubbable route playback, Templates, GPX & JSON',
    alt: 'Real Stride Run Detail screen displaying Marin Headlands Ridge on OpenTopoMap contours with replay scrubber and export controls',
  },
];

export function ScreenshotShowcase() {
  const shouldReduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null);
      if (e.key === 'ArrowRight') {
        setActiveIndex((idx) => (idx === null ? null : (idx + 1) % APP_SCREENSHOTS.length));
      }
      if (e.key === 'ArrowLeft') {
        setActiveIndex((idx) =>
          idx === null ? null : (idx - 1 + APP_SCREENSHOTS.length) % APP_SCREENSHOTS.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex]);

  const activeShot = activeIndex !== null ? APP_SCREENSHOTS[activeIndex] : null;

  return (
    <div id="screenshots" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-8 pb-16 sm:pb-28">
      {/* Gallery Row: swipeable snap carousel on narrow phones, 2x2 on tablets, elevated 4-up on desktop */}
      <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 lg:gap-5 overflow-x-auto sm:overflow-visible snap-x snap-mandatory scroll-area pb-4 sm:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0 lg:pt-6">
        {APP_SCREENSHOTS.map((shot, idx) => (
          <motion.figure
            key={shot.id}
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: shouldReduceMotion ? 0 : idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
            className={`group shrink-0 w-[70vw] max-w-[262px] sm:w-auto sm:max-w-none snap-center flex flex-col items-center ${
              shot.elevated ? 'lg:-translate-y-5' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Inspect ${shot.title} screenshot`}
              className="w-full rounded-[34px] p-[6px] bg-[#14161b] ring-1 ring-black/[0.14] shadow-[0_28px_60px_-24px_rgba(11,12,15,0.38),0_2px_0_rgba(255,255,255,0.12)_inset] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] focus-visible:ring-offset-4 cursor-zoom-in"
            >
              <div className="relative overflow-hidden rounded-[28px] bg-[#08090b] aspect-[390/844]">
                <img
                  src={shot.src}
                  alt={shot.alt}
                  width={720}
                  height={1558}
                  loading={idx < 2 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="h-full w-full object-cover object-top select-none transition-transform duration-500 ease-out group-hover:scale-[1.015]"
                />
                {/* Subtle diagonal glass sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.02] to-white/[0.07]"
                />
              </div>
            </button>

            <figcaption className="mt-4 px-2 text-center">
              <div className="font-display text-sm font-semibold tracking-tight text-[#0b0c0f]">
                {shot.title}
              </div>
              <div className="text-xs text-[#5c616d] mt-0.5">{shot.caption}</div>
            </figcaption>
          </motion.figure>
        ))}
      </div>

      {/* Subtle swipe hint only on narrow mobile */}
      <div className="sm:hidden mt-1 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#5c616d]">
        <span>Swipe to browse screens</span>
        <span aria-hidden="true">→</span>
      </div>

      {/* Fullscreen Lightbox rendered via portal above sticky header */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {activeShot && activeIndex !== null && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setActiveIndex(null)}
                role="dialog"
                aria-modal="true"
                aria-label={`${activeShot.title} preview`}
                className="fixed inset-0 z-[100] bg-[#08090b]/90 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-8"
              >
                <button
                  type="button"
                  onClick={() => setActiveIndex(null)}
                  aria-label="Close preview"
                  className="absolute top-4 right-4 sm:top-6 sm:right-6 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                >
                  <X className="w-5 h-5" />
                </button>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative flex items-center justify-center gap-3 sm:gap-6 max-w-full"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((activeIndex - 1 + APP_SCREENSHOTS.length) % APP_SCREENSHOTS.length)
                    }
                    aria-label="Previous screenshot"
                    className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <motion.div
                    key={activeShot.id}
                    initial={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col items-center"
                  >
                    <div className="rounded-[36px] p-[7px] bg-[#16181f] ring-1 ring-white/15 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)]">
                      <img
                        src={activeShot.src}
                        alt={activeShot.alt}
                        className="h-[72vh] sm:h-[78vh] max-h-[820px] w-auto aspect-[390/844] rounded-[30px] object-cover object-top select-none"
                      />
                    </div>
                    <div className="mt-4 text-center text-white">
                      <div className="font-display text-base font-semibold">{activeShot.title}</div>
                      <div className="text-xs text-white/65 mt-0.5">{activeShot.caption}</div>
                    </div>
                  </motion.div>

                  <button
                    type="button"
                    onClick={() => setActiveIndex((activeIndex + 1) % APP_SCREENSHOTS.length)}
                    aria-label="Next screenshot"
                    className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

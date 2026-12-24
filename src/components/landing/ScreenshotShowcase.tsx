import { useCallback, useEffect, useRef, useState } from 'react';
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
  const trackRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [carouselIndex, setCarouselIndex] = useState(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  // Track active slide on mobile horizontal swipe
  const handleTrackScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const cards = Array.from(el.children) as HTMLElement[];
    if (cards.length === 0) return;

    const viewportCenter = el.scrollLeft + el.clientWidth / 2;
    let nearest = 0;
    let minDist = Infinity;
    cards.forEach((card, idx) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const dist = Math.abs(cardCenter - viewportCenter);
      if (dist < minDist) {
        minDist = dist;
        nearest = idx;
      }
    });
    setCarouselIndex(nearest);
  }, []);

  const scrollToSlide = useCallback((idx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.children[idx] as HTMLElement | undefined;
    if (!card) return;
    const targetLeft = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    setCarouselIndex(idx);
  }, []);

  const goPrev = useCallback(() => {
    setActiveIndex((idx) =>
      idx === null ? null : (idx - 1 + APP_SCREENSHOTS.length) % APP_SCREENSHOTS.length
    );
  }, []);

  const goNext = useCallback(() => {
    setActiveIndex((idx) => (idx === null ? null : (idx + 1) % APP_SCREENSHOTS.length));
  }, []);

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIndex(null);
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, goNext, goPrev]);

  const handleLightboxTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleLightboxTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (endX === undefined) return;
    const deltaX = endX - startX;
    if (Math.abs(deltaX) > 48) {
      if (deltaX < 0) goNext();
      else goPrev();
    }
  };

  const activeShot = activeIndex !== null ? APP_SCREENSHOTS[activeIndex] : null;

  return (
    <div id="screenshots" className="relative z-10 w-full max-w-6xl mx-auto sm:px-8 pb-14 sm:pb-24 lg:pb-28">
      {/* Gallery Row: real horizontal touch-snap carousel on mobile, balanced 2x2 on tablet, elevated 4-up on desktop */}
      <div
        ref={trackRef}
        onScroll={handleTrackScroll}
        className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-8 lg:gap-5 overflow-x-auto sm:overflow-visible snap-x snap-mandatory touch-pan-x overscroll-x-contain no-scrollbar px-[13vw] sm:px-0 pb-4 sm:pb-0 lg:pt-6 sm:justify-items-center"
      >
        {APP_SCREENSHOTS.map((shot, idx) => (
          <motion.figure
            key={shot.id}
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.42, delay: shouldReduceMotion ? 0 : idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
            className={`group shrink-0 w-[74vw] max-w-[280px] sm:w-full sm:max-w-[290px] lg:max-w-none snap-center flex flex-col items-center ${
              shot.elevated ? 'lg:-translate-y-5' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Inspect ${shot.title} screenshot`}
              className="w-full rounded-[34px] p-[6px] bg-[#14161b] ring-1 ring-black/[0.14] shadow-[0_24px_52px_-22px_rgba(11,12,15,0.36),0_2px_0_rgba(255,255,255,0.12)_inset] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] focus-visible:ring-offset-4 cursor-zoom-in"
            >
              <div className="relative overflow-hidden rounded-[28px] bg-[#08090b] aspect-[390/844]">
                <img
                  src={shot.src}
                  alt={shot.alt}
                  width={720}
                  height={1558}
                  draggable={false}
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

            <figcaption className="mt-3.5 px-2 text-center">
              <div className="font-display text-sm font-semibold tracking-tight text-[#0b0c0f]">
                {shot.title}
              </div>
              <div className="text-xs text-[#5c616d] mt-0.5 leading-snug">{shot.caption}</div>
            </figcaption>
          </motion.figure>
        ))}
      </div>

      {/* Interactive mobile pagination dots + compact prev/next buttons */}
      <div className="sm:hidden mt-2 px-4 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => scrollToSlide(Math.max(0, carouselIndex - 1))}
          disabled={carouselIndex === 0}
          aria-label="Previous screen"
          className="w-8 h-8 rounded-full bg-white border border-black/[0.1] flex items-center justify-center text-[#0b0c0f] disabled:opacity-35 active:scale-95 transition-all"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5" role="tablist" aria-label="Screenshot slides">
          {APP_SCREENSHOTS.map((shot, idx) => {
            const active = idx === carouselIndex;
            return (
              <button
                key={shot.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Show ${shot.title}`}
                onClick={() => scrollToSlide(idx)}
                className={`h-2 rounded-full transition-all duration-200 ${
                  active ? 'w-6 bg-[#0b0c0f]' : 'w-2 bg-black/20 hover:bg-black/35'
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollToSlide(Math.min(APP_SCREENSHOTS.length - 1, carouselIndex + 1))}
          disabled={carouselIndex === APP_SCREENSHOTS.length - 1}
          aria-label="Next screen"
          className="w-8 h-8 rounded-full bg-white border border-black/[0.1] flex items-center justify-center text-[#0b0c0f] disabled:opacity-35 active:scale-95 transition-all"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Fullscreen Lightbox rendered via portal above sticky header with touch swipe */}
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
                onTouchStart={handleLightboxTouchStart}
                onTouchEnd={handleLightboxTouchEnd}
                role="dialog"
                aria-modal="true"
                aria-label={`${activeShot.title} preview`}
                className="fixed inset-0 z-[100] bg-[#08090b]/92 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-8 touch-pan-y"
              >
                {/* Top bar with counter & close */}
                <div className="absolute top-4 inset-x-4 sm:top-6 sm:inset-x-6 flex items-center justify-between pointer-events-none">
                  <span className="pointer-events-auto px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-white/90 tabular-nums">
                    {activeIndex + 1} / {APP_SCREENSHOTS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveIndex(null)}
                    aria-label="Close preview"
                    className="pointer-events-auto w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="relative flex items-center justify-center gap-4 sm:gap-7 max-w-full"
                >
                  <button
                    type="button"
                    onClick={goPrev}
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
                    <div className="rounded-[34px] p-[6px] bg-[#16181f] ring-1 ring-white/15 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)]">
                      <img
                        src={activeShot.src}
                        alt={activeShot.alt}
                        draggable={false}
                        className="h-[66vh] sm:h-[76vh] max-h-[800px] w-auto aspect-[390/844] rounded-[28px] object-cover object-top select-none"
                      />
                    </div>
                    <div className="mt-3.5 text-center text-white px-4">
                      <div className="font-display text-base font-semibold">{activeShot.title}</div>
                      <div className="text-xs text-white/65 mt-0.5">{activeShot.caption}</div>
                    </div>
                  </motion.div>

                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next screenshot"
                    className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Mobile lightbox controls */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="sm:hidden mt-4 flex items-center gap-4"
                >
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous screenshot"
                    className="w-10 h-10 rounded-full bg-white/12 text-white border border-white/15 flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <span className="text-[11px] text-white/60">Swipe or tap arrows</span>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next screenshot"
                    className="w-10 h-10 rounded-full bg-white/12 text-white border border-white/15 flex items-center justify-center active:scale-95 transition-transform"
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

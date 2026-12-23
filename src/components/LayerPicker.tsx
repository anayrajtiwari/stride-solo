import { AnimatePresence, motion } from 'framer-motion';
import { Check, Eye, EyeOff, Footprints, Layers, Mountain, Settings2, WifiOff, X } from 'lucide-react';
import type { MapLayerId } from '../types';
import { MAP_LAYERS } from '../lib/maps';

interface LayerPickerProps {
  open: boolean;
  selectedLayer: MapLayerId;
  terrain3d: boolean;
  trailsOverlay: boolean;
  showRawOverlay: boolean;
  hasCustomUrl: boolean;
  onSelectLayer: (id: MapLayerId) => void;
  onToggle3D: () => void;
  onToggleTrails: () => void;
  onToggleRawOverlay: () => void;
  onOpenOfflineMaps: () => void;
  onOpenCustomSettings: () => void;
  onClose: () => void;
}

export function LayerPicker({
  open,
  selectedLayer,
  terrain3d,
  trailsOverlay,
  showRawOverlay,
  hasCustomUrl,
  onSelectLayer,
  onToggle3D,
  onToggleTrails,
  onToggleRawOverlay,
  onOpenOfflineMaps,
  onOpenCustomSettings,
  onClose,
}: LayerPickerProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-40 bg-black/45"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
            className="fixed right-3 top-16 z-50 w-[min(364px,calc(100vw-24px))] max-h-[78vh] rounded-3xl hud-glass shadow-2xl flex flex-col overflow-hidden"
            role="dialog"
            aria-label="Open-source map layers"
          >
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--primary)]" />
                <h3 className="font-display text-lg font-extrabold uppercase tracking-wider leading-none">
                  Map Atlas · {MAP_LAYERS.length} Layers
                </h3>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-xl hover:bg-white/10 transition-colors"
                aria-label="Close map layers"
              >
                <X className="w-4 h-4 text-[var(--muted-foreground)]" />
              </button>
            </div>

            <div className="p-3 scroll-area">
              <div className="grid grid-cols-2 gap-2 mb-3">
                {MAP_LAYERS.map((layer) => {
                  const active = selectedLayer === layer.id;
                  const needsSetup = layer.id === 'custom' && !hasCustomUrl;
                  return (
                    <button
                      key={layer.id}
                      onClick={() => {
                        if (needsSetup) {
                          onOpenCustomSettings();
                          onClose();
                        } else {
                          onSelectLayer(layer.id);
                        }
                      }}
                      className={`group relative rounded-2xl p-2 text-left border transition-all active:scale-[0.97] ${
                        active
                          ? 'border-[var(--primary)] bg-[var(--primary)]/14'
                          : 'border-[var(--border)] hover:border-[var(--border-strong)] bg-[var(--card)]/75'
                      }`}
                    >
                      <div
                        className="h-10 rounded-xl mb-1.5 relative overflow-hidden border border-white/10"
                        style={{ background: layer.previewGradient }}
                      >
                        {layer.badge && (
                          <span
                            className={`absolute top-1 left-1 px-1.5 py-0.5 text-[8px] font-mono-num font-bold tracking-wider rounded ${
                              layer.badge === 'VECTOR'
                                ? 'bg-sky-500/85 text-white'
                                : layer.badge === 'OFFLINE'
                                ? 'bg-emerald-500/85 text-zinc-950'
                                : layer.badge === '3D'
                                ? 'bg-[var(--primary)] text-white'
                                : 'bg-black/70 text-white'
                            }`}
                          >
                            {layer.badge}
                          </span>
                        )}
                        {active && (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[var(--primary)] flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display text-sm font-bold uppercase tracking-wide truncate">
                          {layer.shortName}
                        </span>
                        {needsSetup && <Settings2 className="w-3 h-3 text-[var(--muted-foreground)] shrink-0" />}
                      </div>
                      <p className="text-[10px] text-[var(--muted-foreground)] line-clamp-1">
                        {needsSetup ? 'Configure URL' : layer.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[var(--border)] pt-3 flex flex-col gap-1.5">
                <button
                  onClick={() => {
                    onClose();
                    onOpenOfflineMaps();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[var(--emerald)]/12 border border-[var(--emerald)]/35 text-xs font-bold text-[var(--emerald)] hover:bg-[var(--emerald)]/18 transition-all active:scale-[0.98]"
                >
                  <span className="flex items-center gap-2">
                    <WifiOff className="w-3.5 h-3.5" />
                    Download Region Offline
                  </span>
                  <span className="text-[9px] font-mono-num uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--emerald)]/20">
                    Open Maps
                  </span>
                </button>

                <div className="grid grid-cols-3 gap-1.5 mt-1">
                  <button
                    onClick={onToggle3D}
                    className={`px-2 py-2 rounded-xl border text-[10px] font-bold uppercase tracking-wider flex flex-col items-center gap-1 transition-all ${
                      terrain3d
                        ? 'border-[var(--primary)]/60 bg-[var(--primary)]/14 text-[var(--primary)]'
                        : 'border-[var(--border)] text-[var(--muted-foreground)]'
                    }`}
                  >
                    <Mountain className="w-3.5 h-3.5" />
                    3D DEM
                  </button>
                  <button
                    onClick={onToggleTrails}
                    className={`px-2 py-2 rounded-xl border text-[10px] font-bold uppercase tracking-wider flex flex-col items-center gap-1 transition-all ${
                      trailsOverlay
                        ? 'border-sky-400/60 bg-sky-500/14 text-sky-300'
                        : 'border-[var(--border)] text-[var(--muted-foreground)]'
                    }`}
                  >
                    <Footprints className="w-3.5 h-3.5" />
                    Trails
                  </button>
                  <button
                    onClick={onToggleRawOverlay}
                    className={`px-2 py-2 rounded-xl border text-[10px] font-bold uppercase tracking-wider flex flex-col items-center gap-1 transition-all ${
                      showRawOverlay
                        ? 'border-amber-400/60 bg-amber-500/14 text-amber-300'
                        : 'border-[var(--border)] text-[var(--muted-foreground)]'
                    }`}
                  >
                    {showRawOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    Raw GPS
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

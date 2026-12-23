import { AnimatePresence, motion } from 'framer-motion';
import { Check, Layers, WifiOff, X } from 'lucide-react';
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
  onSelectLayer,
  onOpenOfflineMaps,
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
            className="fixed right-3 top-16 z-50 w-[min(340px,calc(100vw-24px))] max-h-[78vh] rounded-3xl hud-glass shadow-2xl flex flex-col overflow-hidden"
            role="dialog"
            aria-label="Map layers"
          >
            <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--muted-foreground)]" />
                <h3 className="text-sm font-semibold">Maps</h3>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4 text-[var(--muted-foreground)]" />
              </button>
            </div>

            <div className="p-3 scroll-area">
              <div className="grid grid-cols-2 gap-2 mb-3">
                {MAP_LAYERS.map((layer) => {
                  const active = selectedLayer === layer.id;
                  return (
                    <button
                      key={layer.id}
                      onClick={() => onSelectLayer(layer.id)}
                      className={`group relative rounded-2xl p-2 text-left border transition-all active:scale-[0.97] ${
                        active
                          ? 'border-[var(--foreground)]/60 bg-[var(--card-elevated)]'
                          : 'border-[var(--border)] hover:border-[var(--border-strong)] bg-[var(--card)]/75'
                      }`}
                    >
                      <div
                        className="h-10 rounded-xl mb-1.5 relative overflow-hidden border border-white/10"
                        style={{ background: layer.previewGradient }}
                      >
                        {active && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--foreground)] flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5 text-[var(--background)]" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold truncate">{layer.shortName}</div>
                      <p className="text-[10px] text-[var(--muted-foreground)] line-clamp-1">
                        {layer.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => {
                  onClose();
                  onOpenOfflineMaps();
                }}
                className="w-full h-10 flex items-center justify-center gap-2 rounded-2xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-medium hover:bg-white/10 transition-colors"
              >
                <WifiOff className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                Download area offline
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DownloadCloud, HardDrive, MapPin, Trash2, WifiOff, X } from 'lucide-react';
import type { CustomMapConfig, MapLayerId } from '../types';
import { getDownloadableTileUrl, MAP_LAYERS } from '../lib/maps';
import {
  clearOfflineTileCache,
  deleteOfflineRegion,
  downloadOfflineRegion,
  enumerateTilesForBounds,
  estimateTileDownloadMb,
  getOfflineCacheStats,
  listOfflineRegions,
  type DownloadProgress,
  type OfflineRegion,
} from '../lib/offline-maps';
import { formatBytes } from '../lib/format';

interface OfflineRegionModalProps {
  open: boolean;
  layerId: MapLayerId;
  customMap: CustomMapConfig;
  currentBounds: [number, number, number, number] | null;
  currentZoom: number;
  onJumpToRegion?: (bounds: [number, number, number, number], layerId: MapLayerId) => void;
  onClose: () => void;
}

export function OfflineRegionModal({
  open,
  layerId,
  customMap,
  currentBounds,
  currentZoom,
  onJumpToRegion,
  onClose,
}: OfflineRegionModalProps) {
  const [regions, setRegions] = useState<OfflineRegion[]>([]);
  const [cacheStats, setCacheStats] = useState<{ tileCount: number; totalBytes: number; quotaBytes: number | null }>({
    tileCount: 0,
    totalBytes: 0,
    quotaBytes: null,
  });
  const [name, setName] = useState('');
  const [minZoom, setMinZoom] = useState(11);
  const [maxZoom, setMaxZoom] = useState(15);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeLayer = MAP_LAYERS.find((l) => l.id === layerId) ?? MAP_LAYERS[0];
  const downloadableUrl = getDownloadableTileUrl(layerId, customMap);

  const refresh = async () => {
    const [r, s] = await Promise.all([listOfflineRegions(), getOfflineCacheStats()]);
    setRegions(r);
    setCacheStats({ tileCount: s.tileCount, totalBytes: s.totalBytes, quotaBytes: s.quotaBytes });
  };

  useEffect(() => {
    if (open) {
      refresh();
      const baseZ = Math.max(9, Math.min(14, Math.round(currentZoom)));
      setMinZoom(Math.max(8, baseZ - 1));
      setMaxZoom(Math.min(16, baseZ + 2));
      setStatusMsg(null);
      if (!name) setName(`${activeLayer.shortName} Pack`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, layerId]);

  const estimate = useMemo(() => {
    if (!currentBounds) return { tiles: 0, mb: 0 };
    const tiles = enumerateTilesForBounds(currentBounds, minZoom, maxZoom, 500).length;
    return { tiles, mb: estimateTileDownloadMb(tiles, 24) };
  }, [currentBounds, minZoom, maxZoom]);

  const handleDownload = async () => {
    if (!currentBounds || !downloadableUrl) return;
    setDownloading(true);
    setStatusMsg(null);
    setProgress({ done: 0, total: estimate.tiles || 1, failed: 0, bytes: 0, percent: 0 });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const region = await downloadOfflineRegion({
        name: name || `${activeLayer.shortName} Region`,
        layerId,
        layerLabel: activeLayer.shortName,
        tileUrlTemplate: downloadableUrl,
        bounds: currentBounds,
        minZoom,
        maxZoom,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setStatusMsg(`Saved "${region.name}" (${region.tileCount} tiles · ${formatBytes(region.sizeBytes)})`);
      setName('');
      await refresh();
    } catch {
      setStatusMsg('Download paused or failed. Check connection.');
    } finally {
      setDownloading(false);
      abortRef.current = null;
    }
  };

  const handleDelete = async (id: string) => {
    await deleteOfflineRegion(id);
    await refresh();
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all cached offline map tiles?')) return;
    await clearOfflineTileCache();
    await refresh();
    setStatusMsg('Offline tile cache cleared.');
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm"
            onClick={() => !downloading && onClose()}
          />
          <motion.div
            initial={{ opacity: 0, y: 32, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="fixed inset-x-3 bottom-3 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-[440px] max-h-[85vh] z-50 rounded-3xl hud-glass flex flex-col overflow-hidden"
            role="dialog"
            aria-label="Offline Open-Source Maps"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[var(--emerald)]/15 border border-[var(--emerald)]/30 flex items-center justify-center">
                  <WifiOff className="w-4 h-4 text-[var(--emerald)]" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-extrabold uppercase tracking-wide leading-none">
                    Offline Maps
                  </h3>
                  <p className="text-[10px] font-mono-num text-[var(--muted-foreground)] mt-0.5">
                    {cacheStats.tileCount} tiles cached · {formatBytes(cacheStats.totalBytes) || '0 KB'}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                disabled={downloading}
                className="p-2 rounded-xl hover:bg-white/10 disabled:opacity-40"
                aria-label="Close offline maps"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 scroll-area flex flex-col gap-4">
              {/* Download current viewport */}
              <div className="rounded-2xl bg-[var(--card)]/90 border border-[var(--border)] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono-num uppercase tracking-widest text-[var(--muted-foreground)]">
                    Current Viewport · {activeLayer.name}
                  </span>
                  {!downloadableUrl && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                      Switch to raster layer
                    </span>
                  )}
                </div>

                {downloadableUrl ? (
                  <>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Morning Trail Pack"
                      className="w-full h-9 px-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs mb-3 focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />

                    <div className="grid grid-cols-2 gap-3 mb-3 text-[11px] font-mono-num">
                      <div>
                        <div className="flex justify-between mb-1 text-[var(--muted-foreground)]">
                          <span>Min Zoom</span>
                          <span className="text-[var(--foreground)] font-bold">Z{minZoom}</span>
                        </div>
                        <input
                          type="range"
                          min={8}
                          max={Math.max(8, maxZoom - 1)}
                          value={minZoom}
                          onChange={(e) => setMinZoom(Number(e.target.value))}
                          className="w-full stride-slider"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1 text-[var(--muted-foreground)]">
                          <span>Max Zoom</span>
                          <span className="text-[var(--foreground)] font-bold">Z{maxZoom}</span>
                        </div>
                        <input
                          type="range"
                          min={Math.min(16, minZoom + 1)}
                          max={16}
                          value={maxZoom}
                          onChange={(e) => setMaxZoom(Number(e.target.value))}
                          className="w-full stride-slider"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--muted-foreground)] mb-3">
                      <span>Est. {estimate.tiles} tiles (max 500)</span>
                      <span className="text-[var(--emerald)]">~{estimate.mb} MB</span>
                    </div>

                    {downloading && progress && (
                      <div className="mb-3">
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <motion.div
                            className="h-full bg-[var(--emerald)]"
                            initial={{ width: 0 }}
                            animate={{ width: `${progress.percent}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] font-mono-num text-[var(--muted-foreground)] mt-1">
                          <span>{progress.done}/{progress.total} tiles</span>
                          <span>{formatBytes(progress.bytes)}</span>
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      {downloading ? (
                        <button
                          onClick={() => abortRef.current?.abort()}
                          className="flex-1 h-10 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300 text-xs font-bold"
                        >
                          Cancel Download
                        </button>
                      ) : (
                        <button
                          onClick={handleDownload}
                          disabled={!currentBounds || estimate.tiles === 0}
                          className="flex-1 h-10 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-all"
                        >
                          <DownloadCloud className="w-4 h-4" />
                          Download Area Offline
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
                    Vector layers (OpenFreeMap) stream dynamically. To pin a region permanently offline, switch to{' '}
                    <strong className="text-[var(--foreground)]">OpenTopoMap</strong>,{' '}
                    <strong className="text-[var(--foreground)]">CyclOSM</strong>,{' '}
                    <strong className="text-[var(--foreground)]">OSM</strong>, or{' '}
                    <strong className="text-[var(--foreground)]">Carbon</strong> and tap Download.
                  </p>
                )}

                {statusMsg && (
                  <p className="text-[11px] font-mono-num text-[var(--emerald)] mt-2.5">{statusMsg}</p>
                )}
              </div>

              {/* Saved Regions */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono-num uppercase tracking-widest text-[var(--muted-foreground)] flex items-center gap-1.5">
                    <HardDrive className="w-3 h-3" />
                    Saved Regions ({regions.length})
                  </span>
                  {cacheStats.tileCount > 0 && (
                    <button
                      onClick={handleClearAll}
                      className="text-[10px] font-mono-num text-rose-400 hover:underline"
                    >
                      Purge Cache
                    </button>
                  )}
                </div>

                {regions.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-5 text-center text-xs text-[var(--muted-foreground)]">
                    No pinned regions yet. Viewed open-source map tiles are also auto-cached as you pan.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {regions.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl bg-[var(--card)] border border-[var(--border)] p-3 flex items-center justify-between gap-2"
                      >
                        <button
                          onClick={() => {
                            onJumpToRegion?.(r.bounds, r.layerId);
                            onClose();
                          }}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="text-xs font-bold flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-[var(--emerald)] shrink-0" />
                            {r.name}
                          </div>
                          <div className="text-[10px] font-mono-num text-[var(--muted-foreground)] mt-0.5">
                            {r.layerLabel} · Z{r.minZoom}–Z{r.maxZoom} · {r.tileCount} tiles · {formatBytes(r.sizeBytes)}
                          </div>
                        </button>
                        <button
                          onClick={() => handleDelete(r.id)}
                          className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15"
                          title="Delete offline region"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

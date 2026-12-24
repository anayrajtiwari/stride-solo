import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Compass,
  Flag,
  Footprints,
  Layers,
  MapPin,
  Mountain,
  Navigation,
  Pause,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { classifyFixSource } from '../lib/gps-filter';
import type { DestinationPin } from '../types';
import {
  destinationMetrics,
  fetchMultiRoutes,
  reversePlaceName,
  searchPlaces,
  type PlaceSearchResult,
} from '../lib/routing';
import type { ActivityType, AppSettings, MapLayerId, RunRecord } from '../types';
import type { TrackerState } from '../hooks/useTracker';
import { RouteMap } from '../components/RouteMap';
import { LayerPicker } from '../components/LayerPicker';
import { OfflineRegionModal } from '../components/OfflineRegionModal';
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
import { MAP_LAYERS } from '../lib/maps';

interface RecordViewProps {
  settings: AppSettings;
  tracker: TrackerState;
  activityType: ActivityType;
  onChangeActivity: (type: ActivityType) => void;
  activeLayer: MapLayerId;
  onChangeLayer: (id: MapLayerId) => void;
  onToggle3D: () => void;
  onToggleTrails: () => void;
  onToggleRawOverlay: () => void;
  onOpenCustomSettings: () => void;
  onRequestLocation: (forceReset?: boolean) => void;
  onStart: (simulate?: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onLap: () => void;
  onFinish: (name?: string) => RunRecord | null;
  onDiscard: () => void;
}

export function RecordView({
  settings,
  tracker,
  activityType,
  onChangeActivity,
  activeLayer,
  onChangeLayer,
  onToggle3D,
  onToggleTrails,
  onToggleRawOverlay,
  onOpenCustomSettings,
  onRequestLocation,
  onStart,
  onPause,
  onResume,
  onLap,
  onFinish,
  onDiscard,
}: RecordViewProps) {
  const [layerOpen, setLayerOpen] = useState(false);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [gpsPanelOpen, setGpsPanelOpen] = useState(false);
  const [destSearchOpen, setDestSearchOpen] = useState(false);
  const [pinMode, setPinMode] = useState(false);
  const [destination, setDestination] = useState<DestinationPin | null>(null);
  const [destQuery, setDestQuery] = useState('');
  const [destResults, setDestResults] = useState<PlaceSearchResult[]>([]);
  const [searchingDest, setSearchingDest] = useState(false);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [recenterTrigger, setRecenterTrigger] = useState(0);
  const [savePromptOpen, setSavePromptOpen] = useState(false);
  const [runTitle, setRunTitle] = useState('');
  const [mapBounds, setMapBounds] = useState<[number, number, number, number] | null>(null);
  const [mapZoom, setMapZoom] = useState(13);
  const [jumpToBounds, setJumpToBounds] = useState<[number, number, number, number] | null>(null);

  const isActive = tracker.status === 'recording' || tracker.status === 'paused';
  const currentLayerMeta = MAP_LAYERS.find((l) => l.id === activeLayer) ?? MAP_LAYERS[0];

  const gpsSignalStyle =
    tracker.gpsStatus === 'excellent'
      ? 'text-[var(--emerald)] border-[var(--emerald)]/35'
      : tracker.gpsStatus === 'good'
      ? 'text-sky-300 border-sky-400/35'
      : tracker.gpsStatus === 'weak'
      ? 'text-amber-300 border-amber-400/35'
      : tracker.gpsStatus === 'error'
      ? 'text-rose-300 border-rose-400/35'
      : 'text-[var(--foreground)] border-[var(--border-strong)]';

  const driftRemovedM = Math.max(0, tracker.rawDistanceM - tracker.distanceM);
  const fixInfo = tracker.currentPosition
    ? classifyFixSource(tracker.currentPosition.accuracy)
    : null;

  const isRide = activityType === 'ride';
  const activeDestRoute =
    destination?.routes?.find((r) => r.id === destination.selectedRouteId) ?? destination?.routes?.[0];
  const destStats =
    destination && tracker.currentPosition
      ? destinationMetrics(
          tracker.currentPosition,
          destination,
          activeDestRoute?.distanceM ?? destination.routeDistanceM,
          tracker.currentSpeedMs,
          isRide
        )
      : null;

  const applyDestination = async (lat: number, lon: number, name: string) => {
    const base: DestinationPin = { lat, lon, name };
    setDestination(base);
    setPinMode(false);
    setDestSearchOpen(false);
    setFollowUser(false);
    if (tracker.currentPosition) {
      const swLat = Math.min(tracker.currentPosition.lat, lat);
      const neLat = Math.max(tracker.currentPosition.lat, lat);
      const swLon = Math.min(tracker.currentPosition.lon, lon);
      const neLon = Math.max(tracker.currentPosition.lon, lon);
      setJumpToBounds([swLon - 0.005, swLat - 0.005, neLon + 0.005, neLat + 0.005]);
      setRoutingLoading(true);
      try {
        const routes = await fetchMultiRoutes(tracker.currentPosition, { lat, lon }, isRide ? 'bike' : 'foot');
        if (routes.length > 0) {
          // Fit map cleanly around all discovered routes
          const allBounds = routes.flatMap((r) => r.coords);
          let minLon = tracker.currentPosition.lon, maxLon = tracker.currentPosition.lon;
          let minLat = tracker.currentPosition.lat, maxLat = tracker.currentPosition.lat;
          for (const [rlon, rlat] of allBounds) {
            if (rlon < minLon) minLon = rlon;
            if (rlon > maxLon) maxLon = rlon;
            if (rlat < minLat) minLat = rlat;
            if (rlat > maxLat) maxLat = rlat;
          }
          setJumpToBounds([minLon - 0.003, minLat - 0.003, maxLon + 0.003, maxLat + 0.003]);
          setDestination({
            lat,
            lon,
            name,
            routes,
            selectedRouteId: routes[0].id,
            routeCoords: routes[0].coords,
            routeDistanceM: routes[0].distanceM,
            routeDurationS: routes[0].durationS,
          });
        }
      } finally {
        setRoutingLoading(false);
      }
    } else {
      setJumpToBounds([lon - 0.01, lat - 0.01, lon + 0.01, lat + 0.01]);
    }
  };

  const handleSelectDestRoute = (routeId: string) => {
    setDestination((prev) => {
      if (!prev?.routes) return prev;
      const found = prev.routes.find((r) => r.id === routeId);
      if (!found) return prev;
      return {
        ...prev,
        selectedRouteId: found.id,
        routeCoords: found.coords,
        routeDistanceM: found.distanceM,
        routeDurationS: found.durationS,
      };
    });
  };

  const handleSearchPlaces = async (e: React.FormEvent) => {
    e.preventDefault();
    if (destQuery.trim().length < 2) return;
    setSearchingDest(true);
    try {
      const res = await searchPlaces(
        destQuery,
        tracker.currentPosition?.lat,
        tracker.currentPosition?.lon
      );
      setDestResults(res);
    } finally {
      setSearchingDest(false);
    }
  };

  const handleMapPickDestination = async (lat: number, lon: number) => {
    setPinMode(false);
    const label = await reversePlaceName(lat, lon);
    await applyDestination(lat, lon, label);
  };

  const handleOpenFinish = () => {
    setRunTitle('');
    setSavePromptOpen(true);
  };

  return (
    <div className="relative w-full h-full overflow-hidden reticle-frame">
      <RouteMap
        layerId={activeLayer}
        customMap={settings.customMap}
        terrain3d={settings.terrain3dEnabled}
        trailsOverlay={settings.trailsOverlay}
        showRawOverlay={settings.showRawOverlay}
        filteredTrack={tracker.filteredTrack}
        rawTrack={tracker.rawTrack}
        currentPosition={tracker.currentPosition}
        destination={destination}
        pinMode={pinMode}
        followUser={followUser}
        fitTrigger={fitTrigger}
        recenterTrigger={recenterTrigger}
        jumpToBounds={jumpToBounds}
        onUserPan={() => setFollowUser(false)}
        onMapPickDestination={handleMapPickDestination}
        onSelectDestinationRoute={handleSelectDestRoute}
        onBoundsChange={(b, z) => {
          setMapBounds(b);
          setMapZoom(z);
        }}
      />

      {/* Subtle top/bottom vignette for HUD legibility over any satellite or topo tile */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#050608]/70 via-[#050608]/20 to-transparent z-10" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#050608]/80 via-[#050608]/25 to-transparent z-10" />

      {/* Top Instrument Bar */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 z-20 p-3.5 pt-[max(14px,var(--safe-top))] flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-col gap-1.5">
          {/* Minimal location status pill — tap for coordinates & recalibrate */}
          <button
            onClick={() => setGpsPanelOpen((o) => !o)}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full hud-glass text-xs font-medium active:scale-95 transition-all"
            title="Location accuracy & recalibrate"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                tracker.gpsStatus === 'excellent' || tracker.gpsStatus === 'good'
                  ? 'bg-emerald-400'
                  : tracker.gpsStatus === 'weak'
                  ? 'bg-amber-400'
                  : tracker.gpsStatus === 'error'
                  ? 'bg-rose-400'
                  : 'bg-zinc-400 animate-pulse'
              }`}
            />
            <span className="tabular-nums text-[var(--foreground)]">
              {tracker.currentPosition
                ? `±${Math.round(tracker.currentPosition.accuracy)} m`
                : tracker.gpsStatus === 'error'
                ? 'GPS unavailable'
                : 'Acquiring GPS…'}
            </span>
          </button>

          {/* Subtle notice only when browser/device gives coarse Wi-Fi or IP position */}
          {!tracker.isSimulating && tracker.hasLiveFix && tracker.currentPosition && tracker.currentPosition.accuracy > 50 && !gpsPanelOpen && (
            <button
              onClick={() => setGpsPanelOpen(true)}
              className="px-3 py-1 rounded-full hud-glass text-[11px] text-amber-300 text-left"
            >
              Approximate location · ±{Math.round(tracker.currentPosition.accuracy)} m
            </button>
          )}

          {/* Minimal Location Details Popover */}
          <AnimatePresence>
            {gpsPanelOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.16 }}
                className="w-[256px] rounded-2xl hud-glass p-4 text-xs"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-semibold text-[var(--foreground)]">Location</span>
                  <button
                    onClick={() => setGpsPanelOpen(false)}
                    className="p-1 rounded-full hover:bg-white/10"
                    aria-label="Close"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {tracker.currentPosition ? (
                  <div className="flex flex-col gap-2 text-[var(--muted-foreground)] tabular-nums">
                    <div className="flex justify-between">
                      <span>Source</span>
                      <span className="text-[var(--foreground)] font-medium">{fixInfo?.label}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Accuracy</span>
                      <span className="text-[var(--foreground)] font-medium">±{tracker.currentPosition.accuracy.toFixed(1)} m</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Coords</span>
                      <span className="text-[var(--foreground)]">
                        {tracker.currentPosition.lat.toFixed(4)}, {tracker.currentPosition.lon.toFixed(4)}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-[var(--muted-foreground)] pt-2 border-t border-[var(--border)]">
                      {fixInfo?.hint}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--muted-foreground)]">Waiting for location signal.</p>
                )}

                <button
                  onClick={() => {
                    setFollowUser(true);
                    setRecenterTrigger((n) => n + 1);
                    onRequestLocation(true);
                  }}
                  className="mt-3 w-full h-9 rounded-xl bg-[var(--foreground)] text-[var(--background)] text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh location
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {tracker.gpsError && !tracker.isSimulating && (
            <div className="px-3 py-1.5 rounded-xl hud-glass text-[11px] text-amber-300 max-w-[260px]">
              {tracker.gpsError}
            </div>
          )}
        </div>

        {/* Right Floating Instrument Rail */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <button
            onClick={() => setLayerOpen(true)}
            className="h-10 px-3 rounded-2xl hud-glass flex items-center gap-2 hover:border-[var(--primary)]/50 transition-all active:scale-95"
            aria-label="Open map atlas"
          >
            <Layers className="w-4 h-4 text-[var(--primary)]" />
            <span className="font-display text-sm font-extrabold uppercase tracking-wider hidden sm:inline">
              {currentLayerMeta.shortName}
            </span>
          </button>

          <button
            onClick={() => {
              setDestSearchOpen((v) => !v);
              setPinMode(false);
            }}
            className={`w-10 h-10 rounded-2xl hud-glass flex items-center justify-center transition-all active:scale-95 ${
              destination || destSearchOpen ? 'border-[var(--volt)] text-[var(--volt)]' : 'text-[var(--foreground)]'
            }`}
            aria-label="Set destination pin"
            title="Set travel destination marker"
          >
            <MapPin className="w-4 h-4" />
          </button>

          <button
            onClick={() => setOfflineOpen(true)}
            className="w-10 h-10 rounded-2xl hud-glass flex items-center justify-center text-[var(--emerald)] hover:border-[var(--emerald)]/50 transition-all active:scale-95"
            aria-label="Offline maps"
            title="Offline maps"
          >
            <WifiOff className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setFollowUser(true);
              setRecenterTrigger((n) => n + 1);
              if (!tracker.hasLiveFix && !tracker.isSimulating) {
                onRequestLocation();
              } else {
                setFitTrigger((n) => n + 1);
              }
            }}
            className={`w-10 h-10 rounded-2xl hud-glass flex items-center justify-center transition-all active:scale-95 ${
              followUser ? 'text-[var(--emerald)]' : 'text-[var(--muted-foreground)]'
            }`}
            aria-label="Locate me"
            title={followUser ? 'Locked to your location' : 'Fly to my location'}
          >
            <Compass className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3-2-1 Countdown */}
      <AnimatePresence>
        {tracker.status === 'countdown' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050608]/82 backdrop-blur-lg"
          >
            <motion.div
              key={tracker.countdownValue}
              initial={{ scale: 0.45, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.5, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className="font-display italic text-[170px] font-black text-[var(--primary)] leading-none drop-shadow-[0_0_55px_rgba(255,69,0,0.55)]"
            >
              {tracker.countdownValue}
            </motion.div>
            <p className="text-[11px] font-mono-num tracking-[0.28em] uppercase text-[var(--foreground)]/75 mt-2">
              {tracker.isSimulating ? 'INITIALIZING DEMO GPS STREAM' : 'CALIBRATING KALMAN FILTER'}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tap-to-Pin Banner */}
      <AnimatePresence>
        {pinMode && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full hud-glass border-[var(--volt)]/60 flex items-center gap-2 text-xs font-mono-num text-[var(--volt)]"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Tap anywhere on map to drop pin</span>
            <button onClick={() => setPinMode(false)} className="ml-1 text-[var(--foreground)] hover:opacity-75">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Destination Search Popover */}
      <AnimatePresence>
        {destSearchOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-30 bg-black/35"
              onClick={() => setDestSearchOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="fixed right-3 top-16 z-40 w-[min(340px,calc(100vw-24px))] rounded-3xl hud-glass p-4"
            >
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[var(--volt)]" />
                  <h3 className="font-display text-lg font-extrabold uppercase tracking-wider">Destination Marker</h3>
                </div>
                <button onClick={() => setDestSearchOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSearchPlaces} className="flex gap-2 mb-2.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={destQuery}
                    onChange={(e) => setDestQuery(e.target.value)}
                    placeholder="Search park, cafe, landmark…"
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border-strong)] text-xs focus:outline-none focus:ring-1 focus:ring-[var(--volt)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchingDest}
                  className="h-9 px-3 rounded-xl bg-[var(--volt)] text-zinc-950 font-display text-xs font-black uppercase tracking-wider"
                >
                  {searchingDest ? '…' : 'Go'}
                </button>
              </form>

              <button
                onClick={() => {
                  setDestSearchOpen(false);
                  setPinMode(true);
                }}
                className="w-full h-9 rounded-xl border border-dashed border-[var(--volt)]/50 bg-[var(--volt)]/10 text-[var(--volt)] text-xs font-bold flex items-center justify-center gap-1.5 mb-2"
              >
                <MapPin className="w-3.5 h-3.5" />
                Or Tap Directly on Map
              </button>

              {destResults.length > 0 && (
                <div className="flex flex-col gap-1 max-h-48 scroll-area">
                  {destResults.map((r, i) => (
                    <button
                      key={`${r.lat}-${r.lon}-${i}`}
                      onClick={() => void applyDestination(r.lat, r.lon, r.name)}
                      className="text-left px-3 py-2 rounded-xl hover:bg-white/10 transition-colors"
                    >
                      <div className="text-xs font-bold truncate">{r.name}</div>
                      <div className="text-[10px] text-[var(--muted-foreground)] truncate">{r.subtitle}</div>
                    </button>
                  ))}
                </div>
              )}

              {destination && (
                <button
                  onClick={() => {
                    setDestination(null);
                    setDestSearchOpen(false);
                  }}
                  className="mt-2 w-full h-8 rounded-xl border border-rose-500/35 text-rose-400 text-[11px] font-bold"
                >
                  Clear Current Destination
                </button>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Bottom Glass Cockpit */}
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 px-3 pb-[calc(86px+var(--safe-bottom))] md:pb-6 flex flex-col items-center gap-2">
        {/* Live Destination Guidance + VIBGYOR Multi-Route Selector */}
        <AnimatePresence>
          {destination && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="pointer-events-auto w-full max-w-lg rounded-2xl hud-glass px-3.5 py-2.5 flex flex-col gap-2"
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border border-white/15"
                  style={{ backgroundColor: `${activeDestRoute?.color || '#8b5cf6'}25` }}
                >
                  <Navigation
                    className="w-4 h-4"
                    style={{
                      color: activeDestRoute?.color || '#8b5cf6',
                      transform: destStats ? `rotate(${destStats.bearing}deg)` : undefined,
                    }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold truncate">{destination.name}</div>
                  <div className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                    {routingLoading
                      ? 'Finding routes…'
                      : destStats
                      ? `${formatDistance(destStats.distanceM, settings.units)} ${distanceUnitLabel(settings.units)} · ${destStats.compass} ${destStats.bearing}° · ~${destStats.etaMinutes} min`
                      : 'Destination pinned'}
                  </div>
                </div>
                <button
                  onClick={() => setDestination(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--muted-foreground)]"
                  aria-label="Clear destination"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {destination.routes && destination.routes.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {destination.routes.map((r) => {
                    const isSel = r.id === (destination.selectedRouteId || destination.routes![0].id);
                    return (
                      <button
                        key={r.id}
                        onClick={() => handleSelectDestRoute(r.id)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium tabular-nums flex items-center gap-1.5 border transition-all ${
                          isSel
                            ? 'bg-white/[0.12] border-white/40 text-[var(--foreground)]'
                            : 'bg-white/[0.03] border-white/10 text-[var(--muted-foreground)] hover:bg-white/[0.07]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                        <span>{formatDistance(r.distanceM, settings.units, 2)} {distanceUnitLabel(settings.units)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="pointer-events-auto w-full max-w-lg rounded-[28px] hud-glass p-4 sm:p-5">
          {isActive ? (
            <>
              {tracker.isAutoPaused && tracker.status === 'recording' && (
                <div className="mb-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-400/35 text-center text-[10px] font-mono-num font-bold uppercase tracking-[0.22em] text-amber-300">
                  AUTO-PAUSED · GPS NOT MOVING
                </div>
              )}

              {/* Monumental Telemetry Row */}
              <div className="grid grid-cols-12 gap-2 items-end pb-3 border-b border-[var(--border)]">
                <div className="col-span-5">
                  <div className="text-[9px] font-mono-num uppercase tracking-[0.2em] text-[var(--muted-foreground)]">
                    Distance ({distanceUnitLabel(settings.units)})
                  </div>
                  <div className="font-display text-5xl sm:text-6xl font-black italic leading-[0.88] tracking-tight text-[var(--foreground)] mt-0.5">
                    {formatDistance(tracker.distanceM, settings.units)}
                  </div>
                </div>

                <div className="col-span-4 text-center">
                  <div className="text-[9px] font-mono-num uppercase tracking-[0.2em] text-[var(--muted-foreground)]">
                    {isRide ? `Speed (${speedUnitLabel(settings.units)})` : `Pace ${paceUnitLabel(settings.units)}`}
                  </div>
                  <div className="font-display text-4xl sm:text-5xl font-black leading-[0.92] text-[var(--primary)] mt-0.5">
                    {isRide
                      ? formatSpeed(tracker.currentSpeedMs, settings.units)
                      : formatPace(tracker.currentPaceSecPerKm || tracker.avgPaceSecPerKm, settings.units)}
                  </div>
                </div>

                <div className="col-span-3 text-right">
                  <div className="text-[9px] font-mono-num uppercase tracking-[0.2em] text-[var(--muted-foreground)]">
                    Time
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-extrabold leading-[0.95] mt-0.5">
                    {formatDuration(tracker.movingS)}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono-num py-2.5 text-[var(--muted-foreground)]">
                <span className="text-[var(--foreground)] font-bold">
                  {formatSpeed(tracker.currentSpeedMs, settings.units)} {speedUnitLabel(settings.units).toUpperCase()}
                </span>
                <span>AVG {formatPace(tracker.avgPaceSecPerKm, settings.units)}{paceUnitLabel(settings.units)}</span>
                <span className="text-[var(--emerald)]">
                  +{formatElevation(tracker.eleGainM, settings.units)}{elevationUnitLabel(settings.units)}
                </span>
                <span>{tracker.laps.length} LAPS</span>
              </div>

              <div className="flex items-center justify-center gap-2.5">
                <button
                  onClick={onLap}
                  className="h-12 w-12 rounded-2xl bg-[var(--card-elevated)] border border-[var(--border-strong)] flex items-center justify-center hover:bg-white/10 active:scale-95 transition-all"
                  aria-label="Mark lap"
                >
                  <Flag className="w-4.5 h-4.5 text-sky-400" />
                </button>

                {tracker.status === 'recording' ? (
                  <button
                    onClick={onPause}
                    className="flex-1 h-12 rounded-2xl bg-[#ffb020] hover:bg-amber-400 text-zinc-950 font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all"
                  >
                    <Pause className="w-4.5 h-4.5 fill-current" />
                    Pause
                  </button>
                ) : (
                  <button
                    onClick={onResume}
                    className="flex-1 h-12 rounded-2xl bg-[var(--emerald)] hover:brightness-110 text-zinc-950 font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all"
                  >
                    <Play className="w-4.5 h-4.5 fill-current" />
                    Resume
                  </button>
                )}

                <button
                  onClick={handleOpenFinish}
                  className="h-12 px-5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-display text-lg font-extrabold uppercase tracking-wider flex items-center gap-1.5 shadow-lg active:scale-[0.98] transition-all"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-3">
              {tracker.saveWarning && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-2 text-[11px] font-mono-num text-amber-200">
                  {tracker.saveWarning}
                </div>
              )}

              {/* Run / Cycle activity toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--card-elevated)] border border-[var(--border)]">
                <button
                  onClick={() => onChangeActivity('run')}
                  className={`h-9 rounded-xl font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                    !isRide ? 'bg-[var(--primary)] text-white shadow' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  Run
                </button>
                <button
                  onClick={() => onChangeActivity('ride')}
                  className={`h-9 rounded-xl font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                    isRide ? 'bg-[var(--primary)] text-white shadow' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5" />
                  Cycle
                </button>
              </div>

              {/* Calm Acquiring GPS strip instead of nagging permission prompt every restart */}
              {!tracker.hasLiveFix && (
                tracker.permissionState === 'denied' ? (
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-amber-300">Location disabled</div>
                      <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 leading-snug">
                        Allow location in phone or browser settings to track GPS.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setFollowUser(true);
                        setRecenterTrigger((n) => n + 1);
                        onRequestLocation(true);
                      }}
                      className="h-8 px-3 rounded-xl bg-amber-400 text-zinc-950 text-xs font-semibold shrink-0"
                    >
                      Allow
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white/[0.04] border border-[var(--border)] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[var(--muted-foreground)]">
                    <span className="w-2 h-2 rounded-full bg-[var(--primary)] animate-pulse shrink-0" />
                    <span>Acquiring your GPS…</span>
                  </div>
                )
              )}

              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-semibold tracking-tight">
                    {tracker.hasLiveFix ? 'Ready when you are' : 'Ready to track'}
                  </h2>
                  <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                    {isRide ? 'Cycling · Auto-pause below 5 km/h' : 'Running · Auto-pause when stopped'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/[0.06] text-[11px] font-medium text-[var(--muted-foreground)]">
                  {currentLayerMeta.shortName}
                </span>
              </div>

              <button
                onClick={() => onStart(false)}
                className="w-full h-12 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(242,75,29,0.28)] active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                Start {isRide ? 'ride' : 'run'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Finish & Save Modal */}
      <AnimatePresence>
        {savePromptOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="w-full max-w-sm rounded-3xl hud-glass p-5"
            >
              <div className="text-[10px] font-mono-num uppercase tracking-[0.2em] text-[var(--emerald)]">
                Session Complete
              </div>
              <h3 className="font-display text-3xl font-black uppercase tracking-tight leading-none mt-1">
                Log Solo Run
              </h3>
              <p className="text-xs font-mono-num text-[var(--muted-foreground)] mt-1.5">
                {formatDistance(tracker.distanceM, settings.units)} {distanceUnitLabel(settings.units)} ·{' '}
                {formatDuration(tracker.movingS)} · -{Math.round(driftRemovedM)}m drift
              </p>

              <label className="block mt-4 mb-1.5 text-xs font-medium text-[var(--muted-foreground)]">
                Activity name
              </label>
              <input
                type="text"
                value={runTitle}
                onChange={(e) => setRunTitle(e.target.value)}
                placeholder="Name the activity"
                autoFocus
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--card-elevated)] border border-[var(--border-strong)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
              />

              <div className="flex items-center gap-2 mt-5">
                <button
                  onClick={() => {
                    setSavePromptOpen(false);
                    onDiscard();
                  }}
                  className="px-3.5 h-10 rounded-xl border border-rose-500/35 text-rose-400 hover:bg-rose-500/10 text-xs font-bold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Trash
                </button>
                <button
                  onClick={() => setSavePromptOpen(false)}
                  className="px-3.5 h-10 rounded-xl border border-[var(--border-strong)] text-xs font-bold hover:bg-white/5"
                >
                  Back
                </button>
                <button
                  onClick={() => {
                    setSavePromptOpen(false);
                    onFinish(runTitle);
                  }}
                  className="flex-1 h-10 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-display text-base font-extrabold uppercase tracking-wider"
                >
                  Save
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
        onOpenCustomSettings={onOpenCustomSettings}
        onClose={() => setLayerOpen(false)}
      />

      <OfflineRegionModal
        open={offlineOpen}
        layerId={activeLayer}
        customMap={settings.customMap}
        currentBounds={mapBounds}
        currentZoom={mapZoom}
        onJumpToRegion={(bounds, lId) => {
          onChangeLayer(lId);
          setFollowUser(false);
          setJumpToBounds(bounds);
        }}
        onClose={() => setOfflineOpen(false)}
      />
    </div>
  );
}

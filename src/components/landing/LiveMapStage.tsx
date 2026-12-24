import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { useReducedMotion } from 'framer-motion';
import { Bike, Compass, Footprints, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import type { CustomMapConfig, MapLayerId } from '../../types';
import { buildMapStyle, MAP_LAYERS } from '../../lib/maps';
import { registerOfflineTileProtocol } from '../../lib/offline-maps';

type StageLens = 'routing' | 'signal';
type SportMode = 'run' | 'cycle';

const FEATURED_LAYER_IDS: MapLayerId[] = [
  'cycling',
  'topo',
  'satellite',
  'dark',
  'ofm-liberty',
  'ofm-positron',
];

const FEATURED_LAYERS = FEATURED_LAYER_IDS.map(
  (id) => MAP_LAYERS.find((m) => m.id === id) ?? MAP_LAYERS[0]
);

const DEFAULT_CUSTOM_MAP: CustomMapConfig = {
  name: '',
  mode: 'xyz',
  url: '',
  apiKey: '',
  attribution: '',
  maxZoom: 19,
};

// Geographically real Golden Gate Park -> Ocean Beach VIBGYOR paths [lon, lat]
const VIBGYOR_GEO_ROUTES: Array<{
  id: string;
  label: string;
  color: string;
  distKm: number;
  elevM: number;
  bearing: string;
  runMin: number;
  cycleMin: number;
  coords: [number, number][];
}> = [
  {
    id: 'violet',
    label: 'JFK Direct · Shortest',
    color: '#8b5cf6',
    distKm: 4.5,
    elevM: 21,
    bearing: 'W 268°',
    runMin: 22,
    cycleMin: 10,
    coords: [
      [-122.4602, 37.7722],
      [-122.4705, 37.7713],
      [-122.4816, 37.7703],
      [-122.4932, 37.7697],
      [-122.5028, 37.7695],
      [-122.5096, 37.7694],
    ],
  },
  {
    id: 'blue',
    label: 'Stow Lake Canal',
    color: '#2563eb',
    distKm: 4.9,
    elevM: 34,
    bearing: 'WNW 274°',
    runMin: 25,
    cycleMin: 11,
    coords: [
      [-122.4602, 37.7722],
      [-122.4688, 37.7729],
      [-122.4769, 37.7728],
      [-122.4834, 37.7712],
      [-122.4935, 37.7708],
      [-122.5032, 37.7705],
      [-122.5096, 37.7694],
    ],
  },
  {
    id: 'green',
    label: 'Arboretum Trail',
    color: '#16a34a',
    distKm: 5.3,
    elevM: 42,
    bearing: 'WSW 261°',
    runMin: 27,
    cycleMin: 13,
    coords: [
      [-122.4602, 37.7722],
      [-122.4648, 37.7681],
      [-122.4748, 37.7675],
      [-122.4846, 37.7677],
      [-122.4958, 37.7681],
      [-122.5042, 37.7684],
      [-122.5096, 37.7694],
    ],
  },
  {
    id: 'orange',
    label: 'South Ridge Path',
    color: '#f97316',
    distKm: 5.8,
    elevM: 58,
    bearing: 'SW 254°',
    runMin: 30,
    cycleMin: 14,
    coords: [
      [-122.4602, 37.7722],
      [-122.4631, 37.7662],
      [-122.4735, 37.7654],
      [-122.4864, 37.7651],
      [-122.4981, 37.7656],
      [-122.5062, 37.7668],
      [-122.5096, 37.7694],
    ],
  },
  {
    id: 'red',
    label: 'North Coastal Scenic · Longest',
    color: '#ef4444',
    distKm: 6.4,
    elevM: 79,
    bearing: 'NW 286°',
    runMin: 34,
    cycleMin: 16,
    coords: [
      [-122.4602, 37.7722],
      [-122.4664, 37.7747],
      [-122.4785, 37.7749],
      [-122.4902, 37.7744],
      [-122.5015, 37.7736],
      [-122.5082, 37.7718],
      [-122.5096, 37.7694],
    ],
  },
];

// Smooth closed park loop around Polo Field + JFK Drive for Signal telemetry mode
const LOOP_COORDS: [number, number][] = Array.from({ length: 64 }, (_, i) => {
  const t = (i / 63) * Math.PI * 2;
  const lon = -122.486 + Math.cos(t) * 0.0155;
  const lat = 37.7688 + Math.sin(t) * 0.0034;
  return [lon, lat];
});

// Multipath raw drift simulation derived deterministically around the real loop
const RAW_LOOP_COORDS: [number, number][] = LOOP_COORDS.map(([lon, lat], i) => {
  const spike = i % 9 === 0 ? 0.0011 : 0.00032;
  return [lon + Math.sin(i * 11.3) * spike, lat + Math.cos(i * 9.7) * (spike * 0.65)];
});

const SOURCE_ID = 'stride-stage-geo';
const LAYER_IDS = [
  'stride-raw-line',
  'stride-route-inactive',
  'stride-route-halo',
  'stride-route-active',
  'stride-pins',
  'stride-puck-ring',
  'stride-puck-dot',
];

export function LiveMapStage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const [layerId, setLayerId] = useState<MapLayerId>('cycling');
  const [lens, setLens] = useState<StageLens>('routing');
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [showRawGps, setShowRawGps] = useState(true);
  const [sport, setSport] = useState<SportMode>('run');
  const [pausedSim, setPausedSim] = useState(false);
  const [loopStep, setLoopStep] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);

  // Advance runner puck cleanly in Signal lens
  useEffect(() => {
    if (lens !== 'signal' || pausedSim || shouldReduceMotion) return;
    const ms = sport === 'cycle' ? 65 : 105;
    const id = window.setInterval(() => {
      setLoopStep((s) => (s + 1) % LOOP_COORDS.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [lens, pausedSim, sport, shouldReduceMotion]);

  const buildFeatureCollection = useCallback(() => {
    const features: Array<{
      type: 'Feature';
      properties: Record<string, string>;
      geometry: { type: 'LineString'; coordinates: [number, number][] } | { type: 'Point'; coordinates: [number, number] };
    }> = [];

    if (lens === 'routing') {
      VIBGYOR_GEO_ROUTES.forEach((r, idx) => {
        features.push({
          type: 'Feature',
          properties: {
            kind: idx === selectedRouteIdx ? 'active-route' : 'inactive-route',
            color: r.color,
          },
          geometry: { type: 'LineString', coordinates: r.coords },
        });
      });

      features.push(
        {
          type: 'Feature',
          properties: { kind: 'pin-start', color: '#ffffff' },
          geometry: { type: 'Point', coordinates: VIBGYOR_GEO_ROUTES[0].coords[0] },
        },
        {
          type: 'Feature',
          properties: { kind: 'pin-end', color: '#ef4444' },
          geometry: {
            type: 'Point',
            coordinates: VIBGYOR_GEO_ROUTES[0].coords[VIBGYOR_GEO_ROUTES[0].coords.length - 1],
          },
        }
      );
    } else {
      if (showRawGps) {
        features.push({
          type: 'Feature',
          properties: { kind: 'raw-line', color: '#fbbf24' },
          geometry: { type: 'LineString', coordinates: RAW_LOOP_COORDS },
        });
      }

      features.push({
        type: 'Feature',
        properties: { kind: 'active-route', color: '#f24b1d' },
        geometry: { type: 'LineString', coordinates: LOOP_COORDS },
      });

      const pt = LOOP_COORDS[loopStep];
      features.push({
        type: 'Feature',
        properties: { kind: 'puck', color: pausedSim ? '#fbbf24' : '#f24b1d' },
        geometry: { type: 'Point', coordinates: pt },
      });
    }

    return { type: 'FeatureCollection' as const, features };
  }, [lens, selectedRouteIdx, showRawGps, loopStep, pausedSim]);

  const syncGeoLayers = useCallback(
    (map: MapLibreMap) => {
      try {
        const existing = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
        const data = buildFeatureCollection();
        if (existing) {
          existing.setData(data);
          return;
        }

        map.addSource(SOURCE_ID, { type: 'geojson', data });

        map.addLayer({
          id: 'stride-raw-line',
          type: 'line',
          source: SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'raw-line'],
          paint: {
            'line-color': '#fbbf24',
            'line-width': 2.2,
            'line-opacity': 0.85,
            'line-dasharray': [2, 2],
          },
        });

        map.addLayer({
          id: 'stride-route-inactive',
          type: 'line',
          source: SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'inactive-route'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 3.5,
            'line-opacity': 0.55,
          },
        });

        map.addLayer({
          id: 'stride-route-halo',
          type: 'line',
          source: SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'active-route'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 12,
            'line-opacity': 0.24,
          },
        });

        map.addLayer({
          id: 'stride-route-active',
          type: 'line',
          source: SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'active-route'],
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 5.2,
            'line-opacity': 0.98,
          },
        });

        map.addLayer({
          id: 'stride-pins',
          type: 'circle',
          source: SOURCE_ID,
          filter: ['in', ['get', 'kind'], ['literal', ['pin-start', 'pin-end']]],
          paint: {
            'circle-radius': ['case', ['==', ['get', 'kind'], 'pin-end'], 7.5, 6],
            'circle-color': ['get', 'color'],
            'circle-stroke-width': 2.5,
            'circle-stroke-color': ['case', ['==', ['get', 'kind'], 'pin-end'], '#ffffff', '#0b0c0f'],
          },
        });

        map.addLayer({
          id: 'stride-puck-ring',
          type: 'circle',
          source: SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'puck'],
          paint: {
            'circle-radius': 15,
            'circle-color': ['get', 'color'],
            'circle-opacity': 0.28,
          },
        });

        map.addLayer({
          id: 'stride-puck-dot',
          type: 'circle',
          source: SOURCE_ID,
          filter: ['==', ['get', 'kind'], 'puck'],
          paint: {
            'circle-radius': 6.5,
            'circle-color': '#ffffff',
            'circle-stroke-width': 3,
            'circle-stroke-color': ['get', 'color'],
          },
        });
      } catch {
        // Ignore transient style reload timing
      }
    },
    [buildFeatureCollection]
  );

  // Initialize MapLibre GL once (must register offline:// tile protocol first)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    registerOfflineTileProtocol();

    const isMobile = window.innerWidth < 640;
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;

    let map: MapLibreMap | null = null;
    try {
      map = new maplibregl.Map({
        container: el,
        style: buildMapStyle('cycling', DEFAULT_CUSTOM_MAP),
        center: [-122.485, 37.7694],
        zoom: isMobile ? 12.05 : 13.15,
        pitch: isMobile ? 10 : 18,
        scrollZoom: false,
        cooperativeGestures: isTouch,
        attributionControl: false,
      });

      map.on('load', () => {
        setMapReady(true);
        if (map) syncGeoLayers(map);
      });

      map.on('style.load', () => {
        if (map) syncGeoLayers(map);
      });

      mapRef.current = map;
    } catch {
      setMapError(true);
    }

    return () => {
      if (map) {
        for (const id of LAYER_IDS) {
          if (map.getLayer(id)) map.removeLayer(id);
        }
        map.remove();
      }
      mapRef.current = null;
    };
  }, []);

  // Re-sync GeoJSON when state changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    syncGeoLayers(map);
  }, [syncGeoLayers]);

  // Switch live MapLibre style cleanly
  const handleLayerSwitch = (nextId: MapLayerId) => {
    setLayerId(nextId);
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(buildMapStyle(nextId, DEFAULT_CUSTOM_MAP));
    map.once('style.load', () => {
      syncGeoLayers(map);
    });
  };

  const handleResetView = () => {
    const isMobile = window.innerWidth < 640;
    mapRef.current?.easeTo({
      center: [-122.485, 37.7694],
      zoom: isMobile ? 12.05 : 13.15,
      pitch: isMobile ? 10 : 18,
      bearing: 0,
      duration: 500,
    });
  };

  const activeRoute = VIBGYOR_GEO_ROUTES[selectedRouteIdx];
  const currentMeta = FEATURED_LAYERS.find((m) => m.id === layerId) ?? FEATURED_LAYERS[0];

  const liveMetrics = useMemo(() => {
    const progress = loopStep / LOOP_COORDS.length;
    if (sport === 'run') {
      const sec = Math.round(272 + Math.sin(loopStep * 0.25) * 10);
      return {
        dist: `${(1.4 + progress * 3.8).toFixed(2)} km`,
        paceOrSpeed: pausedSim ? '--:--' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} /km`,
        label: 'Moving Pace',
      };
    }
    const kmh = pausedSim ? 0 : 28.6 + Math.sin(loopStep * 0.2) * 2.8;
    return {
      dist: `${(5.2 + progress * 12.4).toFixed(2)} km`,
      paceOrSpeed: `${kmh.toFixed(1)} km/h`,
      label: 'Live Speed',
    };
  }, [loopStep, sport, pausedSim]);

  return (
    <div className="rounded-[22px] sm:rounded-[28px] border border-black/[0.1] bg-[#0d1015] shadow-[0_32px_90px_-34px_rgba(11,12,15,0.28)] overflow-hidden">
      {/* Top Instrument Bar inside Map Bezel */}
      <div className="px-3 sm:px-5 py-2.5 sm:py-3 bg-[#0e1117] border-b border-white/[0.08] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
        {/* Lens Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.06] border border-white/[0.08] self-start">
          <button
            onClick={() => setLens('routing')}
            className={`px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
              lens === 'routing'
                ? 'bg-white text-[#0b0c0f]'
                : 'text-[#c4c9d4] hover:text-white'
            }`}
          >
            VIBGYOR Pathfinder
          </button>
          <button
            onClick={() => setLens('signal')}
            className={`px-3 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
              lens === 'signal'
                ? 'bg-white text-[#0b0c0f]'
                : 'text-[#c4c9d4] hover:text-white'
            }`}
          >
            Kalman Signal
            <span className="hidden sm:inline"> + Auto-Pause</span>
          </button>
        </div>

        {/* Live Map Layer Switcher */}
        <div className="flex items-center gap-1 overflow-x-auto scroll-area w-full sm:w-auto">
          {FEATURED_LAYERS.map((m) => {
            const active = m.id === layerId;
            return (
              <button
                key={m.id}
                onClick={() => handleLayerSwitch(m.id)}
                className={`shrink-0 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-medium border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                  active
                    ? 'bg-[#f24b1d] border-[#f24b1d] text-white'
                    : 'bg-transparent border-white/[0.1] text-[#b4bac6] hover:text-white hover:border-white/25'
                }`}
              >
                {m.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Interactive MapLibre Canvas */}
      <div className="relative h-[430px] sm:h-[490px] w-full bg-[#131720]">
        {!mapError ? (
          <div ref={containerRef} className="h-full w-full" aria-label="Interactive live Stride map stage" />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-xs text-white/70">
            Interactive map unavailable on this browser context
          </div>
        )}

        {!mapReady && !mapError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#101319]/60 backdrop-blur-sm">
            <span className="text-xs font-medium text-white/80">Loading {currentMeta.name} tiles…</span>
          </div>
        )}

        {/* Top-Left Layer Info Tag */}
        <div className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-4 z-10 flex items-center gap-2 max-w-[calc(100%-64px)]">
          <div className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-[#0b0c0f]/82 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white flex items-center gap-2 truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            <span className="truncate">
              {currentMeta.name} · Golden Gate Park
              <span className="hidden sm:inline"> · Drag map to explore</span>
            </span>
          </div>
        </div>

        {/* Top-Right Zoom / Reset Controls (scrollZoom intentionally disabled to preserve page scroll) */}
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 flex flex-col gap-1.5">
          <button
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            aria-label="Zoom in map"
            className="w-9 h-9 rounded-xl bg-[#0b0c0f]/85 hover:bg-[#0b0c0f] text-white border border-white/15 flex items-center justify-center backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            aria-label="Zoom out map"
            className="w-9 h-9 rounded-xl bg-[#0b0c0f]/85 hover:bg-[#0b0c0f] text-white border border-white/15 flex items-center justify-center backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={handleResetView}
            aria-label="Reset map center"
            className="w-9 h-9 rounded-xl bg-[#0b0c0f]/85 hover:bg-[#0b0c0f] text-white border border-white/15 flex items-center justify-center backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Bottom Floating Stride Telemetry HUD */}
        <div className="absolute inset-x-2.5 bottom-2.5 sm:inset-x-5 sm:bottom-4 z-10">
          {lens === 'routing' ? (
            <div className="rounded-2xl bg-[#0b0c0f]/88 backdrop-blur-xl border border-white/15 p-2.5 sm:p-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pb-2 sm:pb-3 border-b border-white/10">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium">
                  <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f24b1d] shrink-0" />
                  <span className="truncate max-w-[165px] sm:max-w-none">{activeRoute.label}</span>
                  <span className="text-white/50">·</span>
                  <span className="font-mono-num text-white/90 shrink-0">{activeRoute.distKm.toFixed(1)} km</span>
                  <span className="hidden sm:inline text-white/50">·</span>
                  <span className="hidden sm:inline text-white/75">+{activeRoute.elevM}m</span>
                </div>
                <div className="text-[11px] sm:text-xs font-mono-num text-white/80">
                  {activeRoute.bearing} · {activeRoute.runMin}m run / {activeRoute.cycleMin}m ride
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto scroll-area pt-2 sm:pt-2.5">
                {VIBGYOR_GEO_ROUTES.map((r, idx) => {
                  const selected = idx === selectedRouteIdx;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedRouteIdx(idx)}
                      className={`shrink-0 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f24b1d] ${
                        selected
                          ? 'bg-white text-[#0b0c0f] border-white'
                          : 'bg-white/[0.06] text-white/85 border-white/10 hover:bg-white/[0.12]'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ background: r.color }} />
                      <span>{r.distKm.toFixed(1)} km</span>
                    </button>
                  );
                })}
                <span className="ml-auto hidden sm:inline text-[11px] text-white/60 pl-2 shrink-0">
                  Violet = shortest · Red = longest
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0b0c0f]/88 backdrop-blur-xl border border-white/15 p-2.5 sm:p-4 text-white flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center justify-between sm:justify-start gap-4 sm:gap-5">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/60">Distance</div>
                  <div className="font-display text-lg sm:text-xl font-bold tabular-nums">{liveMetrics.dist}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/60">{liveMetrics.label}</div>
                  <div className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#f24b1d]">
                    {liveMetrics.paceOrSpeed}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-medium border ${
                    pausedSim
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                      : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
                  }`}
                >
                  {pausedSim ? 'PAUSED' : 'LOCKED'}
                  <span className="hidden sm:inline">{pausedSim ? ' (< 0.45 m/s)' : ' · KALMAN'}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <div className="inline-flex p-0.5 rounded-full bg-white/[0.08] border border-white/10">
                  <button
                    onClick={() => setSport('run')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                      sport === 'run' ? 'bg-white text-[#0b0c0f]' : 'text-white/75'
                    }`}
                  >
                    <Footprints className="w-3 h-3" /> Run
                  </button>
                  <button
                    onClick={() => setSport('cycle')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                      sport === 'cycle' ? 'bg-white text-[#0b0c0f]' : 'text-white/75'
                    }`}
                  >
                    <Bike className="w-3 h-3" /> Cycle
                  </button>
                </div>

                <button
                  onClick={() => setShowRawGps((v) => !v)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-medium border transition-colors ${
                    showRawGps
                      ? 'bg-amber-400/15 border-amber-400/35 text-amber-200'
                      : 'bg-white/[0.06] border-white/15 text-white/75'
                  }`}
                >
                  {showRawGps ? 'Raw Drift: On' : 'Raw Drift: Off'}
                </button>

                <button
                  onClick={() => setPausedSim((p) => !p)}
                  className="px-3.5 py-1.5 rounded-full bg-white text-[#0b0c0f] text-[11px] font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
                >
                  {pausedSim ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  <span>{pausedSim ? 'Resume' : 'Simulate Stop'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

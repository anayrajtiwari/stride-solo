import { useEffect, useMemo, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { CustomMapConfig, DestinationPin, GpsPoint, MapLayerId } from '../types';
import { buildMapStyle, MAP_LAYERS } from '../lib/maps';
import { registerOfflineTileProtocol } from '../lib/offline-maps';
import { paceToColor } from '../lib/format';
import { buildAccuracyCirclePolygon, haversineDistanceM } from '../lib/gps-filter';

interface RouteMapProps {
  layerId: MapLayerId;
  customMap: CustomMapConfig;
  terrain3d: boolean;
  trailsOverlay?: boolean;
  showRawOverlay: boolean;
  filteredTrack: GpsPoint[];
  rawTrack: GpsPoint[];
  currentPosition?: GpsPoint | null;
  destination?: DestinationPin | null;
  pinMode?: boolean;
  followUser?: boolean;
  replayIndex?: number | null;
  chaseCamera?: boolean;
  fitTrigger?: number;
  recenterTrigger?: number;
  jumpToBounds?: [number, number, number, number] | null;
  className?: string;
  onMapReady?: (map: MapLibreMap) => void;
  onBoundsChange?: (bounds: [number, number, number, number], zoom: number) => void;
  onUserPan?: () => void;
  onMapPickDestination?: (lat: number, lon: number) => void;
  onSelectDestinationRoute?: (routeId: string) => void;
}

function buildPaceSegmentsGeoJson(track: GpsPoint[], maxIdx?: number) {
  const limit = maxIdx !== undefined ? Math.min(track.length - 1, Math.max(0, maxIdx)) : track.length - 1;
  const features: Array<{
    type: 'Feature';
    properties: { color: string };
    geometry: { type: 'LineString'; coordinates: [number, number][] };
  }> = [];
  if (limit < 1) {
    return { type: 'FeatureCollection' as const, features };
  }

  for (let i = 1; i <= limit; i++) {
    const a = track[i - 1];
    const b = track[i];
    const d = haversineDistanceM(a, b);
    const dt = Math.max(0.2, (b.time - a.time) / 1000);
    const pace = d > 1 ? dt / (d / 1000) : 320;
    features.push({
      type: 'Feature',
      properties: { color: paceToColor(pace) },
      geometry: {
        type: 'LineString',
        coordinates: [
          [a.lon, a.lat],
          [b.lon, b.lat],
        ],
      },
    });
  }

  return { type: 'FeatureCollection' as const, features };
}

function buildOutlierPointsGeoJson(rawTrack: GpsPoint[]) {
  const features = rawTrack
    .filter((p) => p.isOutlier && p.outlierReason !== 'stationary')
    .map((p) => ({
      type: 'Feature' as const,
      properties: { reason: p.outlierReason || 'outlier' },
      geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] as [number, number] },
    }));
  return { type: 'FeatureCollection' as const, features };
}

function buildLineGeoJson(track: GpsPoint[]) {
  return {
    type: 'FeatureCollection' as const,
    features:
      track.length >= 2
        ? [
            {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'LineString' as const,
                coordinates: track.map((p) => [p.lon, p.lat]),
              },
            },
          ]
        : [],
  };
}

const SOURCE_IDS = {
  fullGhost: 'route-ghost',
  rawLine: 'route-raw',
  outliers: 'route-outliers',
  paceSegments: 'route-pace',
  gpsAccuracy: 'gps-accuracy-circle',
  destinationLine: 'destination-route-line',
};

function buildAccuracyGeoJson(pos?: GpsPoint | null) {
  if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lon)) {
    return { type: 'FeatureCollection' as const, features: [] as Array<{
      type: 'Feature';
      properties: { color: string };
      geometry: { type: 'Polygon'; coordinates: [number, number][][] };
    }> };
  }
  const acc = pos.accuracy || 15;
  const color = acc <= 12 ? '#00e58f' : acc <= 30 ? '#38bdf8' : acc <= 120 ? '#ffb020' : '#ff3b47';
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { color },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [buildAccuracyCirclePolygon(pos.lat, pos.lon, acc)],
        },
      },
    ],
  };
}

export function RouteMap({
  layerId,
  customMap,
  terrain3d,
  trailsOverlay = false,
  showRawOverlay,
  filteredTrack,
  rawTrack,
  currentPosition,
  destination = null,
  pinMode = false,
  followUser = false,
  replayIndex = null,
  chaseCamera = false,
  fitTrigger = 0,
  recenterTrigger = 0,
  jumpToBounds = null,
  className = '',
  onMapReady,
  onBoundsChange,
  onUserPan,
  onMapPickDestination,
  onSelectDestinationRoute,
}: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const styleReadyRef = useRef(false);
  const runnerMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destMarkerRef = useRef<maplibregl.Marker | null>(null);
  const startMarkerRef = useRef<maplibregl.Marker | null>(null);
  const endMarkerRef = useRef<maplibregl.Marker | null>(null);
  const hasAutoFittedRef = useRef(false);
  const hasCenteredOnUserRef = useRef(false);
  const onUserPanRef = useRef(onUserPan);
  onUserPanRef.current = onUserPan;
  const pinModeRef = useRef(pinMode);
  pinModeRef.current = pinMode;
  const onPickDestRef = useRef(onMapPickDestination);
  onPickDestRef.current = onMapPickDestination;
  const onSelectRouteRef = useRef(onSelectDestinationRoute);
  onSelectRouteRef.current = onSelectDestinationRoute;

  const dataRef = useRef({ filteredTrack, rawTrack, showRawOverlay, replayIndex, currentPosition, destination });
  dataRef.current = { filteredTrack, rawTrack, showRawOverlay, replayIndex, currentPosition, destination };

  const activeLayerMeta = useMemo(
    () => MAP_LAYERS.find((l) => l.id === layerId) ?? MAP_LAYERS[0],
    [layerId]
  );

  const syncRouteLayers = () => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const { filteredTrack: fTrack, rawTrack: rTrack, showRawOverlay: rawOn, replayIndex: rIdx } = dataRef.current;

    const ensureSource = (id: string, data: Parameters<GeoJSONSource['setData']>[0]) => {
      const src = map.getSource(id) as GeoJSONSource | undefined;
      if (src) {
        src.setData(data);
      } else {
        map.addSource(id, { type: 'geojson', data });
      }
    };

    ensureSource(SOURCE_IDS.fullGhost, buildLineGeoJson(fTrack));
    ensureSource(SOURCE_IDS.rawLine, buildLineGeoJson(rawOn ? rTrack : []));
    ensureSource(SOURCE_IDS.outliers, buildOutlierPointsGeoJson(rawOn ? rTrack : []));
    ensureSource(
      SOURCE_IDS.paceSegments,
      buildPaceSegmentsGeoJson(fTrack, rIdx !== null && rIdx !== undefined ? rIdx : undefined)
    );
    ensureSource(SOURCE_IDS.gpsAccuracy, buildAccuracyGeoJson(rIdx === null ? dataRef.current.currentPosition : null));

    const dest = dataRef.current.destination;
    const pos = dataRef.current.currentPosition;
    const routeFeatures: Array<{
      type: 'Feature';
      properties: { id: string; color: string; selected: number; width: number; opacity: number };
      geometry: { type: 'LineString'; coordinates: [number, number][] };
    }> = [];

    if (dest && rIdx === null) {
      if (dest.routes && dest.routes.length > 0) {
        const selectedId = dest.selectedRouteId || dest.routes[0].id;
        // Draw non-selected routes underneath, selected route on top
        const ordered = [
          ...dest.routes.filter((r) => r.id !== selectedId),
          ...dest.routes.filter((r) => r.id === selectedId),
        ];
        for (const r of ordered) {
          const isSel = r.id === selectedId;
          routeFeatures.push({
            type: 'Feature',
            properties: {
              id: r.id,
              color: r.color,
              selected: isSel ? 1 : 0,
              width: isSel ? 5.5 : 3.4,
              opacity: isSel ? 0.96 : 0.72,
            },
            geometry: { type: 'LineString', coordinates: r.coords },
          });
        }
      } else if (pos) {
        routeFeatures.push({
          type: 'Feature',
          properties: { id: 'direct', color: '#8b5cf6', selected: 1, width: 4, opacity: 0.9 },
          geometry: { type: 'LineString', coordinates: [[pos.lon, pos.lat], [dest.lon, dest.lat]] },
        });
      }
    }

    ensureSource(SOURCE_IDS.destinationLine, {
      type: 'FeatureCollection',
      features: routeFeatures,
    });

    if (!map.getLayer('destination-route-glow')) {
      map.addLayer({
        id: 'destination-route-glow',
        type: 'line',
        source: SOURCE_IDS.destinationLine,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'selected'], 1], 12, 0],
          'line-blur': 6,
          'line-opacity': 0.35,
        },
      });
    }

    if (!map.getLayer('destination-route-dash')) {
      map.addLayer({
        id: 'destination-route-dash',
        type: 'line',
        source: SOURCE_IDS.destinationLine,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
        },
      });
    }

    if (!map.getLayer('gps-accuracy-fill')) {
      map.addLayer({
        id: 'gps-accuracy-fill',
        type: 'fill',
        source: SOURCE_IDS.gpsAccuracy,
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.13,
        },
      });
    }

    if (!map.getLayer('gps-accuracy-stroke')) {
      map.addLayer({
        id: 'gps-accuracy-stroke',
        type: 'line',
        source: SOURCE_IDS.gpsAccuracy,
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 1.4,
          'line-opacity': 0.55,
          'line-dasharray': [2, 2],
        },
      });
    }

    if (!map.getLayer('route-raw-line')) {
      map.addLayer({
        id: 'route-raw-line',
        type: 'line',
        source: SOURCE_IDS.rawLine,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#ffb020',
          'line-width': 2,
          'line-dasharray': [2, 2.5],
          'line-opacity': 0.72,
        },
      });
    }

    if (!map.getLayer('route-ghost-line')) {
      map.addLayer({
        id: 'route-ghost-line',
        type: 'line',
        source: SOURCE_IDS.fullGhost,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#f3f0e8',
          'line-width': 3.5,
          'line-opacity': 0.22,
        },
      });
    }

    if (!map.getLayer('route-pace-glow')) {
      map.addLayer({
        id: 'route-pace-glow',
        type: 'line',
        source: SOURCE_IDS.paceSegments,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 13,
          'line-blur': 7,
          'line-opacity': 0.32,
        },
      });
    }

    if (!map.getLayer('route-pace-casing')) {
      map.addLayer({
        id: 'route-pace-casing',
        type: 'line',
        source: SOURCE_IDS.paceSegments,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#050608',
          'line-width': 7.5,
          'line-opacity': 0.68,
        },
      });
    }

    if (!map.getLayer('route-pace-line')) {
      map.addLayer({
        id: 'route-pace-line',
        type: 'line',
        source: SOURCE_IDS.paceSegments,
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4.4,
          'line-opacity': 1,
        },
      });
    }

    if (!map.getLayer('route-outlier-dots')) {
      map.addLayer({
        id: 'route-outlier-dots',
        type: 'circle',
        source: SOURCE_IDS.outliers,
        paint: {
          'circle-radius': 4,
          'circle-color': '#ff3b47',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#050608',
          'circle-opacity': 0.92,
        },
      });
    }
  };

  useEffect(() => {
    registerOfflineTileProtocol();
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      filteredTrack.length > 0
        ? [filteredTrack[0].lon, filteredTrack[0].lat]
        : currentPosition
        ? [currentPosition.lon, currentPosition.lat]
        : [20, 20];

    const initialZoom = filteredTrack.length > 0 ? 14 : currentPosition ? 15 : 2;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(layerId, customMap, terrain3d, trailsOverlay),
      center: initialCenter,
      zoom: initialZoom,
      pitch: activeLayerMeta.defaultPitch ?? (terrain3d ? 55 : 0),
      bearing: 0,
      maxPitch: 75,
      attributionControl: { compact: true },
    });

    map.on('dragstart', () => {
      onUserPanRef.current?.();
    });

    map.on('click', (e) => {
      if (pinModeRef.current && onPickDestRef.current) {
        onPickDestRef.current(e.lngLat.lat, e.lngLat.lng);
        return;
      }
      if (map.getLayer('destination-route-dash') && onSelectRouteRef.current) {
        const hits = map.queryRenderedFeatures(e.point, { layers: ['destination-route-dash'] });
        const hitId = hits[0]?.properties?.id as string | undefined;
        if (hitId && hitId !== 'direct') {
          onSelectRouteRef.current(hitId);
        }
      }
    });

    const emitBounds = () => {
      if (!onBoundsChange) return;
      const b = map.getBounds();
      onBoundsChange([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], map.getZoom());
    };

    map.on('style.load', () => {
      styleReadyRef.current = true;
      syncRouteLayers();
    });

    map.on('load', () => {
      emitBounds();
      onMapReady?.(map);
    });

    map.on('moveend', emitBounds);

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      runnerMarkerRef.current?.remove();
      destMarkerRef.current?.remove();
      startMarkerRef.current?.remove();
      endMarkerRef.current?.remove();
      runnerMarkerRef.current = null;
      destMarkerRef.current = null;
      startMarkerRef.current = null;
      endMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      styleReadyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isFirstStyleRef = useRef(true);
  useEffect(() => {
    if (isFirstStyleRef.current) {
      isFirstStyleRef.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    styleReadyRef.current = false;
    map.setStyle(buildMapStyle(layerId, customMap, terrain3d, trailsOverlay));
    map.once('style.load', () => {
      styleReadyRef.current = true;
      syncRouteLayers();
    });
    const targetPitch = activeLayerMeta.defaultPitch ?? (terrain3d ? 55 : 0);
    map.easeTo({ pitch: targetPitch, duration: 560 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layerId, customMap.url, customMap.apiKey, customMap.mode, terrain3d, trailsOverlay]);

  useEffect(() => {
    syncRouteLayers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredTrack, rawTrack, showRawOverlay, replayIndex, currentPosition, destination]);

  // Update destination pin marker on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!destination) {
      destMarkerRef.current?.remove();
      destMarkerRef.current = null;
      return;
    }

    if (!destMarkerRef.current) {
      const el = document.createElement('div');
      el.style.cssText = 'position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;';
      el.innerHTML = `
        <div style="width:18px;height:18px;transform:rotate(45deg);border-radius:4px;background:#c8ff00;border:2.5px solid #050608;box-shadow:0 0 18px rgba(200,255,0,0.85);"></div>
        <div style="position:absolute;width:6px;height:6px;border-radius:9999px;background:#050608;"></div>
      `;
      destMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([destination.lon, destination.lat])
        .addTo(map);
    } else {
      destMarkerRef.current.setLngLat([destination.lon, destination.lat]);
    }
  }, [destination]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !jumpToBounds) return;
    map.fitBounds(
      [
        [jumpToBounds[0], jumpToBounds[1]],
        [jumpToBounds[2], jumpToBounds[3]],
      ],
      { padding: 36, duration: 750 }
    );
  }, [jumpToBounds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || filteredTrack.length < 2) return;
    if (replayIndex !== null && chaseCamera) return;
    if (hasAutoFittedRef.current && fitTrigger === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    for (const p of filteredTrack) bounds.extend([p.lon, p.lat]);
    map.fitBounds(bounds, {
      padding: { top: 96, bottom: 184, left: 48, right: 48 },
      maxZoom: 16,
      duration: hasAutoFittedRef.current ? 700 : 0,
    });
    hasAutoFittedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredTrack.length >= 2, fitTrigger]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (filteredTrack.length >= 1) {
      const first = filteredTrack[0];
      if (!startMarkerRef.current) {
        const el = document.createElement('div');
        el.style.cssText = 'width:12px;height:12px;border-radius:9999px;background:#00e58f;border:2px solid #050608;box-shadow:0 0 12px rgba(0,229,143,0.8);';
        startMarkerRef.current = new maplibregl.Marker({ element: el }).setLngLat([first.lon, first.lat]).addTo(map);
      } else {
        startMarkerRef.current.setLngLat([first.lon, first.lat]);
      }
    } else if (startMarkerRef.current) {
      startMarkerRef.current.remove();
      startMarkerRef.current = null;
    }

    if (filteredTrack.length >= 2 && replayIndex === null) {
      const last = filteredTrack[filteredTrack.length - 1];
      if (!endMarkerRef.current) {
        const el = document.createElement('div');
        el.style.cssText = 'width:13px;height:13px;border-radius:9999px;background:#ff4500;border:2.5px solid #f3f0e8;box-shadow:0 0 14px rgba(255,69,0,0.85);';
        endMarkerRef.current = new maplibregl.Marker({ element: el }).setLngLat([last.lon, last.lat]).addTo(map);
      } else {
        endMarkerRef.current.setLngLat([last.lon, last.lat]);
      }
    } else if (endMarkerRef.current) {
      endMarkerRef.current.remove();
      endMarkerRef.current = null;
    }
  }, [filteredTrack, replayIndex]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const puckPt =
      replayIndex !== null && filteredTrack[replayIndex]
        ? filteredTrack[replayIndex]
        : currentPosition;

    if (!puckPt) {
      runnerMarkerRef.current?.remove();
      runnerMarkerRef.current = null;
      return;
    }

    if (!runnerMarkerRef.current) {
      const wrapper = document.createElement('div');
      wrapper.style.cssText = 'position:relative;width:22px;height:22px;';
      wrapper.innerHTML = `
        <div class="${replayIndex !== null ? 'runner-glow-ring' : 'gps-pulse-ring'}"
          style="position:absolute;left:50%;top:50%;width:30px;height:30px;border-radius:9999px;background:rgba(255,69,0,0.48);pointer-events:none;"></div>
        <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:15px;height:15px;border-radius:9999px;background:#ff4500;border:2.5px solid #f3f0e8;box-shadow:0 0 16px rgba(255,69,0,0.8);"></div>
      `;
      runnerMarkerRef.current = new maplibregl.Marker({ element: wrapper })
        .setLngLat([puckPt.lon, puckPt.lat])
        .addTo(map);
    } else {
      runnerMarkerRef.current.setLngLat([puckPt.lon, puckPt.lat]);
    }

    if (chaseCamera && replayIndex !== null) {
      map.easeTo({
        center: [puckPt.lon, puckPt.lat],
        zoom: Math.max(map.getZoom(), 15.2),
        pitch: 58,
        bearing: puckPt.heading ?? map.getBearing(),
        duration: 240,
        easing: (t) => t,
      });
    } else if (followUser && currentPosition && replayIndex === null) {
      const targetZoom =
        currentPosition.accuracy <= 35
          ? 16
          : currentPosition.accuracy <= 150
          ? 14.5
          : 12.5;
      if (!hasCenteredOnUserRef.current) {
        hasCenteredOnUserRef.current = true;
        map.flyTo({
          center: [currentPosition.lon, currentPosition.lat],
          zoom: targetZoom,
          duration: 1100,
          essential: true,
        });
      } else {
        map.easeTo({
          center: [currentPosition.lon, currentPosition.lat],
          zoom: Math.max(map.getZoom(), Math.min(targetZoom, 15.5)),
          duration: 450,
        });
      }
    }
  }, [currentPosition, filteredTrack, replayIndex, chaseCamera, followUser]);

  // Explicit Locate Me button flyTo
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentPosition || recenterTrigger === 0) return;
    hasCenteredOnUserRef.current = true;
    map.flyTo({
      center: [currentPosition.lon, currentPosition.lat],
      zoom: Math.max(map.getZoom(), 15.5),
      duration: 800,
      essential: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterTrigger]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full relative select-none ${pinMode ? 'cursor-crosshair' : ''} ${className}`}
      aria-label="Interactive open-source running map"
    />
  );
}

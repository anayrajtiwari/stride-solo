import type { StyleSpecification } from 'maplibre-gl';
import type { CustomMapConfig, MapLayerId } from '../types';
import { wrapOfflineUrl } from './offline-maps';

export interface MapLayerMeta {
  id: MapLayerId;
  name: string;
  shortName: string;
  description: string;
  category: 'open-source' | 'vector' | 'satellite' | 'terrain' | 'custom';
  badge?: string;
  offlineCapable: boolean;
  previewGradient: string;
  defaultPitch?: number;
  is3D?: boolean;
  isDark: boolean;
  downloadTemplate?: string;
}

export const MAP_LAYERS: MapLayerMeta[] = [
  {
    id: 'dark',
    name: 'Stealth Carbon',
    shortName: 'Carbon',
    description: 'Night telemetry canvas for maximum route contrast',
    category: 'open-source',
    badge: 'OFFLINE',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #07080a 0%, #171b24 55%, #0e131b 100%)',
    isDark: true,
    downloadTemplate: 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
  },
  {
    id: 'ofm-liberty',
    name: 'OpenFreeMap Liberty',
    shortName: 'Liberty',
    description: 'Crisp open-source vector streets, parks & 3D buildings',
    category: 'vector',
    badge: 'VECTOR',
    offlineCapable: false,
    previewGradient: 'linear-gradient(135deg, #dbeafe 0%, #bbf7d0 55%, #fef3c7 100%)',
    isDark: false,
  },
  {
    id: 'topo',
    name: 'OpenTopoMap',
    shortName: 'Topo',
    description: 'Open contour lines, summits & trail networks',
    category: 'open-source',
    badge: 'OFFLINE',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #d1fae5 0%, #fde68a 52%, #d6d3d1 100%)',
    isDark: false,
    downloadTemplate: 'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
  },
  {
    id: 'cycling',
    name: 'CyclOSM Trails',
    shortName: 'Trails',
    description: 'Surface quality, singletrack & runner paths',
    category: 'open-source',
    badge: 'OFFLINE',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #bfdbfe 0%, #fed7aa 55%, #86efac 100%)',
    isDark: false,
    downloadTemplate: 'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
  },
  {
    id: 'street',
    name: 'OpenStreetMap',
    shortName: 'OSM',
    description: 'Classic community-mapped global street layer',
    category: 'open-source',
    badge: 'OFFLINE',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #e7e5e4 0%, #cbd5e1 55%, #bbf7d0 100%)',
    isDark: false,
    downloadTemplate: 'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
  },
  {
    id: 'ofm-bright',
    name: 'OpenFreeMap Bright',
    shortName: 'Bright',
    description: 'Daylight vector map with ultra-sharp labels',
    category: 'vector',
    badge: 'VECTOR',
    offlineCapable: false,
    previewGradient: 'linear-gradient(135deg, #f8fafc 0%, #bae6fd 55%, #dcfce7 100%)',
    isDark: false,
  },
  {
    id: 'ofm-positron',
    name: 'OpenFreeMap Mono',
    shortName: 'Mono',
    description: 'Minimalist monochrome vector base for routes',
    category: 'vector',
    badge: 'VECTOR',
    offlineCapable: false,
    previewGradient: 'linear-gradient(135deg, #f4f4f5 0%, #d4d4d8 55%, #a1a1aa 100%)',
    isDark: false,
  },
  {
    id: 'terrain3d',
    name: 'Terrain 3D',
    shortName: '3D Mesh',
    description: 'Satellite imagery draped on real DEM elevation',
    category: 'terrain',
    badge: '3D',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #0c4a6e 0%, #166534 52%, #ff4500 100%)',
    defaultPitch: 58,
    is3D: true,
    isDark: true,
    downloadTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  },
  {
    id: 'hillshade',
    name: 'Tactical Relief',
    shortName: 'Relief',
    description: 'High-contrast alpine DEM relief & contours',
    category: 'terrain',
    badge: '3D',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #111317 0%, #52525b 52%, #e4e4e7 100%)',
    defaultPitch: 44,
    is3D: true,
    isDark: true,
    downloadTemplate: 'https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png',
  },
  {
    id: 'satellite',
    name: 'Satellite HD',
    shortName: 'Sat HD',
    description: 'Esri World Imagery aerial photography',
    category: 'satellite',
    badge: 'OFFLINE',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #14532d 0%, #1e3a2f 50%, #3f3f46 100%)',
    isDark: true,
    downloadTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  },
  {
    id: 'hybrid',
    name: 'Hybrid Labels',
    shortName: 'Hybrid',
    description: 'Satellite photography with crisp street labels',
    category: 'satellite',
    badge: 'HD',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #14532d 0%, #0f172a 60%, #78350f 100%)',
    isDark: true,
    downloadTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  },
  {
    id: 'light',
    name: 'Editorial Light',
    shortName: 'Paper',
    description: 'Clean Positron map built for outdoor sunlight',
    category: 'open-source',
    badge: 'OFFLINE',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #fafaf9 0%, #e7e5e4 60%, #d6d3d1 100%)',
    isDark: false,
    downloadTemplate: 'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
  },
  {
    id: 'custom',
    name: 'Self-Hosted / Key',
    shortName: 'Custom',
    description: 'Local TileServer GL, Martin, Mapbox, or XYZ URL',
    category: 'custom',
    badge: 'BYO',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #27272a 0%, #7c2d12 55%, #ff4500 100%)',
    isDark: true,
  },
];

const TERRARIUM_DEM_SOURCE = {
  type: 'raster-dem' as const,
  tiles: [wrapOfflineUrl('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png')],
  tileSize: 256,
  encoding: 'terrarium' as const,
  maxzoom: 15,
};

const WAYMARKED_HIKING_SOURCE = {
  type: 'raster' as const,
  tiles: [wrapOfflineUrl('https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png')],
  tileSize: 256,
  maxzoom: 18,
  attribution: '© Waymarked Trails',
};

function expandCustomUrl(config: CustomMapConfig): string {
  const key = config.apiKey?.trim() || '';
  return config.url.replace(/\{key\}|\{apiKey\}|\{access_token\}/g, key);
}

export function getDownloadableTileUrl(layerId: MapLayerId, customMap: CustomMapConfig): string | null {
  if (layerId === 'custom' && customMap.mode === 'xyz' && customMap.url.trim()) {
    return expandCustomUrl(customMap);
  }
  const meta = MAP_LAYERS.find((l) => l.id === layerId);
  return meta?.downloadTemplate ?? null;
}

export function buildMapStyle(
  layerId: MapLayerId,
  customMap: CustomMapConfig,
  enable3D = false,
  trailsOverlay = false
): StyleSpecification | string {
  // OpenFreeMap true open-source vector styles (zero API key!)
  if (layerId === 'ofm-liberty') {
    return 'https://tiles.openfreemap.org/styles/liberty';
  }
  if (layerId === 'ofm-bright') {
    return 'https://tiles.openfreemap.org/styles/bright';
  }
  if (layerId === 'ofm-positron') {
    return 'https://tiles.openfreemap.org/styles/positron';
  }

  if (layerId === 'custom' && customMap.url.trim()) {
    const resolved = expandCustomUrl(customMap);
    if (customMap.mode === 'style') {
      return resolved;
    }
    return {
      version: 8,
      sources: {
        customTiles: {
          type: 'raster',
          tiles: [wrapOfflineUrl(resolved)],
          tileSize: 256,
          maxzoom: customMap.maxZoom || 19,
          attribution: customMap.attribution || 'Custom Map Provider',
        },
        ...(enable3D ? { terrainDem: TERRARIUM_DEM_SOURCE } : {}),
        ...(trailsOverlay ? { waymarked: WAYMARKED_HIKING_SOURCE } : {}),
      },
      layers: [
        { id: 'custom-layer', type: 'raster', source: 'customTiles' },
        ...(trailsOverlay
          ? [{ id: 'waymarked-hiking', type: 'raster' as const, source: 'waymarked', paint: { 'raster-opacity': 0.85 } }]
          : []),
      ],
      ...(enable3D ? { terrain: { source: 'terrainDem', exaggeration: 1.4 } } : {}),
    };
  }

  const useTerrain = enable3D || layerId === 'terrain3d' || layerId === 'hillshade';
  const sources: StyleSpecification['sources'] = {};
  const layers: StyleSpecification['layers'] = [];

  if (useTerrain) {
    sources.terrainDem = TERRARIUM_DEM_SOURCE;
  }
  if (trailsOverlay) {
    sources.waymarked = WAYMARKED_HIKING_SOURCE;
  }

  switch (layerId) {
    case 'street':
      sources.osm = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.tile.openstreetmap.org/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap contributors',
      };
      layers.push({ id: 'osm', type: 'raster', source: 'osm' });
      break;

    case 'light':
      sources.cartoLight = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© CARTO © OpenStreetMap',
      };
      layers.push({ id: 'carto-light', type: 'raster', source: 'cartoLight' });
      break;

    case 'satellite':
    case 'terrain3d':
      sources.esriSat = {
        type: 'raster',
        tiles: [
          wrapOfflineUrl(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          ),
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri World Imagery',
      };
      layers.push({ id: 'esri-sat', type: 'raster', source: 'esriSat' });
      if (layerId === 'terrain3d') {
        layers.push({
          id: 'terrain-hillshade',
          type: 'hillshade',
          source: 'terrainDem',
          paint: {
            'hillshade-exaggeration': 0.55,
            'hillshade-shadow-color': '#050608',
            'hillshade-highlight-color': '#fffbeb',
          },
        });
      }
      break;

    case 'hybrid':
      sources.esriSat = {
        type: 'raster',
        tiles: [
          wrapOfflineUrl(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          ),
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© Esri World Imagery',
      };
      sources.labels = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© CARTO',
      };
      layers.push(
        { id: 'esri-sat', type: 'raster', source: 'esriSat' },
        { id: 'hybrid-labels', type: 'raster', source: 'labels', paint: { 'raster-opacity': 0.92 } }
      );
      break;

    case 'topo':
      sources.topo = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.tile.opentopomap.org/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 17,
        attribution: '© OpenTopoMap © OSM',
      };
      layers.push({ id: 'topo', type: 'raster', source: 'topo' });
      break;

    case 'cycling':
      sources.cyclosm = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© CyclOSM © OpenStreetMap',
      };
      layers.push({ id: 'cyclosm', type: 'raster', source: 'cyclosm' });
      break;

    case 'hillshade':
      sources.cartoNoLabels = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 18,
        attribution: '© CARTO · AWS Terrain',
      };
      sources.labels = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 18,
      };
      layers.push(
        { id: 'relief-base', type: 'raster', source: 'cartoNoLabels', paint: { 'raster-opacity': 0.55 } },
        {
          id: 'hillshade-main',
          type: 'hillshade',
          source: 'terrainDem',
          paint: {
            'hillshade-exaggeration': 0.92,
            'hillshade-illumination-direction': 315,
            'hillshade-shadow-color': '#050608',
            'hillshade-highlight-color': '#f3f0e8',
            'hillshade-accent-color': '#ff4500',
          },
        },
        { id: 'relief-labels', type: 'raster', source: 'labels', paint: { 'raster-opacity': 0.88 } }
      );
      break;

    case 'dark':
    default:
      sources.cartoDark = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© CARTO © OpenStreetMap',
      };
      layers.push({ id: 'carto-dark', type: 'raster', source: 'cartoDark' });
      break;
  }

  if (trailsOverlay) {
    layers.push({
      id: 'waymarked-hiking',
      type: 'raster',
      source: 'waymarked',
      paint: { 'raster-opacity': 0.85 },
    });
  }

  return {
    version: 8,
    sources,
    layers,
    ...(useTerrain ? { terrain: { source: 'terrainDem', exaggeration: layerId === 'hillshade' ? 1.85 : 1.5 } } : {}),
  };
}

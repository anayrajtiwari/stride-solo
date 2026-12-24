import type { StyleSpecification } from 'maplibre-gl';
import type { CustomMapConfig, MapLayerId } from '../types';
import { wrapOfflineUrl } from './offline-maps';

export interface MapLayerMeta {
  id: MapLayerId;
  name: string;
  shortName: string;
  description: string;
  category: 'open-source' | 'vector' | 'satellite';
  badge?: string;
  offlineCapable: boolean;
  previewGradient: string;
  defaultPitch?: number;
  is3D?: boolean;
  isDark: boolean;
  downloadTemplate?: string;
}

/**
 * Only verified HTTP 200 + Access-Control-Allow-Origin: * map layers
 * that work reliably right out of the box in browsers and mobile WebViews.
 */
export const MAP_LAYERS: MapLayerMeta[] = [
  {
    id: 'cycling',
    name: 'Trails',
    shortName: 'Trails',
    description: 'CyclOSM paths & bike routes',
    category: 'open-source',
    badge: 'Offline',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #bfdbfe 0%, #fed7aa 100%)',
    isDark: false,
    downloadTemplate: 'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
  },
  {
    id: 'topo',
    name: 'Topo',
    shortName: 'Topo',
    description: 'OpenTopoMap contours & peaks',
    category: 'open-source',
    badge: 'Offline',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #d1fae5 0%, #fde68a 100%)',
    isDark: false,
    downloadTemplate: 'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
  },
  {
    id: 'street',
    name: 'Street',
    shortName: 'Street',
    description: 'OpenStreetMap standard',
    category: 'open-source',
    badge: 'Offline',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #e7e5e4 0%, #bbf7d0 100%)',
    isDark: false,
    downloadTemplate: 'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
  },
  {
    id: 'satellite',
    name: 'Satellite',
    shortName: 'Satellite',
    description: 'Aerial imagery',
    category: 'satellite',
    badge: 'Offline',
    offlineCapable: true,
    previewGradient: 'linear-gradient(135deg, #14532d 0%, #27272a 100%)',
    isDark: true,
    downloadTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  },
  {
    id: 'ofm-liberty',
    name: 'Liberty',
    shortName: 'Liberty',
    description: 'OpenFreeMap vector streets & parks',
    category: 'vector',
    badge: 'Vector',
    offlineCapable: false,
    previewGradient: 'linear-gradient(135deg, #dbeafe 0%, #bbf7d0 100%)',
    isDark: false,
  },
  {
    id: 'ofm-bright',
    name: 'Bright',
    shortName: 'Bright',
    description: 'Crisp daylight vector map',
    category: 'vector',
    badge: 'Vector',
    offlineCapable: false,
    previewGradient: 'linear-gradient(135deg, #f8fafc 0%, #bae6fd 100%)',
    isDark: false,
  },
  {
    id: 'ofm-positron',
    name: 'Mono',
    shortName: 'Mono',
    description: 'Minimal monochrome vector map',
    category: 'vector',
    badge: 'Vector',
    offlineCapable: false,
    previewGradient: 'linear-gradient(135deg, #f4f4f5 0%, #d4d4d8 100%)',
    isDark: false,
  },
];

export function normalizeLayerId(id: string | undefined): MapLayerId {
  if (MAP_LAYERS.some((l) => l.id === id)) return id as MapLayerId;
  return 'cycling';
}

export function getDownloadableTileUrl(layerId: MapLayerId, _customMap: CustomMapConfig): string | null {
  const meta = MAP_LAYERS.find((l) => l.id === layerId);
  return meta?.downloadTemplate ?? null;
}

export function buildMapStyle(
  rawLayerId: MapLayerId,
  _customMap: CustomMapConfig,
  _enable3D = false,
  _trailsOverlay = false
): StyleSpecification | string {
  const layerId = normalizeLayerId(rawLayerId);

  if (layerId === 'ofm-liberty') return 'https://tiles.openfreemap.org/styles/liberty';
  if (layerId === 'ofm-bright') return 'https://tiles.openfreemap.org/styles/bright';
  if (layerId === 'ofm-positron') return 'https://tiles.openfreemap.org/styles/positron';

  const sources: StyleSpecification['sources'] = {};
  const layers: StyleSpecification['layers'] = [];

  switch (layerId) {
    case 'street':
      sources.osm = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.tile.openstreetmap.org/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap',
      };
      layers.push({ id: 'osm', type: 'raster', source: 'osm' });
      break;

    case 'satellite':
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
    default:
      sources.cyclosm = {
        type: 'raster',
        tiles: [wrapOfflineUrl('https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png')],
        tileSize: 256,
        maxzoom: 20,
        attribution: '© CyclOSM © OpenStreetMap',
      };
      layers.push({ id: 'cyclosm', type: 'raster', source: 'cyclosm' });
      break;
  }

  return { version: 8, sources, layers };
}

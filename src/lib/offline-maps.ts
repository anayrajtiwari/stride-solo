import * as maplibregl from 'maplibre-gl';
import type { MapLayerId } from '../types';

const TILE_DB_NAME = 'stride_solo_offline_maps_v1';
const TILE_DB_VERSION = 1;
const TILES_STORE = 'tiles';
const REGIONS_STORE = 'regions';

export interface OfflineRegion {
  id: string;
  name: string;
  layerId: MapLayerId;
  layerLabel: string;
  bounds: [number, number, number, number]; // [west, south, east, north]
  minZoom: number;
  maxZoom: number;
  tileCount: number;
  sizeBytes: number;
  createdAt: number;
}

export interface DownloadProgress {
  done: number;
  total: number;
  failed: number;
  bytes: number;
  percent: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let autoCacheEnabled = true;

export function setAutoTileCaching(enabled: boolean): void {
  autoCacheEnabled = enabled;
}

export function isAutoTileCachingEnabled(): boolean {
  return autoCacheEnabled;
}

function openTileDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(TILE_DB_NAME, TILE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TILES_STORE)) {
        const tileStore = db.createObjectStore(TILES_STORE, { keyPath: 'key' });
        tileStore.createIndex('regionId', 'regionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(REGIONS_STORE)) {
        db.createObjectStore(REGIONS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

interface StoredTile {
  key: string; // normalized source URL
  data: ArrayBuffer;
  contentType: string;
  sizeBytes: number;
  regionId?: string;
  savedAt: number;
}

async function getCachedTile(key: string): Promise<StoredTile | null> {
  try {
    const db = await openTileDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(TILES_STORE, 'readonly');
      const req = tx.objectStore(TILES_STORE).get(key);
      req.onsuccess = () => resolve((req.result as StoredTile) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function putCachedTile(tile: StoredTile): Promise<void> {
  try {
    const db = await openTileDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(TILES_STORE, 'readwrite');
      tx.objectStore(TILES_STORE).put(tile);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore quota errors gracefully
  }
}

// Create a sleek 1-tile transparent/dark fallback PNG-less ArrayBuffer via OffscreenCanvas/Canvas
let fallbackTileCache: ArrayBuffer | null = null;
async function getOfflineFallbackTile(): Promise<ArrayBuffer> {
  if (fallbackTileCache) return fallbackTileCache;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#090b0f';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(243,240,232,0.045)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
      // Subtle contour arcs so offline gaps still feel cohesive
      ctx.strokeStyle = 'rgba(0,229,143,0.06)';
      ctx.beginPath();
      ctx.arc(128, 128, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(128, 128, 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(243,240,232,0.16)';
      ctx.font = '600 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LOCAL GRID', 128, 131);
    }
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (blob) {
      fallbackTileCache = await blob.arrayBuffer();
      return fallbackTileCache;
    }
  } catch {
    // ignore
  }
  return new ArrayBuffer(0);
}

let protocolRegistered = false;
let bundledManifestPromise: Promise<{ regions: OfflineRegion[]; tiles: Record<string, string> } | null> | null = null;

async function loadBundledManifest(): Promise<{ regions: OfflineRegion[]; tiles: Record<string, string> } | null> {
  if (!bundledManifestPromise) {
    bundledManifestPromise = fetch('/offline-tiles/index.json')
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
  }
  return bundledManifestPromise;
}

/**
 * Registers the 3 bundled starter open-source offline regions into IndexedDB on first run
 * so Offline Maps is populated and immediately usable out of the box.
 */
export async function seedBundledOfflineRegions(): Promise<void> {
  try {
    if (localStorage.getItem('stridesolo_offline_seeded_v1')) return;
    const manifest = await loadBundledManifest();
    if (!manifest || !Array.isArray(manifest.regions) || manifest.regions.length === 0) return;

    const db = await openTileDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(REGIONS_STORE, 'readwrite');
      const store = tx.objectStore(REGIONS_STORE);
      for (const r of manifest.regions) {
        store.put(r);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    localStorage.setItem('stridesolo_offline_seeded_v1', '1');
  } catch {
    // ignore
  }
}

/**
 * Registers the `offline://` custom protocol in MapLibre GL.
 * Resolution order:
 *   1) IndexedDB cached tiles (user-downloaded + auto-cached)
 *   2) Bundled starter open-source tiles shipped in /offline-tiles/
 *   3) Live open-source tile fetch (auto-caches into IndexedDB)
 *   4) Clean procedural topographic grid fallback when completely offline
 */
export function registerOfflineTileProtocol(): void {
  if (protocolRegistered) return;
  protocolRegistered = true;

  maplibregl.addProtocol('offline', async (params, abortController) => {
    const targetUrl = params.url.replace(/^offline:\/\//, '');

    // 1. IndexedDB tile cache
    const cached = await getCachedTile(targetUrl);
    if (cached && cached.data.byteLength > 0) {
      return { data: cached.data };
    }

    // 2. Bundled local open-source starter pack
    const manifest = await loadBundledManifest();
    const localRel = manifest?.tiles?.[targetUrl];
    if (localRel) {
      try {
        const localRes = await fetch(localRel);
        if (localRes.ok) {
          const buf = await localRes.arrayBuffer();
          if (buf.byteLength > 0) {
            return { data: buf };
          }
        }
      } catch {
        // fall through to network
      }
    }

    // 3. Live network fetch + opportunistic auto-cache
    try {
      const res = await fetch(targetUrl, { signal: abortController.signal });
      if (!res.ok) throw new Error(`Tile HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      if (autoCacheEnabled && buf.byteLength > 0) {
        void putCachedTile({
          key: targetUrl,
          data: buf.slice(0),
          contentType: res.headers.get('content-type') || 'image/png',
          sizeBytes: buf.byteLength,
          savedAt: Date.now(),
        });
      }
      return { data: buf };
    } catch {
      // 4. Clean offline procedural contour tile
      const fallback = await getOfflineFallbackTile();
      return { data: fallback };
    }
  });
}

export function wrapOfflineUrl(url: string): string {
  if (!url.startsWith('http://') && !url.startsWith('https://')) return url;
  return `offline://${url}`;
}

export function lonToTileX(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}

export function latToTileY(lat: number, zoom: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, zoom)
  );
}

export interface TileCoord {
  z: number;
  x: number;
  y: number;
}

export function enumerateTilesForBounds(
  bounds: [number, number, number, number],
  minZoom: number,
  maxZoom: number,
  maxTotal = 600
): TileCoord[] {
  const [west, south, east, north] = bounds;
  const tiles: TileCoord[] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const x1 = Math.max(0, lonToTileX(west, z));
    const x2 = Math.min(Math.pow(2, z) - 1, lonToTileX(east, z));
    const y1 = Math.max(0, latToTileY(north, z));
    const y2 = Math.min(Math.pow(2, z) - 1, latToTileY(south, z));
    for (let x = x1; x <= x2; x++) {
      for (let y = y1; y <= y2; y++) {
        tiles.push({ z, x, y });
        if (tiles.length >= maxTotal) return tiles;
      }
    }
  }
  return tiles;
}

export function estimateTileDownloadMb(tileCount: number, avgTileKb = 22): number {
  return Number(((tileCount * avgTileKb) / 1024).toFixed(1));
}

export async function downloadOfflineRegion(opts: {
  name: string;
  layerId: MapLayerId;
  layerLabel: string;
  tileUrlTemplate: string;
  bounds: [number, number, number, number];
  minZoom: number;
  maxZoom: number;
  onProgress?: (p: DownloadProgress) => void;
  signal?: AbortSignal;
}): Promise<OfflineRegion> {
  const tiles = enumerateTilesForBounds(opts.bounds, opts.minZoom, opts.maxZoom, 500);
  const regionId = `region_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  let done = 0;
  let failed = 0;
  let totalBytes = 0;

  const concurrency = 4;
  let cursor = 0;

  const worker = async () => {
    while (cursor < tiles.length) {
      if (opts.signal?.aborted) break;
      const coord = tiles[cursor++];
      const url = opts.tileUrlTemplate
        .replace('{z}', String(coord.z))
        .replace('{x}', String(coord.x))
        .replace('{y}', String(coord.y));

      try {
        const existing = await getCachedTile(url);
        if (existing) {
          totalBytes += existing.sizeBytes;
          done++;
        } else {
          const res = await fetch(url, { signal: opts.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = await res.arrayBuffer();
          totalBytes += buf.byteLength;
          await putCachedTile({
            key: url,
            data: buf,
            contentType: res.headers.get('content-type') || 'image/png',
            sizeBytes: buf.byteLength,
            regionId,
            savedAt: Date.now(),
          });
          done++;
        }
      } catch {
        failed++;
      }

      opts.onProgress?.({
        done,
        total: tiles.length,
        failed,
        bytes: totalBytes,
        percent: Math.round(((done + failed) / Math.max(1, tiles.length)) * 100),
      });
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const region: OfflineRegion = {
    id: regionId,
    name: opts.name.trim() || `${opts.layerLabel} Area`,
    layerId: opts.layerId,
    layerLabel: opts.layerLabel,
    bounds: opts.bounds,
    minZoom: opts.minZoom,
    maxZoom: opts.maxZoom,
    tileCount: done,
    sizeBytes: totalBytes,
    createdAt: Date.now(),
  };

  const db = await openTileDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(REGIONS_STORE, 'readwrite');
    tx.objectStore(REGIONS_STORE).put(region);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return region;
}

export async function listOfflineRegions(): Promise<OfflineRegion[]> {
  try {
    const db = await openTileDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(REGIONS_STORE, 'readonly');
      const req = tx.objectStore(REGIONS_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result as OfflineRegion[]) || [];
        resolve(list.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteOfflineRegion(regionId: string): Promise<void> {
  const db = await openTileDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction([REGIONS_STORE, TILES_STORE], 'readwrite');
    tx.objectStore(REGIONS_STORE).delete(regionId);
    const tileStore = tx.objectStore(TILES_STORE);
    const idx = tileStore.index('regionId');
    const req = idx.openCursor(IDBKeyRange.only(regionId));
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function getOfflineCacheStats(): Promise<{
  tileCount: number;
  totalBytes: number;
  regionCount: number;
  quotaBytes: number | null;
}> {
  try {
    const db = await openTileDb();
    let tileCount = 0;
    let totalBytes = 0;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(TILES_STORE, 'readonly');
      const req = tx.objectStore(TILES_STORE).openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (c) {
          tileCount++;
          totalBytes += (c.value as StoredTile).sizeBytes || 0;
          c.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });

    const regions = await listOfflineRegions();
    let quotaBytes: number | null = null;
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      const est = await navigator.storage.estimate();
      quotaBytes = est.quota ?? null;
    }

    return { tileCount, totalBytes, regionCount: regions.length, quotaBytes };
  } catch {
    return { tileCount: 0, totalBytes: 0, regionCount: 0, quotaBytes: null };
  }
}

export async function clearOfflineTileCache(): Promise<void> {
  const db = await openTileDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction([TILES_STORE, REGIONS_STORE], 'readwrite');
    tx.objectStore(TILES_STORE).clear();
    tx.objectStore(REGIONS_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

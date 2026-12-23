import { mkdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function lonToTileX(lon, z) {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, z));
}
function latToTileY(lat, z) {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z));
}

const PACKS = [
  {
    id: 'bundled_central_park',
    name: 'Central Park · Offline Starter',
    layerId: 'dark',
    layerLabel: 'Carbon',
    urlTemplate: 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
    bounds: [-73.988, 40.761, -73.954, 40.786],
    minZoom: 12,
    maxZoom: 14,
  },
  {
    id: 'bundled_marin_topo',
    name: 'Marin Headlands · OpenTopo',
    layerId: 'topo',
    layerLabel: 'Topo',
    urlTemplate: 'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
    bounds: [-122.515, 37.816, -122.475, 37.844],
    minZoom: 12,
    maxZoom: 14,
  },
  {
    id: 'bundled_cubbon_carbon',
    name: 'Cubbon Park · Offline Starter',
    layerId: 'dark',
    layerLabel: 'Carbon',
    urlTemplate: 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
    bounds: [77.579, 12.966, 77.607, 12.987],
    minZoom: 12,
    maxZoom: 14,
  },
];

const OUT_ROOT = resolve('public/offline-tiles');
mkdirSync(OUT_ROOT, { recursive: true });

const manifest = { generatedAt: new Date().toISOString(), regions: [], tiles: {} };

async function run() {
  let totalTiles = 0;
  let totalBytes = 0;

  for (const pack of PACKS) {
    const [west, south, east, north] = pack.bounds;
    let packTiles = 0;
    let packBytes = 0;

    for (let z = pack.minZoom; z <= pack.maxZoom; z++) {
      const x1 = lonToTileX(west, z);
      const x2 = lonToTileX(east, z);
      const y1 = latToTileY(north, z);
      const y2 = latToTileY(south, z);

      for (let x = x1; x <= x2; x++) {
        for (let y = y1; y <= y2; y++) {
          const remoteUrl = pack.urlTemplate
            .replace('{z}', String(z))
            .replace('{x}', String(x))
            .replace('{y}', String(y));
          const localRel = `/offline-tiles/${pack.layerId}/${z}/${x}/${y}.png`;
          const localAbs = resolve(`public${localRel}`);

          if (!existsSync(localAbs)) {
            mkdirSync(dirname(localAbs), { recursive: true });
            const res = await fetch(remoteUrl, {
              headers: { 'User-Agent': 'StrideSolo/0.1 (bundled-offline-starter)' },
            });
            if (!res.ok) {
              console.warn(`Skipped ${remoteUrl} -> HTTP ${res.status}`);
              continue;
            }
            const buf = Buffer.from(await res.arrayBuffer());
            writeFileSync(localAbs, buf);
            await new Promise((r) => setTimeout(r, 80));
          }

          const size = statSync(localAbs).size;
          manifest.tiles[remoteUrl] = localRel;
          packTiles++;
          packBytes += size;
          totalTiles++;
          totalBytes += size;
        }
      }
    }

    manifest.regions.push({
      id: pack.id,
      name: pack.name,
      layerId: pack.layerId,
      layerLabel: pack.layerLabel,
      bounds: pack.bounds,
      minZoom: pack.minZoom,
      maxZoom: pack.maxZoom,
      tileCount: packTiles,
      sizeBytes: packBytes,
      createdAt: Date.now(),
    });
    console.log(`Bundled ${pack.name}: ${packTiles} tiles (${(packBytes / 1024).toFixed(1)} KB)`);
  }

  writeFileSync(resolve(OUT_ROOT, 'index.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Total bundled offline pack: ${totalTiles} tiles (${(totalBytes / 1024 / 1024).toFixed(2)} MB)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { copyFileSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const distDir = resolve('dist');
if (!existsSync(distDir)) {
  throw new Error('dist/ not found — run vite build first');
}

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8'));
const zipOut = resolve(distDir, 'ota-bundle.zip');
const manifestOut = resolve(distDir, 'ota-manifest.json');

// Pure zero-dependency CRC32 table for standard ZIP archive generation
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (dir === distDir && name === 'screenshots') continue;
      collectFiles(full, out);
    } else {
      if (dir === distDir && (name === 'ota-bundle.zip' || name === 'ota-manifest.json')) continue;
      out.push(full);
    }
  }
  return out;
}

function buildZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const full of files) {
    const rel = relative(distDir, full).replace(/\\/g, '/');
    const nameBuf = Buffer.from(rel, 'utf-8');
    const rawBuf = readFileSync(full);
    const compressed = deflateRawSync(rawBuf, { level: 6 });
    const crc = crc32(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

const files = collectFiles(distDir);
const zipBuf = buildZip(files);
writeFileSync(zipOut, zipBuf);

const bundleHash = createHash('sha256').update(zipBuf).digest('hex').slice(0, 16);
const buildEpochMs = Date.now();
const baseUrl = process.env.STRIDE_OTA_BASE_URL || 'https://stride.shri.org.in';

const manifest = {
  version: pkg.version,
  buildEpochMs,
  publishedAt: new Date(buildEpochMs).toISOString(),
  bundleHash,
  bundleSizeBytes: statSync(zipOut).size,
  bundleUrl: `${baseUrl}/ota-bundle.zip?v=${bundleHash}`,
};

writeFileSync(manifestOut, JSON.stringify(manifest, null, 2) + '\n');
console.log('OTA bundle ready:', manifest);

// Copy direct Android APK for landing page download AFTER creating OTA zip (so OTA zip stays ~872 KB!)
const rootApk = resolve('Stride.apk');
if (existsSync(rootApk)) {
  copyFileSync(rootApk, resolve(distDir, 'Stride.apk'));
  console.log('Copied Stride.apk into dist/Stride.apk');
}

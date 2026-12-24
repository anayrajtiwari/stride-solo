import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const distDir = resolve('dist');
if (!existsSync(distDir)) {
  throw new Error('dist/ not found — run vite build first');
}

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8'));
const zipOut = resolve(distDir, 'ota-bundle.zip');
const manifestOut = resolve(distDir, 'ota-manifest.json');

// Zip everything in dist/ (excluding ota-bundle.zip and ota-manifest.json) deterministically using Python zipfile
execFileSync(
  'python3',
  [
    '-c',
    `
import os, zipfile
dist = ${JSON.stringify(distDir)}
out = ${JSON.stringify(zipOut)}
skip = {'ota-bundle.zip', 'ota-manifest.json'}
with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for root, _, files in sorted(os.walk(dist)):
        for f in sorted(files):
            if root == dist and f in skip:
                continue
            full = os.path.join(root, f)
            rel = os.path.relpath(full, dist)
            zf.write(full, rel)
`,
  ],
  { stdio: 'inherit' }
);

const zipBuf = readFileSync(zipOut);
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

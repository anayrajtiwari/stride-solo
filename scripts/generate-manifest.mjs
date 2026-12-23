import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8'));
const releaseApk = resolve('android/app/build/outputs/apk/release/app-release-unsigned.apk');
const debugApk = resolve('android/app/build/outputs/apk/debug/app-debug.apk');
const rootApk = resolve(`StrideSolo-${process.env.RELEASE_TAG || `v${pkg.version}`}.apk`);
const apkPath = existsSync(releaseApk) ? releaseApk : existsSync(debugApk) ? debugApk : existsSync(rootApk) ? rootApk : '';
const repo = process.env.GITHUB_REPOSITORY || '';
const tag = process.env.RELEASE_TAG || `v${pkg.version}`;

const manifest = {
  version: pkg.version,
  publishedAt: new Date().toISOString(),
  commitSha: (process.env.GITHUB_SHA || '').slice(0, 7) || undefined,
  releaseNotes: process.env.RELEASE_NOTES || `StrideSolo ${tag} — Kalman GPS, offline open-source maps, 3D flyover replay.`,
  apkName: apkPath ? `StrideSolo-${tag}.apk` : undefined,
  apkSizeBytes: apkPath ? statSync(apkPath).size : undefined,
  apkUrl:
    repo && apkPath
      ? `https://github.com/${repo}/releases/download/${tag}/StrideSolo-${tag}.apk`
      : undefined,
};

writeFileSync(resolve('update-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Generated update-manifest.json:', manifest);

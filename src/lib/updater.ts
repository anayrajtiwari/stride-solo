import { Capacitor, registerPlugin } from '@capacitor/core';
import type { UpdateCheckResult, UpdaterConfig } from '../types';

declare global {
  const __APP_VERSION__: string;
  const __BUILD_TIME__: string;
}

export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';
export const BUILD_TIME: string = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : new Date().toISOString();

interface NativeAppUpdaterPlugin {
  downloadAndInstallApk(options: { url: string; fileName: string }): Promise<{ started: boolean; downloadId?: number }>;
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
}

const NativeAppUpdater = registerPlugin<NativeAppUpdaterPlugin>('AppUpdater');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function normalizeRepo(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  // Accept full GitHub URL or owner/repo
  const match = trimmed.match(/github\.com\/([^/\s]+\/[^/\s#?]+)/i);
  const raw = match ? match[1] : trimmed;
  return raw.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
}

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(cleanA.length, cleanB.length, 3); i++) {
    const va = cleanA[i] ?? 0;
    const vb = cleanB[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

interface GithubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

interface GithubReleaseResponse {
  tag_name: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  assets?: GithubReleaseAsset[];
}

interface UpdateManifest {
  version: string;
  releaseNotes?: string;
  publishedAt?: string;
  apkUrl?: string;
  apkName?: string;
  apkSizeBytes?: number;
  commitSha?: string;
}

export async function checkForRepoUpdate(config: UpdaterConfig): Promise<UpdateCheckResult> {
  const repo = normalizeRepo(config.repo);

  // If no GitHub repo is configured yet, still check local same-origin manifest if deployed
  if (!repo || !repo.includes('/')) {
    return {
      status: 'unconfigured',
      currentVersion: APP_VERSION,
      error: 'Set your GitHub repository (owner/repo) in Settings to auto-fetch updates.',
    };
  }

  try {
    if (config.channel === 'branch') {
      const branch = config.branch.trim() || 'main';
      // 1) Try update-manifest.json straight from raw.githubusercontent.com
      const manifestUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/update-manifest.json?t=${Date.now()}`;
      const manifestRes = await fetch(manifestUrl, { cache: 'no-store' });

      if (manifestRes.ok) {
        const manifest = (await manifestRes.json()) as UpdateManifest;
        const isNewer = compareSemver(manifest.version, APP_VERSION) > 0;
        return {
          status: isNewer ? 'update-available' : 'up-to-date',
          currentVersion: APP_VERSION,
          latestVersion: manifest.version,
          releaseTitle: `Branch ${branch} · v${manifest.version}`,
          releaseNotes: manifest.releaseNotes || 'Latest build fetched from repository branch.',
          publishedAt: manifest.publishedAt,
          htmlUrl: `https://github.com/${repo}/tree/${branch}`,
          apkUrl: manifest.apkUrl,
          apkName: manifest.apkName,
          apkSizeBytes: manifest.apkSizeBytes,
          commitSha: manifest.commitSha,
          source: 'manifest',
        };
      }

      // 2) Fallback: check latest commit SHA via GitHub API
      const commitRes = await fetch(
        `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`,
        { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' }
      );
      if (!commitRes.ok) {
        throw new Error(`GitHub returned ${commitRes.status} for branch "${branch}"`);
      }
      const commit = (await commitRes.json()) as {
        sha: string;
        html_url: string;
        commit: { message: string; author?: { date?: string } };
      };
      const shortSha = commit.sha.slice(0, 7);
      const lastKnown = localStorage.getItem('stridesolo_known_sha');
      const hasNew = Boolean(lastKnown && lastKnown !== shortSha);
      if (!lastKnown) localStorage.setItem('stridesolo_known_sha', shortSha);

      return {
        status: hasNew ? 'update-available' : 'up-to-date',
        currentVersion: APP_VERSION,
        latestVersion: `${APP_VERSION}+${shortSha}`,
        releaseTitle: `Latest commit ${shortSha}`,
        releaseNotes: commit.commit.message,
        publishedAt: commit.commit.author?.date,
        htmlUrl: commit.html_url,
        commitSha: shortSha,
        source: 'github-branch',
      };
    }

    // Default channel: GitHub Releases API (best for APK + versioned releases)
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });

    if (res.status === 404) {
      throw new Error(`No published releases found on ${repo} yet. Push a tag (e.g. v0.2.0) or switch channel to Branch.`);
    }
    if (!res.ok) {
      throw new Error(`GitHub API error (${res.status}). Check repo visibility or rate limits.`);
    }

    const release = (await res.json()) as GithubReleaseResponse;
    const apkAsset = release.assets?.find((a) => a.name.toLowerCase().endsWith('.apk'));
    const latestVersion = release.tag_name.replace(/^v/i, '');
    const isNewer = compareSemver(latestVersion, APP_VERSION) > 0;

    return {
      status: isNewer ? 'update-available' : 'up-to-date',
      currentVersion: APP_VERSION,
      latestVersion,
      releaseTitle: release.name || release.tag_name,
      releaseNotes: release.body || 'Bug fixes, GPS improvements, and animations.',
      publishedAt: release.published_at,
      htmlUrl: release.html_url,
      apkUrl: apkAsset?.browser_download_url,
      apkName: apkAsset?.name,
      apkSizeBytes: apkAsset?.size,
      source: 'github-release',
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion: APP_VERSION,
      error: err instanceof Error ? err.message : 'Unable to reach GitHub repository.',
    };
  }
}

export async function installRepoUpdate(result: UpdateCheckResult): Promise<string> {
  if (result.commitSha) {
    localStorage.setItem('stridesolo_known_sha', result.commitSha);
  }

  // On Android with an APK asset, hand off to our custom Capacitor DownloadManager + PackageInstaller plugin
  if (isNativeAndroid() && result.apkUrl) {
    try {
      await NativeAppUpdater.downloadAndInstallApk({
        url: result.apkUrl,
        fileName: result.apkName || `StrideSolo-${result.latestVersion || 'latest'}.apk`,
      });
      return 'Downloading APK in Android notification bar — tap the prompt to install.';
    } catch {
      // Fall back to system browser download if plugin bridge isn't compiled yet
      window.open(result.apkUrl, '_system');
      return 'Opening APK download in browser…';
    }
  }

  // On Web/PWA, refresh service worker & hard-reload
  if ('serviceWorker' in navigator) {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      await reg.update();
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        window.location.reload();
        return 'Applying new version…';
      }
    }
  }

  if (result.apkUrl && !isNativeAndroid()) {
    window.open(result.apkUrl, '_blank', 'noopener,noreferrer');
    return 'APK download started in a new tab.';
  }

  if (result.htmlUrl) {
    window.open(result.htmlUrl, '_blank', 'noopener,noreferrer');
    return 'Opened release page.';
  }

  window.location.reload();
  return 'Reloading app…';
}

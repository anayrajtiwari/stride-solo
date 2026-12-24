import { Capacitor, registerPlugin } from '@capacitor/core';

const OTA_MANIFEST_URL = 'https://stride.shri.org.in/ota-manifest.json';
const APPLIED_HASH_KEY = 'stridesolo_ota_hash_v1';

interface AppUpdaterNative {
  applySilentOtaUpdate(options: { bundleUrl: string; bundleHash: string }): Promise<{ updated: boolean; path?: string }>;
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
}

const AppUpdater = registerPlugin<AppUpdaterNative>('AppUpdater');

interface OtaManifest {
  version: string;
  buildEpochMs: number;
  bundleHash: string;
  bundleUrl: string;
}

/**
 * Silently checks for and applies updates whenever the app opens and has internet.
 * All IndexedDB activities/stats/offline-maps and localStorage settings stay intact
 * because Capacitor serves the updated bundle on the exact same https://localhost origin.
 */
export function initSilentAutoUpdate(isSafeToReload: () => boolean): () => void {
  let running = false;

  const checkAndApply = async () => {
    if (running || !navigator.onLine) return;
    running = true;

    try {
      // 1. Native Android Capacitor silent OTA bundle sync
      if (Capacitor.isNativePlatform()) {
        const res = await fetch(`${OTA_MANIFEST_URL}?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const manifest = (await res.json()) as OtaManifest;
        if (!manifest?.bundleUrl || !manifest?.bundleHash) return;

        const currentEpoch = typeof __BUILD_EPOCH_MS__ !== 'undefined' ? __BUILD_EPOCH_MS__ : 0;
        const appliedHash = localStorage.getItem(APPLIED_HASH_KEY);

        // Only update when manifest is genuinely newer than the currently running binary/bundle
        if (manifest.bundleHash === appliedHash) return;
        if (manifest.buildEpochMs <= currentEpoch + 5000) return;

        // Wait until user is NOT actively recording before swapping the WebView bundle
        if (!isSafeToReload()) return;

        const out = await AppUpdater.applySilentOtaUpdate({
          bundleUrl: manifest.bundleUrl,
          bundleHash: manifest.bundleHash,
        });
        if (out?.updated) {
          localStorage.setItem(APPLIED_HASH_KEY, manifest.bundleHash);
          window.location.reload();
        }
        return;
      }

      // 2. Web / PWA silent service-worker refresh when idle
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting && isSafeToReload()) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
    } catch {
      // Completely silent offline/network fallback — never interrupts the runner
    } finally {
      running = false;
    }
  };

  // Run shortly after startup, and re-run if device regains internet later
  const startTimer = window.setTimeout(() => void checkAndApply(), 1800);
  const onOnline = () => void checkAndApply();
  window.addEventListener('online', onOnline);

  return () => {
    window.clearTimeout(startTimer);
    window.removeEventListener('online', onOnline);
  };
}

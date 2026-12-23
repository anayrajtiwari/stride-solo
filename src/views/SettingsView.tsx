import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  DownloadCloud,
  ExternalLink,
  GitBranch,
  HardDrive,
  Layers,
  Moon,
  RefreshCw,
  Satellite,
  Sun,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import type { AppSettings, GpsPreset, UpdateCheckResult } from '../types';
import { GPS_PRESETS } from '../lib/gps-filter';
import { APP_VERSION, BUILD_TIME, isNativeAndroid } from '../lib/updater';
import { formatBytes } from '../lib/format';
import { downloadTextFile } from '../lib/gpx';
import { exportFullBackup, importFullBackup } from '../lib/db';
import {
  clearOfflineTileCache,
  getOfflineCacheStats,
  setAutoTileCaching,
} from '../lib/offline-maps';

interface SettingsViewProps {
  settings: AppSettings;
  updateResult: UpdateCheckResult | null;
  checkingUpdate: boolean;
  installingUpdate: boolean;
  updateMessage: string | null;
  onUpdateSettings: (next: AppSettings) => void;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  onClearRuns: () => void;
  onReloadRuns: () => void;
  focusSection?: 'custom-map' | 'updater' | null;
}

const PRESET_INFO: { id: GpsPreset; label: string; desc: string }[] = [
  { id: 'balanced', label: 'Balanced', desc: 'City roads & parks (≤28m gate + Kalman)' },
  { id: 'strict', label: 'Strict Lock', desc: 'Drops noisy fixes aggressively (≤14m)' },
  { id: 'trail', label: 'Trail / Forest', desc: 'Tolerates tree canopy & smooths jitter' },
  { id: 'raw', label: 'Raw Sensor', desc: 'Direct hardware GPS with zero smoothing' },
];

export function SettingsView({
  settings,
  updateResult,
  checkingUpdate,
  installingUpdate,
  updateMessage,
  onUpdateSettings,
  onCheckUpdate,
  onInstallUpdate,
  onClearRuns,
  onReloadRuns,
  focusSection,
}: SettingsViewProps) {
  const backupRef = useRef<HTMLInputElement | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [tileStats, setTileStats] = useState<{ tileCount: number; totalBytes: number; regionCount: number }>({
    tileCount: 0,
    totalBytes: 0,
    regionCount: 0,
  });

  const refreshTileStats = async () => {
    const s = await getOfflineCacheStats();
    setTileStats({ tileCount: s.tileCount, totalBytes: s.totalBytes, regionCount: s.regionCount });
  };

  useEffect(() => {
    refreshTileStats();
  }, []);

  const patch = (partial: Partial<AppSettings>) => {
    onUpdateSettings({ ...settings, ...partial });
  };

  const applyPreset = (preset: GpsPreset) => {
    patch({
      gps: {
        ...settings.gps,
        ...GPS_PRESETS[preset],
      },
    });
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackup();
    downloadTextFile(`stridesolo-backup-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
    setBackupStatus('Backup exported successfully.');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { runsImported } = await importFullBackup(text);
      setBackupStatus(`Imported ${runsImported} runs.`);
      onReloadRuns();
    } catch {
      setBackupStatus('Invalid backup JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-full w-full scroll-area topo-bg px-4 pt-[max(24px,var(--safe-top))] pb-[calc(100px+var(--safe-bottom))] md:pb-10">
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <header>
          <div className="text-[10px] font-mono-num uppercase tracking-[0.24em] text-[var(--primary)] font-semibold">
            SYSTEM // CONFIG
          </div>
          <h1 className="font-display text-5xl font-black italic uppercase tracking-tight leading-[0.88] mt-0.5">
            Instrument
          </h1>
          <p className="text-[11px] font-mono-num text-[var(--muted-foreground)] mt-1.5">
            STRIDESOLO V{APP_VERSION} · {isNativeAndroid() ? 'ANDROID APK' : 'WEB / PWA'} · ZERO LOGIN
          </p>
        </header>

        {/* Offline Open-Source Maps Manager */}
        <section className="rounded-3xl instrument-card border-[var(--emerald)]/30 p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-[var(--emerald)]" />
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
                Offline Open-Source Maps
              </h2>
            </div>
            <span className="text-[10px] font-mono-num px-2.5 py-0.5 rounded-full bg-[var(--emerald)]/15 text-[var(--emerald)] font-bold">
              {formatBytes(tileStats.totalBytes) || '0 KB'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-3 font-mono-num">
            <div className="rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] p-2.5">
              <div className="text-[9px] uppercase text-[var(--muted-foreground)]">Cached Tiles</div>
              <div className="font-display text-2xl font-black leading-none mt-1">{tileStats.tileCount}</div>
            </div>
            <div className="rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] p-2.5">
              <div className="text-[9px] uppercase text-[var(--muted-foreground)]">Pinned Areas</div>
              <div className="font-display text-2xl font-black leading-none mt-1">{tileStats.regionCount}</div>
            </div>
            <div className="rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] p-2.5">
              <div className="text-[9px] uppercase text-[var(--muted-foreground)]">Vector Maps</div>
              <div className="font-display text-2xl font-black leading-none mt-1 text-sky-400">3 FREE</div>
            </div>
          </div>

          <p className="text-xs text-[var(--muted-foreground)] leading-relaxed mb-3">
            Every open-source raster tile (OpenStreetMap, OpenTopoMap, CyclOSM, Carbon, Sat HD, Relief DEM) flows through StrideSolo&apos;s <span className="font-mono-num text-[var(--foreground)]">offline://</span> IndexedDB engine. Open the <strong className="text-[var(--emerald)]">Offline Maps</strong> button on the Record screen to pin any viewport offline.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.offlineAutoCache}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  setAutoTileCaching(enabled);
                  patch({ offlineAutoCache: enabled });
                }}
                className="accent-[#00e58f]"
              />
              Auto-cache viewed map tiles for offline runs
            </label>

            <button
              onClick={async () => {
                if (!window.confirm('Purge all cached offline map tiles?')) return;
                await clearOfflineTileCache();
                await refreshTileStats();
              }}
              className="h-8 px-3 rounded-xl border border-rose-500/30 text-rose-400 text-[11px] font-mono-num font-bold flex items-center gap-1.5 hover:bg-rose-500/10"
            >
              <HardDrive className="w-3 h-3" />
              Purge Tiles
            </button>
          </div>
        </section>

        {/* Repo Auto-Update Card */}
        <section
          className={`rounded-3xl instrument-card p-5 ${
            focusSection === 'updater' ? 'border-[var(--primary)]' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
                Repo Auto-Updater
              </h2>
            </div>
            <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-white/8 text-[var(--muted-foreground)]">
              v{APP_VERSION}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                GitHub Repository (owner/repo)
              </label>
              <input
                type="text"
                value={settings.updater.repo}
                onChange={(e) => patch({ updater: { ...settings.updater, repo: e.target.value } })}
                placeholder="your-username/stride-solo"
                className="w-full h-9 px-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-mono-num focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                Channel
              </label>
              <select
                value={settings.updater.channel}
                onChange={(e) =>
                  patch({
                    updater: { ...settings.updater, channel: e.target.value as 'releases' | 'branch' },
                  })
                }
                className="w-full h-9 px-2.5 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
              >
                <option value="releases">Releases (APK)</option>
                <option value="branch">Branch / Manifest</option>
              </select>
            </div>
          </div>

          {settings.updater.channel === 'branch' && (
            <div className="mb-3">
              <label className="block text-[10px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                Branch
              </label>
              <input
                type="text"
                value={settings.updater.branch}
                onChange={(e) => patch({ updater: { ...settings.updater, branch: e.target.value } })}
                placeholder="main"
                className="w-full sm:w-48 h-9 px-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-mono-num"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.updater.autoCheck}
                onChange={(e) => patch({ updater: { ...settings.updater, autoCheck: e.target.checked } })}
                className="accent-[#ff4500]"
              />
              Auto-check on launch
            </label>
            <button
              onClick={onCheckUpdate}
              disabled={checkingUpdate}
              className="h-9 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-display text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {checkingUpdate ? 'Checking…' : 'Check Repo'}
            </button>
          </div>

          {updateResult && (
            <div
              className={`rounded-xl p-3 border text-xs ${
                updateResult.status === 'update-available'
                  ? 'bg-[var(--primary)]/12 border-[var(--primary)]/45'
                  : updateResult.status === 'up-to-date'
                  ? 'bg-[var(--emerald)]/10 border-[var(--emerald)]/30'
                  : 'bg-amber-500/10 border-amber-500/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold">
                  {updateResult.status === 'up-to-date' ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--emerald)]" />
                  ) : (
                    <DownloadCloud className="w-4 h-4 text-[var(--primary)]" />
                  )}
                  <span>
                    {updateResult.status === 'update-available'
                      ? `v${updateResult.latestVersion} ready`
                      : updateResult.status === 'up-to-date'
                      ? `Up to date (v${updateResult.latestVersion || APP_VERSION})`
                      : updateResult.status === 'unconfigured'
                      ? 'Repo not set'
                      : 'Check issue'}
                  </span>
                </div>
                {updateResult.htmlUrl && (
                  <a
                    href={updateResult.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] inline-flex items-center gap-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    Repo <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {(updateResult.releaseNotes || updateResult.error) && (
                <p className="text-[11px] text-[var(--muted-foreground)] mt-1.5 whitespace-pre-wrap">
                  {updateResult.releaseNotes || updateResult.error}
                </p>
              )}

              {updateResult.status === 'update-available' && (
                <button
                  onClick={onInstallUpdate}
                  disabled={installingUpdate}
                  className="mt-2.5 h-8 px-3.5 rounded-lg bg-[var(--primary)] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <DownloadCloud className="w-3.5 h-3.5" />
                  {installingUpdate
                    ? 'Fetching…'
                    : updateResult.apkUrl
                    ? `Install APK ${formatBytes(updateResult.apkSizeBytes)}`
                    : 'Reload Update'}
                </button>
              )}
            </div>
          )}

          {updateMessage && <p className="text-[11px] text-[var(--emerald)] mt-2">{updateMessage}</p>}
          <p className="text-[10px] text-[var(--muted-foreground)] mt-2 font-mono-num">
            BUILD {new Date(BUILD_TIME).toLocaleString()}
          </p>
        </section>

        {/* GPS Kalman Engine */}
        <section className="rounded-3xl instrument-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Satellite className="w-4 h-4 text-[var(--emerald)]" />
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
              Kalman GPS Tuning
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3">
            {PRESET_INFO.map((p) => {
              const active = settings.gps.preset === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p.id)}
                  className={`rounded-2xl p-3 text-left border transition-all ${
                    active
                      ? 'border-[var(--emerald)]/60 bg-[var(--emerald)]/12'
                      : 'border-[var(--border)] bg-[var(--card-elevated)] hover:border-white/20'
                  }`}
                >
                  <div className="font-display text-base font-extrabold uppercase tracking-wide">{p.label}</div>
                  <div className="text-[10px] text-[var(--muted-foreground)] mt-0.5">{p.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono-num text-[var(--muted-foreground)] mb-3">
            <div className="p-2 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)]">
              ACC ≤ <span className="text-[var(--foreground)] font-bold">{settings.gps.maxAccuracyM}m</span>
            </div>
            <div className="p-2 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)]">
              MIN ≥ <span className="text-[var(--foreground)] font-bold">{settings.gps.minMoveM}m</span>
            </div>
            <div className="p-2 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)]">
              Q = <span className="text-[var(--foreground)] font-bold">{settings.gps.kalmanProcessNoise}</span>
            </div>
            <div className="p-2 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)]">
              ELE ≥ <span className="text-[var(--foreground)] font-bold">{settings.gps.eleHysteresisM}m</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.gps.autoPause}
                onChange={(e) => patch({ gps: { ...settings.gps, autoPause: e.target.checked } })}
                className="accent-[#ff4500]"
              />
              Auto-pause when stopped
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.showRawOverlay}
                onChange={(e) => patch({ showRawOverlay: e.target.checked })}
                className="accent-[#ff4500]"
              />
              Raw vs Kalman overlay
            </label>
          </div>
        </section>

        {/* Custom / Self-Hosted Map Source */}
        <section
          className={`rounded-3xl instrument-card p-5 ${
            focusSection === 'custom-map' ? 'border-[var(--primary)]' : ''
          }`}
        >
          <div className="flex items-center gap-2 mb-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
              Self-Hosted / Custom Layer
            </h2>
          </div>
          <p className="text-xs text-[var(--muted-foreground)] mb-3">
            Connect a local TileServer GL, Martin PMTiles server, Mapbox, or Thunderforest tile template.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-2.5">
            <div className="sm:col-span-2">
              <input
                type="text"
                value={settings.customMap.url}
                onChange={(e) => patch({ customMap: { ...settings.customMap, url: e.target.value } })}
                placeholder="https://tile.server/{z}/{x}/{y}.png?key={key}"
                className="w-full h-9 px-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-mono-num"
              />
            </div>
            <select
              value={settings.customMap.mode}
              onChange={(e) =>
                patch({ customMap: { ...settings.customMap, mode: e.target.value as 'xyz' | 'style' } })
              }
              className="w-full h-9 px-2.5 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs"
            >
              <option value="xyz">Raster XYZ Tiles</option>
              <option value="style">MapLibre Style JSON</option>
            </select>
          </div>

          <input
            type="password"
            value={settings.customMap.apiKey}
            onChange={(e) => patch({ customMap: { ...settings.customMap, apiKey: e.target.value } })}
            placeholder="Optional API key (stored locally)"
            className="w-full h-9 px-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-mono-num"
          />
        </section>

        {/* Preferences & Local Backup */}
        <section className="rounded-3xl instrument-card p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">
              Preferences &amp; Backup
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => patch({ units: settings.units === 'metric' ? 'imperial' : 'metric' })}
              className="h-10 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-bold flex items-center justify-between px-3"
            >
              <span>Units</span>
              <span className="text-[var(--primary)] font-mono-num">
                {settings.units === 'metric' ? 'KM / M' : 'MI / FT'}
              </span>
            </button>

            <button
              onClick={() => patch({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="h-10 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-bold flex items-center justify-between px-3"
            >
              <span>Theme</span>
              <span className="flex items-center gap-1 text-[var(--primary)]">
                {settings.theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                {settings.theme === 'dark' ? 'Carbon' : 'Paper'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExportBackup}
              className="h-9 px-3.5 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-bold flex items-center gap-1.5 hover:bg-white/10"
            >
              <DownloadCloud className="w-3.5 h-3.5 text-sky-400" />
              Export Backup
            </button>
            <button
              onClick={() => backupRef.current?.click()}
              className="h-9 px-3.5 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-bold flex items-center gap-1.5 hover:bg-white/10"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--emerald)]" />
              Import Backup
            </button>
            <input ref={backupRef} type="file" accept=".json,application/json" onChange={handleImportBackup} className="hidden" />
            <button
              onClick={() => {
                if (window.confirm('Delete all locally stored runs?')) {
                  onClearRuns();
                  setBackupStatus('All local runs cleared.');
                }
              }}
              className="h-9 px-3.5 rounded-xl border border-rose-500/30 text-rose-400 text-xs font-bold flex items-center gap-1.5 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Data
            </button>
          </div>

          {backupStatus && <p className="text-[11px] font-mono-num text-[var(--emerald)]">{backupStatus}</p>}
        </section>
      </div>
    </div>
  );
}

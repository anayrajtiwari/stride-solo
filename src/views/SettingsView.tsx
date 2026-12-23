import { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  HardDrive,
  Layers,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
  WifiOff,
} from 'lucide-react';
import type { AppSettings, GpsPreset } from '../types';
import { GPS_PRESETS } from '../lib/gps-filter';
import { formatBytes } from '../lib/format';
import { downloadTextFile } from '../lib/gpx';
import { exportFullBackup, importFullBackup } from '../lib/db';
import {
  clearOfflineTileCache,
  getOfflineCacheStats,
  setAutoTileCaching,
} from '../lib/offline-maps';

declare global {
  const __APP_VERSION__: string;
}

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onClearRuns: () => void;
  onReloadRuns: () => void;
  focusSection?: 'custom-map' | null;
}

const PRESET_INFO: { id: GpsPreset; label: string; desc: string }[] = [
  { id: 'balanced', label: 'Balanced', desc: 'Smooth tracking for everyday runs and rides' },
  { id: 'strict', label: 'Strict', desc: 'Highest precision, drops weak signals' },
  { id: 'trail', label: 'Trail', desc: 'Handles tree cover and mountain terrain' },
  { id: 'raw', label: 'Unfiltered', desc: 'Direct sensor coordinates without smoothing' },
];

export function SettingsView({
  settings,
  onUpdateSettings,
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

  const handleExportBackup = async () => {
    const json = await exportFullBackup();
    downloadTextFile(`stride-backup-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
    setBackupStatus('Backup exported.');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { runsImported } = await importFullBackup(text);
      setBackupStatus(`Imported ${runsImported} activities.`);
      onReloadRuns();
    } catch {
      setBackupStatus('Could not read backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRefreshApp = async () => {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
    window.location.reload();
  };

  return (
    <div className="h-full w-full scroll-area bg-[var(--background)] px-4 sm:px-6 pt-[max(22px,var(--safe-top))] pb-[calc(104px+var(--safe-bottom))] md:pb-12">
      <div className="max-w-2xl mx-auto flex flex-col gap-5">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-none">
              Settings
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] mt-1.5">
              Stride v{APP_VERSION} · Private, stored on your device
            </p>
          </div>
          <button
            onClick={() => void handleRefreshApp()}
            className="h-9 px-3.5 rounded-full bg-[var(--card)] border border-[var(--border)] text-xs font-medium flex items-center gap-1.5 hover:bg-[var(--card-elevated)]"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
            Refresh
          </button>
        </header>

        {/* General */}
        <section className="rounded-3xl bg-[var(--card)] border border-[var(--border)] divide-y divide-[var(--border)]">
          <div className="px-5 py-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Units</div>
              <div className="text-xs text-[var(--muted-foreground)]">Distance, pace, speed, and elevation</div>
            </div>
            <button
              onClick={() => patch({ units: settings.units === 'metric' ? 'imperial' : 'metric' })}
              className="h-8 px-3 rounded-full bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-medium"
            >
              {settings.units === 'metric' ? 'Metric (km)' : 'Imperial (mi)'}
            </button>
          </div>

          <div className="px-5 py-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Appearance</div>
              <div className="text-xs text-[var(--muted-foreground)]">Choose dark or light interface</div>
            </div>
            <button
              onClick={() => patch({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              className="h-8 px-3 rounded-full bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-medium flex items-center gap-1.5"
            >
              {settings.theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              {settings.theme === 'dark' ? 'Dark' : 'Light'}
            </button>
          </div>

          <div className="px-5 py-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Auto-pause</div>
              <div className="text-xs text-[var(--muted-foreground)]">Pause timer automatically when stopped</div>
            </div>
            <input
              type="checkbox"
              checked={settings.gps.autoPause}
              onChange={(e) => patch({ gps: { ...settings.gps, autoPause: e.target.checked } })}
              className="w-4 h-4 accent-[#f24b1d]"
            />
          </div>

          <div className="px-5 py-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Offline map auto-cache</div>
              <div className="text-xs text-[var(--muted-foreground)]">Save viewed open-source map tiles for later</div>
            </div>
            <input
              type="checkbox"
              checked={settings.offlineAutoCache}
              onChange={(e) => {
                const enabled = e.target.checked;
                setAutoTileCaching(enabled);
                patch({ offlineAutoCache: enabled });
              }}
              className="w-4 h-4 accent-[#f24b1d]"
            />
          </div>
        </section>

        {/* Location smoothing */}
        <section className="rounded-3xl bg-[var(--card)] border border-[var(--border)] p-5">
          <h2 className="text-sm font-semibold mb-3">GPS smoothing</h2>
          <div className="grid grid-cols-2 gap-2">
            {PRESET_INFO.map((p) => {
              const active = settings.gps.preset === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => patch({ gps: { ...settings.gps, ...GPS_PRESETS[p.id] } })}
                  className={`rounded-2xl p-3 text-left border transition-all ${
                    active
                      ? 'border-[var(--foreground)]/60 bg-[var(--card-elevated)]'
                      : 'border-[var(--border)] hover:bg-[var(--card-elevated)]/50'
                  }`}
                >
                  <div className="text-xs font-semibold">{p.label}</div>
                  <div className="text-[11px] text-[var(--muted-foreground)] mt-0.5 leading-snug">{p.desc}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Offline storage */}
        <section className="rounded-3xl bg-[var(--card)] border border-[var(--border)] p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-[var(--muted-foreground)]" />
              <h2 className="text-sm font-semibold">Offline maps</h2>
            </div>
            <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
              {tileStats.tileCount} tiles · {formatBytes(tileStats.totalBytes) || '0 KB'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[var(--muted-foreground)]">
              {tileStats.regionCount} saved {tileStats.regionCount === 1 ? 'area' : 'areas'} ready without signal.
            </p>
            <button
              onClick={async () => {
                if (!window.confirm('Clear all cached offline map tiles?')) return;
                await clearOfflineTileCache();
                await refreshTileStats();
              }}
              className="h-8 px-3 rounded-full border border-[var(--border-strong)] text-xs font-medium text-rose-400 hover:bg-rose-500/10 flex items-center gap-1.5 shrink-0"
            >
              <HardDrive className="w-3.5 h-3.5" />
              Clear cache
            </button>
          </div>
        </section>

        {/* Custom map source */}
        <section
          className={`rounded-3xl bg-[var(--card)] border p-5 ${
            focusSection === 'custom-map' ? 'border-[var(--primary)]' : 'border-[var(--border)]'
          }`}
        >
          <div className="flex items-center gap-2 mb-1.5">
            <Layers className="w-4 h-4 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">Custom map provider</h2>
          </div>
          <p className="text-xs text-[var(--muted-foreground)] mb-3">
            Optional XYZ tile URL or MapLibre style JSON (supports Mapbox, Thunderforest, or self-hosted servers).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2">
            <input
              type="text"
              value={settings.customMap.url}
              onChange={(e) => patch({ customMap: { ...settings.customMap, url: e.target.value } })}
              placeholder="https://tile.server/{z}/{x}/{y}.png?key={key}"
              className="sm:col-span-2 h-10 px-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs focus:outline-none"
            />
            <select
              value={settings.customMap.mode}
              onChange={(e) =>
                patch({ customMap: { ...settings.customMap, mode: e.target.value as 'xyz' | 'style' } })
              }
              className="h-10 px-2.5 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs"
            >
              <option value="xyz">XYZ tiles</option>
              <option value="style">Style JSON</option>
            </select>
          </div>
          <input
            type="password"
            value={settings.customMap.apiKey}
            onChange={(e) => patch({ customMap: { ...settings.customMap, apiKey: e.target.value } })}
            placeholder="Optional API key"
            className="w-full h-10 px-3 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] text-xs focus:outline-none"
          />
        </section>

        {/* Data & Backup */}
        <section className="rounded-3xl bg-[var(--card)] border border-[var(--border)] p-5">
          <div className="flex items-center gap-2 mb-3">
            <Database className="w-4 h-4 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">Data &amp; backup</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExportBackup}
              className="h-9 px-3.5 rounded-full bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-medium flex items-center gap-1.5 hover:border-[var(--border-strong)]"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <button
              onClick={() => backupRef.current?.click()}
              className="h-9 px-3.5 rounded-full bg-[var(--card-elevated)] border border-[var(--border)] text-xs font-medium flex items-center gap-1.5 hover:border-[var(--border-strong)]"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input ref={backupRef} type="file" accept=".json,application/json" onChange={handleImportBackup} className="hidden" />
            <button
              onClick={() => {
                if (window.confirm('Delete all saved activities on this device?')) {
                  onClearRuns();
                  setBackupStatus('All activities cleared.');
                }
              }}
              className="h-9 px-3.5 rounded-full border border-rose-500/25 text-rose-400 text-xs font-medium flex items-center gap-1.5 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear all
            </button>
          </div>
          {backupStatus && <p className="text-xs text-[var(--muted-foreground)] mt-2.5">{backupStatus}</p>}
        </section>
      </div>
    </div>
  );
}

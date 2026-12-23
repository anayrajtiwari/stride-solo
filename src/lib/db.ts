import type { AppSettings, RunRecord } from '../types';
import { calculateSplits, GPS_PRESETS, processTrack } from './gps-filter';
import { generateSimulatedTrack, LIVE_SIM_TEMPLATES } from './simulator';

const DB_NAME = 'stride_solo_db';
const DB_VERSION = 1;
const RUNS_STORE = 'runs';
const SETTINGS_KEY = 'stridesolo_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  units: 'metric',
  theme: 'dark',
  defaultLayer: 'dark',
  terrain3dEnabled: false,
  trailsOverlay: false,
  offlineAutoCache: true,
  showRawOverlay: true,
  countdownEnabled: true,
  voiceHaptics: true,
  gps: {
    ...GPS_PRESETS.balanced,
    autoPause: true,
    autoPauseSpeedMs: 0.75,
  },
  customMap: {
    name: 'Custom Layer',
    mode: 'xyz',
    url: '',
    apiKey: '',
    attribution: 'Custom Provider',
    maxZoom: 19,
  },
  updater: {
    repo: '',
    branch: 'main',
    channel: 'releases',
    autoCheck: true,
    lastCheckedAt: null,
    skippedVersion: null,
  },
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(RUNS_STORE)) {
        const store = db.createObjectStore(RUNS_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function buildDemoRuns(settings: AppSettings): RunRecord[] {
  const now = Date.now();
  const offsetsDays = [1, 3, 6];
  const titles = [
    'Morning Tempo · Central Park',
    'Ridge Climb · Marin Headlands',
    'Easy Recovery · Cubbon Loop',
  ];

  return LIVE_SIM_TEMPLATES.map((tpl, idx) => {
    const startMs = now - offsetsDays[idx] * 86400_000 + 6.5 * 3600_000;
    const raw = generateSimulatedTrack(tpl, startMs);
    const processed = processTrack(raw, settings.gps);
    const durationS =
      processed.filtered.length >= 2
        ? Math.max(
            60,
            (processed.filtered[processed.filtered.length - 1].time -
              processed.filtered[0].time) /
              1000
          )
        : 1200;
    const distanceM = processed.stats.filteredDistanceM;
    const avgPace = distanceM > 0 ? durationS / (distanceM / 1000) : 300;
    const splits = calculateSplits(processed.filtered, 1000);
    const bestPace = splits.reduce(
      (min, s) => (s.paceSecPerKm > 0 && s.paceSecPerKm < min ? s.paceSecPerKm : min),
      avgPace
    );

    return {
      id: `demo_run_${idx + 1}`,
      name: titles[idx],
      notes: 'Sample solo run with realistic multipath jitter so you can test Raw vs Kalman-filtered GPS and 3D flyover replay.',
      createdAt: startMs,
      durationS,
      elapsedS: durationS,
      distanceM,
      rawDistanceM: processed.stats.rawDistanceM,
      eleGainM: processed.eleGainM,
      eleLossM: processed.eleLossM,
      avgPaceSecPerKm: avgPace,
      bestPaceSecPerKm: bestPace,
      calories: Math.round((distanceM / 1000) * 63),
      rawTrack: processed.rawTagged,
      filteredTrack: processed.filtered,
      laps: [],
      splits,
      accuracyStats: processed.stats,
      source: 'simulated',
      presetUsed: settings.gps.preset,
    };
  });
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      gps: { ...DEFAULT_SETTINGS.gps, ...(parsed.gps ?? {}) },
      customMap: { ...DEFAULT_SETTINGS.customMap, ...(parsed.customMap ?? {}) },
      updater: { ...DEFAULT_SETTINGS.updater, ...(parsed.updater ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadAllRuns(seedIfEmpty = true): Promise<RunRecord[]> {
  try {
    const db = await openDb();
    const existing = await new Promise<RunRecord[]>((resolve, reject) => {
      const tx = db.transaction(RUNS_STORE, 'readonly');
      const store = tx.objectStore(RUNS_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as RunRecord[]) || []);
      req.onerror = () => reject(req.error);
    });

    if (existing.length === 0 && seedIfEmpty && !localStorage.getItem('stridesolo_seeded_v1')) {
      const demo = buildDemoRuns(loadSettings());
      localStorage.setItem('stridesolo_seeded_v1', '1');
      for (const r of demo) {
        await saveRun(r);
      }
      return demo.sort((a, b) => b.createdAt - a.createdAt);
    }

    return existing.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return buildDemoRuns(loadSettings());
  }
}

export async function saveRun(run: RunRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    tx.objectStore(RUNS_STORE).put(run);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteRun(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    tx.objectStore(RUNS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllRuns(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(RUNS_STORE, 'readwrite');
    tx.objectStore(RUNS_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function exportFullBackup(): Promise<string> {
  const runs = await loadAllRuns(false);
  const settings = loadSettings();
  return JSON.stringify(
    {
      app: 'StrideSolo',
      exportedAt: new Date().toISOString(),
      settings,
      runs,
    },
    null,
    2
  );
}

export async function importFullBackup(jsonText: string): Promise<{ runsImported: number }> {
  const parsed = JSON.parse(jsonText) as { runs?: RunRecord[]; settings?: AppSettings };
  if (parsed.settings) {
    saveSettings({
      ...DEFAULT_SETTINGS,
      ...parsed.settings,
      gps: { ...DEFAULT_SETTINGS.gps, ...(parsed.settings.gps ?? {}) },
      customMap: { ...DEFAULT_SETTINGS.customMap, ...(parsed.settings.customMap ?? {}) },
      updater: { ...DEFAULT_SETTINGS.updater, ...(parsed.settings.updater ?? {}) },
    });
  }
  const runs = Array.isArray(parsed.runs) ? parsed.runs : [];
  for (const r of runs) {
    if (r.id && Array.isArray(r.filteredTrack)) {
      await saveRun(r);
    }
  }
  return { runsImported: runs.length };
}

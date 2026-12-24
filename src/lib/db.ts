import type { AppSettings, RunRecord } from '../types';
import { calculateSplits, GPS_PRESETS } from './gps-filter';
import { normalizeLayerId } from './maps';

const DB_NAME = 'stride_solo_db';
const DB_VERSION = 1;
const RUNS_STORE = 'runs';
const SETTINGS_KEY = 'stridesolo_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  units: 'metric',
  theme: 'dark',
  defaultActivity: 'run',
  defaultLayer: 'cycling',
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

function buildWelcomeActivity(): RunRecord {
  const now = Date.now();
  return {
    id: 'welcome_activity',
    name: 'Welcome',
    activityType: 'run',
    notes: 'Record your first run or ride to see your route, pace, elevation, and stats here.',
    createdAt: now,
    durationS: 0,
    elapsedS: 0,
    distanceM: 0,
    rawDistanceM: 0,
    eleGainM: 0,
    eleLossM: 0,
    avgPaceSecPerKm: 0,
    bestPaceSecPerKm: 0,
    calories: 0,
    rawTrack: [],
    filteredTrack: [],
    laps: [],
    splits: [],
    accuracyStats: {
      rawPoints: 0,
      acceptedPoints: 0,
      rejectedOutliers: 0,
      stationaryFiltered: 0,
      rawDistanceM: 0,
      filteredDistanceM: 0,
      driftRemovedM: 0,
      driftRemovedPct: 0,
      avgAccuracyM: 0,
      bestAccuracyM: 0,
      confidenceScore: 0,
    },
    source: 'live',
    presetUsed: 'balanced',
  };
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    // Ensure first open after Trails-default update switches to Trails unless user changes later
    let layer = normalizeLayerId(parsed.defaultLayer);
    if (!localStorage.getItem('stridesolo_trails_default_v1')) {
      localStorage.setItem('stridesolo_trails_default_v1', '1');
      layer = 'cycling';
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...parsed, defaultLayer: 'cycling' }));
    }
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      defaultLayer: layer,
      gps: { ...DEFAULT_SETTINGS.gps, ...(parsed.gps ?? {}) },
      customMap: { ...DEFAULT_SETTINGS.customMap, ...(parsed.customMap ?? {}) },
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

    // One-time clean reset: clear old seeded demo runs and start fresh with just "Welcome"
    if (seedIfEmpty && !localStorage.getItem('stridesolo_welcome_reset_v2')) {
      localStorage.setItem('stridesolo_welcome_reset_v2', '1');
      await new Promise<void>((resolve) => {
        const tx = db.transaction(RUNS_STORE, 'readwrite');
        tx.objectStore(RUNS_STORE).clear();
        tx.objectStore(RUNS_STORE).put(buildWelcomeActivity());
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      return [buildWelcomeActivity()];
    }

    const existing = await new Promise<RunRecord[]>((resolve, reject) => {
      const tx = db.transaction(RUNS_STORE, 'readonly');
      const store = tx.objectStore(RUNS_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as RunRecord[]) || []);
      req.onerror = () => reject(req.error);
    });

    if (existing.length === 0 && seedIfEmpty) {
      const welcome = buildWelcomeActivity();
      await saveRun(welcome);
      return [welcome];
    }

    return existing.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [buildWelcomeActivity()];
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

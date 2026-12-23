export type NavTab = 'record' | 'runs' | 'stats' | 'settings';

export type MapLayerId =
  | 'dark'
  | 'ofm-liberty'
  | 'ofm-bright'
  | 'ofm-positron'
  | 'street'
  | 'satellite'
  | 'hybrid'
  | 'topo'
  | 'terrain3d'
  | 'cycling'
  | 'light'
  | 'hillshade'
  | 'custom';

export type GpsPreset = 'balanced' | 'strict' | 'trail' | 'raw';

export type UnitSystem = 'metric' | 'imperial';

export type AppTheme = 'dark' | 'light';

export type UpdateChannel = 'releases' | 'branch';

export interface GpsPoint {
  lat: number;
  lon: number;
  ele: number;
  time: number; // epoch ms
  accuracy: number; // horizontal accuracy in meters
  speed?: number; // m/s
  heading?: number; // degrees
  isOutlier?: boolean;
  outlierReason?: 'accuracy' | 'speed' | 'accel' | 'stationary';
}

export interface RunSplit {
  index: number; // 1-based km or mi index
  distanceM: number;
  durationS: number;
  paceSecPerKm: number;
  eleGainM: number;
  eleLossM: number;
}

export interface GpsAccuracyStats {
  rawPoints: number;
  acceptedPoints: number;
  rejectedOutliers: number;
  stationaryFiltered: number;
  rawDistanceM: number;
  filteredDistanceM: number;
  driftRemovedM: number;
  driftRemovedPct: number;
  avgAccuracyM: number;
  bestAccuracyM: number;
  confidenceScore: number; // 0-100
}

export interface RunRecord {
  id: string;
  name: string;
  notes?: string;
  createdAt: number; // start epoch ms
  durationS: number; // moving time in seconds
  elapsedS: number; // total elapsed time including pauses
  distanceM: number; // filtered distance
  rawDistanceM: number;
  eleGainM: number;
  eleLossM: number;
  avgPaceSecPerKm: number;
  bestPaceSecPerKm: number;
  calories: number;
  rawTrack: GpsPoint[];
  filteredTrack: GpsPoint[];
  laps: number[]; // indices in filteredTrack
  splits: RunSplit[];
  accuracyStats: GpsAccuracyStats;
  source: 'live' | 'simulated' | 'imported';
  presetUsed: GpsPreset;
}

export interface CustomMapConfig {
  name: string;
  mode: 'xyz' | 'style';
  url: string; // XYZ template e.g. https://.../{z}/{x}/{y}.png?key={key} or MapLibre style JSON URL
  apiKey: string;
  attribution: string;
  maxZoom: number;
}

export interface FilterConfig {
  preset: GpsPreset;
  maxAccuracyM: number;
  maxSpeedMs: number;
  minMoveM: number;
  kalmanProcessNoise: number;
  eleHysteresisM: number;
  autoPause: boolean;
  autoPauseSpeedMs: number;
}

export interface UpdaterConfig {
  repo: string; // owner/repo
  branch: string;
  channel: UpdateChannel;
  autoCheck: boolean;
  lastCheckedAt: number | null;
  skippedVersion: string | null;
}

export interface AppSettings {
  units: UnitSystem;
  theme: AppTheme;
  defaultLayer: MapLayerId;
  terrain3dEnabled: boolean;
  trailsOverlay: boolean;
  offlineAutoCache: boolean;
  showRawOverlay: boolean;
  countdownEnabled: boolean;
  voiceHaptics: boolean;
  gps: FilterConfig;
  customMap: CustomMapConfig;
  updater: UpdaterConfig;
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'error' | 'unconfigured';
  currentVersion: string;
  latestVersion?: string;
  releaseTitle?: string;
  releaseNotes?: string;
  publishedAt?: string;
  htmlUrl?: string;
  apkUrl?: string;
  apkName?: string;
  apkSizeBytes?: number;
  commitSha?: string;
  error?: string;
  source?: 'github-release' | 'github-branch' | 'manifest' | 'service-worker';
}

export interface PersonalRecords {
  fastest1kSec: number | null;
  fastest5kSec: number | null;
  fastest10kSec: number | null;
  longestRunM: number | null;
  highestGainM: number | null;
  bestAvgPaceSecPerKm: number | null;
}

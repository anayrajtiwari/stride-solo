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
  | 'cycling'
  | 'light';

export type GpsPreset = 'balanced' | 'strict' | 'trail' | 'raw';

export type ActivityType = 'run' | 'ride';

export type UnitSystem = 'metric' | 'imperial';

export type AppTheme = 'dark' | 'light';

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

export interface RouteOption {
  id: string;
  coords: [number, number][]; // [lon, lat]
  distanceM: number;
  durationS: number;
  color: string;
  rankLabel: string;
}

export interface DestinationPin {
  lat: number;
  lon: number;
  name: string;
  routes?: RouteOption[];
  selectedRouteId?: string;
  routeCoords?: [number, number][]; // [lon, lat]
  routeDistanceM?: number;
  routeDurationS?: number;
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
  activityType?: ActivityType;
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
  url: string;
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

export interface AppSettings {
  units: UnitSystem;
  theme: AppTheme;
  defaultActivity: ActivityType;
  defaultLayer: MapLayerId;
  terrain3dEnabled: boolean;
  trailsOverlay: boolean;
  offlineAutoCache: boolean;
  showRawOverlay: boolean;
  countdownEnabled: boolean;
  voiceHaptics: boolean;
  gps: FilterConfig;
  customMap: CustomMapConfig;
}

export interface PersonalRecords {
  fastest1kSec: number | null;
  fastest5kSec: number | null;
  fastest10kSec: number | null;
  longestRunM: number | null;
  highestGainM: number | null;
  bestAvgPaceSecPerKm: number | null;
}

export interface PaceZoneBreakdown {
  id: 'z1' | 'z2' | 'z3' | 'z4' | 'z5';
  label: string;
  range: string;
  color: string;
  seconds: number;
  pct: number;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { FilterConfig, GpsAccuracyStats, GpsPoint, RunRecord } from '../types';
import {
  calculateSplits,
  ElevationSmoother,
  estimateRollingSpeedMs,
  GpsKalmanFilter,
  haversineDistanceM,
  bearingDeg,
  speedMsToPaceSecPerKm,
  totalTrackDistanceM,
} from '../lib/gps-filter';
import { generateSimulatedTrack, LIVE_SIM_TEMPLATES } from '../lib/simulator';

export type TrackerStatus = 'idle' | 'countdown' | 'recording' | 'paused';
export type LocationPermissionState = 'prompt' | 'granted' | 'denied' | 'unknown';

const LAST_POS_KEY = 'stridesolo_last_pos_v1';

function loadLastKnownPosition(): GpsPoint | null {
  try {
    const raw = localStorage.getItem(LAST_POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as GpsPoint;
    if (Number.isFinite(p.lat) && Number.isFinite(p.lon)) return p;
    return null;
  } catch {
    return null;
  }
}

function saveLastKnownPosition(p: GpsPoint): void {
  try {
    localStorage.setItem(LAST_POS_KEY, JSON.stringify({ ...p, isOutlier: false }));
  } catch {
    // ignore
  }
}

export interface TrackerState {
  status: TrackerStatus;
  countdownValue: number;
  permissionState: LocationPermissionState;
  gpsStatus: 'searching' | 'weak' | 'good' | 'excellent' | 'error';
  gpsError: string | null;
  currentPosition: GpsPoint | null;
  rawAccuracyM: number | null;
  fixSamples: number;
  hasLiveFix: boolean;
  isSimulating: boolean;
  isAutoPaused: boolean;
  elapsedS: number;
  movingS: number;
  distanceM: number;
  rawDistanceM: number;
  eleGainM: number;
  eleLossM: number;
  currentSpeedMs: number;
  currentPaceSecPerKm: number;
  avgPaceSecPerKm: number;
  rawTrack: GpsPoint[];
  filteredTrack: GpsPoint[];
  laps: number[];
  rejectedOutliers: number;
  stationaryFiltered: number;
}

const EMPTY_STATE: TrackerState = {
  status: 'idle',
  countdownValue: 3,
  permissionState: 'unknown',
  gpsStatus: 'searching',
  gpsError: null,
  currentPosition: null,
  rawAccuracyM: null,
  fixSamples: 0,
  hasLiveFix: false,
  isSimulating: false,
  isAutoPaused: false,
  elapsedS: 0,
  movingS: 0,
  distanceM: 0,
  rawDistanceM: 0,
  eleGainM: 0,
  eleLossM: 0,
  currentSpeedMs: 0,
  currentPaceSecPerKm: 0,
  avgPaceSecPerKm: 0,
  rawTrack: [],
  filteredTrack: [],
  laps: [],
  rejectedOutliers: 0,
  stationaryFiltered: 0,
};

function classifyAccuracy(accuracy: number): TrackerState['gpsStatus'] {
  if (!Number.isFinite(accuracy) || accuracy <= 0) return 'searching';
  if (accuracy <= 7) return 'excellent';
  if (accuracy <= 16) return 'good';
  return 'weak';
}

async function triggerHaptic(enabled: boolean): Promise<void> {
  if (!enabled) return;
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } else if ('vibrate' in navigator) {
      navigator.vibrate(35);
    }
  } catch {
    // ignore
  }
}

export function useTracker(filterConfig: FilterConfig, countdownEnabled: boolean, voiceHaptics: boolean) {
  const [state, setState] = useState<TrackerState>(() => {
    const last = loadLastKnownPosition();
    return last ? { ...EMPTY_STATE, currentPosition: last } : EMPTY_STATE;
  });

  const kalmanRef = useRef(new GpsKalmanFilter(filterConfig.kalmanProcessNoise));
  const eleRef = useRef(new ElevationSmoother(filterConfig.eleHysteresisM));
  const rawTrackRef = useRef<GpsPoint[]>([]);
  const filteredTrackRef = useRef<GpsPoint[]>([]);
  const lapsRef = useRef<number[]>([]);
  const lastAcceptedRawRef = useRef<GpsPoint | null>(null);
  const lastSpeedRef = useRef(0);
  const rejectedRef = useRef(0);
  const stationaryRef = useRef(0);
  const startTimeRef = useRef<number | null>(null);
  const statusRef = useRef<TrackerStatus>('idle');
  const movingSRef = useRef(0);
  const elapsedSRef = useRef(0);
  const isAutoPausedRef = useRef(false);
  const isSimulatingRef = useRef(false);
  const watchIdRef = useRef<string | number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const simPointsRef = useRef<GpsPoint[]>([]);
  const simIdxRef = useRef(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const configRef = useRef(filterConfig);
  const bestIdleFixRef = useRef<GpsPoint | null>(null);
  const idleSamplesRef = useRef(0);

  useEffect(() => {
    configRef.current = filterConfig;
  }, [filterConfig]);

  useEffect(() => {
    statusRef.current = state.status;
  }, [state.status]);

  const requestWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator && !wakeLockRef.current) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch {
      // ignore unsupported wake lock
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    try {
      wakeLockRef.current?.release();
      wakeLockRef.current = null;
    } catch {
      // ignore
    }
  }, []);

  const ingestPoint = useCallback((rawPt: GpsPoint) => {
    const cfg = configRef.current;
    const acc = Number.isFinite(rawPt.accuracy) && rawPt.accuracy > 0 ? rawPt.accuracy : 12;

    if (statusRef.current !== 'recording') {
      idleSamplesRef.current += 1;
      const incoming: GpsPoint = { ...rawPt, accuracy: acc };
      const prevBest = bestIdleFixRef.current;

      // Smart best-fix selection so a coarse Wi-Fi/cell fix NEVER overwrites a sharp GPS fix:
      // Accept incoming if:
      //  - no previous live fix exists
      //  - incoming has better (or within 20%) accuracy
      //  - previous fix is stale (> 12s old) and incoming is decent (<= 35m)
      //  - user actually moved beyond the combined uncertainty radius (prevBest.acc + acc)
      let useIncoming = false;
      if (!prevBest) {
        useIncoming = true;
      } else {
        const ageSec = (incoming.time - prevBest.time) / 1000;
        const distM = haversineDistanceM(prevBest, incoming);
        if (acc <= prevBest.accuracy * 1.15) {
          useIncoming = true;
        } else if (ageSec > 12 && acc <= 35) {
          useIncoming = true;
        } else if (distM > Math.max(25, prevBest.accuracy + acc) && acc <= 45) {
          useIncoming = true;
        }
      }

      if (!useIncoming && prevBest) {
        return;
      }

      // Apply light inverse-variance weighting when standing near the same spot so the dot stops jumping
      let chosen = incoming;
      if (prevBest && !isSimulatingRef.current) {
        const distM = haversineDistanceM(prevBest, incoming);
        const ageSec = (incoming.time - prevBest.time) / 1000;
        if (distM < Math.max(20, incoming.accuracy * 1.2) && ageSec < 15 && prevBest.accuracy < 60 && incoming.accuracy < 60) {
          const wPrev = 1 / Math.max(4, prevBest.accuracy * prevBest.accuracy);
          const wNew = 1 / Math.max(4, incoming.accuracy * incoming.accuracy);
          const wSum = wPrev + wNew;
          chosen = {
            ...incoming,
            lat: (prevBest.lat * wPrev + incoming.lat * wNew) / wSum,
            lon: (prevBest.lon * wPrev + incoming.lon * wNew) / wSum,
            ele: (prevBest.ele * wPrev + incoming.ele * wNew) / wSum,
            accuracy: Math.min(incoming.accuracy, Number((1 / Math.sqrt(wSum) * 1.15).toFixed(1))),
          };
        }
      }

      bestIdleFixRef.current = chosen;
      // Only persist reasonably accurate positions (< 80m) so we never re-open on a wild IP location
      if (!isSimulatingRef.current && acc <= 80) saveLastKnownPosition(chosen);

      setState((prev) => ({
        ...prev,
        currentPosition: chosen,
        rawAccuracyM: Number(acc.toFixed(1)),
        fixSamples: idleSamplesRef.current,
        hasLiveFix: true,
        permissionState: 'granted',
        gpsStatus: classifyAccuracy(chosen.accuracy),
        gpsError: null,
      }));
      return;
    }

    let tagged: GpsPoint = { ...rawPt, accuracy: acc, isOutlier: false };

    if (cfg.preset !== 'raw') {
      // 1) Accuracy gate
      if (acc > cfg.maxAccuracyM && !(filteredTrackRef.current.length === 0 && acc <= 65)) {
        rejectedRef.current++;
        tagged = { ...tagged, isOutlier: true, outlierReason: 'accuracy' };
        rawTrackRef.current.push(tagged);
        setState((prev) => ({
          ...prev,
          gpsStatus: classifyAccuracy(acc),
          rejectedOutliers: rejectedRef.current,
          rawTrack: [...rawTrackRef.current],
        }));
        return;
      }

      // 2) Speed / acceleration gate
      if (lastAcceptedRawRef.current) {
        const dt = Math.max(0.1, (rawPt.time - lastAcceptedRawRef.current.time) / 1000);
        const jumpM = haversineDistanceM(lastAcceptedRawRef.current, rawPt);
        const instSpeed = jumpM / dt;
        if (instSpeed > cfg.maxSpeedMs) {
          rejectedRef.current++;
          tagged = { ...tagged, isOutlier: true, outlierReason: 'speed' };
          rawTrackRef.current.push(tagged);
          setState((prev) => ({
            ...prev,
            gpsStatus: classifyAccuracy(acc),
            rejectedOutliers: rejectedRef.current,
            rawTrack: [...rawTrackRef.current],
          }));
          return;
        }
        const accel = Math.abs(instSpeed - lastSpeedRef.current) / dt;
        if (dt < 4 && accel > 6.5 && jumpM > 14) {
          rejectedRef.current++;
          tagged = { ...tagged, isOutlier: true, outlierReason: 'accel' };
          rawTrackRef.current.push(tagged);
          setState((prev) => ({
            ...prev,
            gpsStatus: classifyAccuracy(acc),
            rejectedOutliers: rejectedRef.current,
            rawTrack: [...rawTrackRef.current],
          }));
          return;
        }
        lastSpeedRef.current = instSpeed;
      }
    }

    // 3) Kalman smooth & elevation hysteresis
    const smoothed = kalmanRef.current.process({ ...rawPt, accuracy: acc });
    const smoothEle = eleRef.current.push(rawPt.ele);
    const prevFiltered = filteredTrackRef.current[filteredTrackRef.current.length - 1];

    // Auto-pause detection based on smoothed speed
    const isSlow = cfg.autoPause && filteredTrackRef.current.length > 5 && smoothed.speed < cfg.autoPauseSpeedMs;
    isAutoPausedRef.current = isSlow;

    // 4) Stationary drift suppression
    if (cfg.preset !== 'raw' && prevFiltered) {
      const movedM = haversineDistanceM(prevFiltered, smoothed);
      const effectiveMin = Math.min(8, Math.max(cfg.minMoveM, acc * 0.16));
      if (movedM < effectiveMin) {
        stationaryRef.current++;
        tagged = { ...tagged, isOutlier: true, outlierReason: 'stationary' };
        rawTrackRef.current.push(tagged);
        setState((prev) => ({
          ...prev,
          gpsStatus: classifyAccuracy(acc),
          isAutoPaused: isSlow,
          currentSpeedMs: isSlow ? 0 : prev.currentSpeedMs,
          currentPaceSecPerKm: isSlow ? 0 : prev.currentPaceSecPerKm,
          stationaryFiltered: stationaryRef.current,
          rawTrack: [...rawTrackRef.current],
        }));
        return;
      }
    }

    const heading = prevFiltered ? bearingDeg(prevFiltered, smoothed) : rawPt.heading ?? 0;
    const accepted: GpsPoint = {
      lat: smoothed.lat,
      lon: smoothed.lon,
      ele: Number(smoothEle.toFixed(1)),
      time: rawPt.time,
      accuracy: Math.max(1.5, Number((acc * 0.62).toFixed(1))),
      speed: Number(smoothed.speed.toFixed(2)),
      heading: Math.round(heading),
    };

    rawTrackRef.current.push(tagged);
    filteredTrackRef.current.push(accepted);
    lastAcceptedRawRef.current = rawPt;

    const distM = totalTrackDistanceM(filteredTrackRef.current);
    const rawDistM = totalTrackDistanceM(rawTrackRef.current);

    // Robust median-smoothed speed fused with Kalman/Doppler speed
    const curSpeedMs = isSlow ? 0 : estimateRollingSpeedMs(filteredTrackRef.current, 6);
    const curPace = isSlow ? 0 : speedMsToPaceSecPerKm(curSpeedMs);
    const movingTimeS = isSimulatingRef.current
      ? Math.max(
          1,
          (filteredTrackRef.current[filteredTrackRef.current.length - 1].time -
            filteredTrackRef.current[0].time) /
            1000
        )
      : movingSRef.current;
    const avgPace = distM >= 25 && movingTimeS > 0 ? movingTimeS / (distM / 1000) : 0;

    setState((prev) => ({
      ...prev,
      currentPosition: accepted,
      rawAccuracyM: Number(acc.toFixed(1)),
      gpsStatus: classifyAccuracy(acc),
      gpsError: null,
      isAutoPaused: isSlow,
      distanceM: distM,
      rawDistanceM: rawDistM,
      eleGainM: Math.round(eleRef.current.gainM),
      eleLossM: Math.round(eleRef.current.lossM),
      currentSpeedMs: Number(curSpeedMs.toFixed(2)),
      currentPaceSecPerKm: curPace,
      avgPaceSecPerKm: avgPace,
      rawTrack: [...rawTrackRef.current],
      filteredTrack: [...filteredTrackRef.current],
    }));
  }, []);

  const startLiveWatch = useCallback(async () => {
    if (watchIdRef.current !== null) return;
    try {
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.requestPermissions();
        const granted = perm.location === 'granted' || perm.coarseLocation === 'granted';
        if (!granted) {
          setState((prev) => ({
            ...prev,
            permissionState: 'denied',
            gpsStatus: 'error',
            gpsError: 'Location permission denied. Enable GPS in Android Settings.',
          }));
          return;
        }
        setState((prev) => ({ ...prev, permissionState: 'granted', gpsError: null }));
        const id = await Geolocation.watchPosition(
          { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 },
          (pos, err) => {
            if (isSimulatingRef.current) return;
            if (err || !pos) {
              setState((prev) => ({ ...prev, gpsStatus: 'error', gpsError: err?.message || 'GPS signal lost' }));
              return;
            }
            ingestPoint({
              lat: pos.coords.latitude,
              lon: pos.coords.longitude,
              ele: pos.coords.altitude ?? 0,
              time: pos.timestamp || Date.now(),
              accuracy: pos.coords.accuracy ?? 12,
              speed: pos.coords.speed ?? undefined,
              heading: pos.coords.heading ?? undefined,
            });
          }
        );
        watchIdRef.current = id;
      } else if ('geolocation' in navigator) {
        const id = navigator.geolocation.watchPosition(
          (pos) => {
            if (isSimulatingRef.current) return;
            ingestPoint({
              lat: pos.coords.latitude,
              lon: pos.coords.longitude,
              ele: pos.coords.altitude ?? 0,
              time: pos.timestamp || Date.now(),
              accuracy: pos.coords.accuracy ?? 12,
              speed: pos.coords.speed ?? undefined,
              heading: pos.coords.heading ?? undefined,
            });
          },
          (err) => {
            if (isSimulatingRef.current) return;
            setState((prev) => ({
              ...prev,
              permissionState: err.code === 1 ? 'denied' : prev.permissionState,
              gpsStatus: 'error',
              gpsError:
                err.code === 1
                  ? 'Location blocked by browser. Allow location to see your live map.'
                  : 'Waiting for GPS fix… move outdoors or try Demo mode.',
            }));
          },
          { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
        );
        watchIdRef.current = id;
      } else {
        setState((prev) => ({
          ...prev,
          permissionState: 'denied',
          gpsStatus: 'error',
          gpsError: 'Geolocation not supported in this browser.',
        }));
      }
    } catch (err) {
      setState((prev) => ({
        ...prev,
        gpsStatus: 'error',
        gpsError: err instanceof Error ? err.message : 'Unable to start GPS.',
      }));
    }
  }, [ingestPoint]);

  const requestLocation = useCallback(async (forceReset = false) => {
    if (forceReset) {
      bestIdleFixRef.current = null;
      idleSamplesRef.current = 0;
    }
    setState((prev) => ({ ...prev, gpsStatus: 'searching', gpsError: null }));
    if (Capacitor.isNativePlatform()) {
      if (forceReset && watchIdRef.current !== null) {
        await Geolocation.clearWatch({ id: String(watchIdRef.current) }).catch(() => {});
        watchIdRef.current = null;
      }
      await startLiveWatch();
      return;
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          ingestPoint({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            ele: pos.coords.altitude ?? 0,
            time: pos.timestamp || Date.now(),
            accuracy: pos.coords.accuracy ?? 12,
            speed: pos.coords.speed ?? undefined,
            heading: pos.coords.heading ?? undefined,
          });
          void startLiveWatch();
        },
        (err) => {
          setState((prev) => ({
            ...prev,
            permissionState: err.code === 1 ? 'denied' : 'prompt',
            gpsStatus: 'error',
            gpsError:
              err.code === 1
                ? 'Location permission denied. Enable it in browser/site settings.'
                : err.message,
          }));
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
      );
    }
  }, [ingestPoint, startLiveWatch]);

  // Check permission status & start watching GPS immediately
  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!Capacitor.isNativePlatform() && 'permissions' in navigator) {
        try {
          const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          if (active) {
            setState((prev) => ({ ...prev, permissionState: status.state as LocationPermissionState }));
            status.onchange = () => {
              if (active) {
                setState((prev) => ({ ...prev, permissionState: status.state as LocationPermissionState }));
                if (status.state === 'granted') void startLiveWatch();
              }
            };
          }
        } catch {
          // ignore unsupported Permissions API
        }
      }
      if (active) await startLiveWatch();
    };
    void init();

    return () => {
      active = false;
      if (watchIdRef.current !== null) {
        if (Capacitor.isNativePlatform()) {
          Geolocation.clearWatch({ id: String(watchIdRef.current) }).catch(() => {});
        } else if ('geolocation' in navigator) {
          navigator.geolocation.clearWatch(Number(watchIdRef.current));
        }
        watchIdRef.current = null;
      }
    };
  }, [startLiveWatch]);

  // Moving/elapsed timer (only increments wall clock for live GPS runs; simulation syncs its own clock!)
  useEffect(() => {
    if (state.status !== 'recording' && state.status !== 'paused') return;
    if (state.isSimulating) return;
    const timer = window.setInterval(() => {
      elapsedSRef.current += 1;
      if (state.status === 'recording' && !isAutoPausedRef.current) {
        movingSRef.current += 1;
      }
      const decayedSpeed =
        state.status === 'recording' && !isAutoPausedRef.current
          ? estimateRollingSpeedMs(filteredTrackRef.current, 6, Date.now(), 8)
          : 0;
      const decayedPace = speedMsToPaceSecPerKm(decayedSpeed);

      setState((prev) => {
        const avgPace = prev.distanceM >= 25 && movingSRef.current > 0
          ? movingSRef.current / (prev.distanceM / 1000)
          : 0;
        return {
          ...prev,
          elapsedS: elapsedSRef.current,
          movingS: movingSRef.current,
          currentSpeedMs: Number(decayedSpeed.toFixed(2)),
          currentPaceSecPerKm: decayedPace,
          avgPaceSecPerKm: avgPace,
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.status, state.isSimulating]);

  // Simulation loop when active — advances simulated clock identically to emitted point timestamps
  useEffect(() => {
    if (!state.isSimulating || state.status !== 'recording') {
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      return;
    }

    simTimerRef.current = window.setInterval(() => {
      const pts = simPointsRef.current;
      const idx = simIdxRef.current;
      if (idx >= pts.length) {
        simIdxRef.current = 0;
        return;
      }
      const p = pts[idx];
      simIdxRef.current++;
      // Keep simulated elapsed/moving time strictly aligned with the simulated GPS timestamp delta
      const simSec = idx === 0 ? 0 : Math.round((p.time - pts[0].time) / 1000);
      elapsedSRef.current = simSec;
      movingSRef.current = simSec;

      ingestPoint({
        ...p,
        time: startTimeRef.current
          ? startTimeRef.current + simSec * 1000
          : p.time,
      });

      setState((prev) => ({
        ...prev,
        elapsedS: simSec,
        movingS: simSec,
      }));
    }, 450);

    return () => {
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
    };
  }, [state.isSimulating, state.status, ingestPoint]);

  const resetBuffers = useCallback(() => {
    kalmanRef.current.reset(configRef.current.kalmanProcessNoise);
    eleRef.current.reset(configRef.current.eleHysteresisM);
    rawTrackRef.current = [];
    filteredTrackRef.current = [];
    lapsRef.current = [];
    lastAcceptedRawRef.current = null;
    lastSpeedRef.current = 0;
    rejectedRef.current = 0;
    stationaryRef.current = 0;
    movingSRef.current = 0;
    elapsedSRef.current = 0;
    isAutoPausedRef.current = false;
    startTimeRef.current = Date.now();
  }, []);

  const beginRecordingInternal = useCallback((simulate: boolean) => {
    resetBuffers();
    isSimulatingRef.current = simulate;
    if (simulate) {
      const tpl = LIVE_SIM_TEMPLATES[Math.floor(Math.random() * LIVE_SIM_TEMPLATES.length)];
      simPointsRef.current = generateSimulatedTrack(
        { ...tpl, seed: Math.floor(Math.random() * 10000) + 1 },
        Date.now()
      );
      simIdxRef.current = 0;
    }
    requestWakeLock();
    triggerHaptic(voiceHaptics);
    setState((prev) => ({
      ...EMPTY_STATE,
      status: 'recording',
      gpsStatus: simulate ? 'excellent' : prev.gpsStatus,
      currentPosition: simulate ? simPointsRef.current[0] : prev.currentPosition,
      isSimulating: simulate,
    }));
  }, [resetBuffers, requestWakeLock, voiceHaptics]);

  const startRun = useCallback((simulate = false) => {
    if (!countdownEnabled) {
      beginRecordingInternal(simulate);
      return;
    }
    setState((prev) => ({ ...prev, status: 'countdown', countdownValue: 3, isSimulating: simulate }));
    let count = 3;
    const interval = window.setInterval(() => {
      count--;
      if (count <= 0) {
        window.clearInterval(interval);
        beginRecordingInternal(simulate);
      } else {
        triggerHaptic(voiceHaptics);
        setState((prev) => ({ ...prev, countdownValue: count }));
      }
    }, 750);
  }, [countdownEnabled, beginRecordingInternal, voiceHaptics]);

  const pauseRun = useCallback(() => {
    triggerHaptic(voiceHaptics);
    setState((prev) => ({ ...prev, status: 'paused' }));
  }, [voiceHaptics]);

  const resumeRun = useCallback(() => {
    triggerHaptic(voiceHaptics);
    setState((prev) => ({ ...prev, status: 'recording' }));
  }, [voiceHaptics]);

  const addLap = useCallback(() => {
    if (filteredTrackRef.current.length === 0) return;
    triggerHaptic(voiceHaptics);
    lapsRef.current.push(filteredTrackRef.current.length - 1);
    setState((prev) => ({ ...prev, laps: [...lapsRef.current] }));
  }, [voiceHaptics]);

  const finishRun = useCallback((customName?: string): RunRecord | null => {
    isSimulatingRef.current = false;
    releaseWakeLock();
    const filtered = [...filteredTrackRef.current];
    const raw = [...rawTrackRef.current];
    if (filtered.length < 2) {
      setState((prev) => ({ ...EMPTY_STATE, currentPosition: prev.currentPosition, gpsStatus: prev.gpsStatus }));
      return null;
    }

    const distanceM = totalTrackDistanceM(filtered);
    const rawDistanceM = totalTrackDistanceM(raw);
    const driftRemovedM = Math.max(0, rawDistanceM - distanceM);
    const accSum = raw.reduce((s, p) => s + (p.accuracy || 10), 0);
    const bestAcc = raw.reduce((m, p) => Math.min(m, p.accuracy || 10), 99);
    const avgAcc = raw.length ? accSum / raw.length : 0;
    const outlierRatio = raw.length ? rejectedRef.current / raw.length : 0;
    const confidenceScore = Math.round(
      Math.max(25, Math.min(99, 100 - Math.min(45, Math.max(0, (avgAcc - 4) * 1.9)) - Math.min(25, outlierRatio * 60)))
    );

    const accuracyStats: GpsAccuracyStats = {
      rawPoints: raw.length,
      acceptedPoints: filtered.length,
      rejectedOutliers: rejectedRef.current,
      stationaryFiltered: stationaryRef.current,
      rawDistanceM,
      filteredDistanceM: distanceM,
      driftRemovedM,
      driftRemovedPct: rawDistanceM > 0 ? Math.min(99, (driftRemovedM / rawDistanceM) * 100) : 0,
      avgAccuracyM: Number(avgAcc.toFixed(1)),
      bestAccuracyM: Number(bestAcc.toFixed(1)),
      confidenceScore,
    };

    const durationS = Math.max(1, movingSRef.current || elapsedSRef.current);
    const avgPace = distanceM > 0 ? durationS / (distanceM / 1000) : 0;
    const splits = calculateSplits(filtered, 1000);
    const bestPace = splits.reduce(
      (min, s) => (s.paceSecPerKm > 0 && s.paceSecPerKm < min ? s.paceSecPerKm : min),
      avgPace
    );

    const hour = new Date().getHours();
    const tod = hour < 11 ? 'Morning' : hour < 16 ? 'Midday' : hour < 20 ? 'Evening' : 'Night';
    const record: RunRecord = {
      id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: customName?.trim() || `${tod} Solo Run`,
      createdAt: startTimeRef.current || Date.now(),
      durationS,
      elapsedS: Math.max(durationS, elapsedSRef.current),
      distanceM,
      rawDistanceM,
      eleGainM: Math.round(eleRef.current.gainM),
      eleLossM: Math.round(eleRef.current.lossM),
      avgPaceSecPerKm: avgPace,
      bestPaceSecPerKm: bestPace,
      calories: Math.round((distanceM / 1000) * 63),
      rawTrack: raw,
      filteredTrack: filtered,
      laps: [...lapsRef.current],
      splits,
      accuracyStats,
      source: state.isSimulating ? 'simulated' : 'live',
      presetUsed: configRef.current.preset,
    };

    triggerHaptic(voiceHaptics);
    setState((prev) => ({
      ...EMPTY_STATE,
      currentPosition: prev.currentPosition,
      gpsStatus: prev.gpsStatus,
    }));
    return record;
  }, [releaseWakeLock, state.isSimulating, voiceHaptics]);

  const discardRun = useCallback(() => {
    isSimulatingRef.current = false;
    releaseWakeLock();
    setState((prev) => ({
      ...EMPTY_STATE,
      currentPosition: prev.currentPosition,
      gpsStatus: prev.gpsStatus,
    }));
  }, [releaseWakeLock]);

  return {
    state,
    requestLocation,
    startRun,
    pauseRun,
    resumeRun,
    addLap,
    finishRun,
    discardRun,
  };
}

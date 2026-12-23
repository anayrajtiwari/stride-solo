import type { UnitSystem } from '../types';

export const KM_TO_MI = 0.621371192;
export const M_TO_FT = 3.2808399;

export function formatDistance(meters: number, units: UnitSystem = 'metric', decimals = 2): string {
  if (!Number.isFinite(meters) || meters < 0) return '0.00';
  if (units === 'imperial') {
    return ((meters / 1000) * KM_TO_MI).toFixed(decimals);
  }
  return (meters / 1000).toFixed(decimals);
}

export function distanceUnitLabel(units: UnitSystem): string {
  return units === 'imperial' ? 'mi' : 'km';
}

export function formatElevation(meters: number, units: UnitSystem = 'metric'): string {
  if (!Number.isFinite(meters)) return '0';
  if (units === 'imperial') {
    return Math.round(meters * M_TO_FT).toLocaleString();
  }
  return Math.round(meters).toLocaleString();
}

export function elevationUnitLabel(units: UnitSystem): string {
  return units === 'imperial' ? 'ft' : 'm';
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatSpeed(speedMs: number, units: UnitSystem = 'metric'): string {
  if (!Number.isFinite(speedMs) || speedMs < 0.15) return '0.0';
  const scaled = units === 'imperial' ? speedMs * 2.23693629 : speedMs * 3.6;
  return Math.min(60, scaled).toFixed(1);
}

export function speedUnitLabel(units: UnitSystem): string {
  return units === 'imperial' ? 'mph' : 'km/h';
}

export function formatPace(secPerKm: number, units: UnitSystem = 'metric'): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '--:--';
  const scaled = units === 'imperial' ? secPerKm / KM_TO_MI : secPerKm;
  const totalSec = Math.round(scaled);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function paceUnitLabel(units: UnitSystem): string {
  return units === 'imperial' ? '/mi' : '/km';
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDate(epochMs: number): string {
  const diff = Date.now() - epochMs;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(epochMs).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(epochMs).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

export function paceToColor(secPerKm: number): string {
  // Fast (<= 240 s/km = 4:00) emerald -> cyan -> amber -> orange -> red (slow >= 480 s/km = 8:00)
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '#ff5a1f';
  const clamped = Math.max(220, Math.min(500, secPerKm));
  const t = (clamped - 220) / (500 - 220);
  if (t < 0.25) return '#22c55e';
  if (t < 0.5) return '#38bdf8';
  if (t < 0.72) return '#f59e0b';
  if (t < 0.88) return '#ff5a1f';
  return '#ef4444';
}

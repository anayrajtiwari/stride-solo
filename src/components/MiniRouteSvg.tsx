import { useMemo } from 'react';
import type { GpsPoint } from '../types';

interface MiniRouteSvgProps {
  points: GpsPoint[];
  className?: string;
}

export function MiniRouteSvg({ points, className = 'w-24 h-24' }: MiniRouteSvgProps) {
  const pathData = useMemo(() => {
    if (points.length < 2) return null;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    for (const p of points) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }
    const latSpan = Math.max(0.0002, maxLat - minLat);
    const lonSpan = Math.max(0.0002, maxLon - minLon);
    const pad = 12;
    const size = 100 - pad * 2;
    const scale = size / Math.max(latSpan, lonSpan);
    const offsetX = pad + (size - lonSpan * scale) / 2;
    const offsetY = pad + (size - latSpan * scale) / 2;

    const step = Math.max(1, Math.floor(points.length / 80));
    const sampled: string[] = [];
    let startPt = [0, 0];
    let endPt = [0, 0];

    for (let i = 0; i < points.length; i += step) {
      const p = points[i];
      const x = offsetX + (p.lon - minLon) * scale;
      const y = 100 - (offsetY + (p.lat - minLat) * scale);
      if (i === 0) {
        startPt = [x, y];
        sampled.push(`M ${x.toFixed(1)} ${y.toFixed(1)}`);
      } else {
        sampled.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      endPt = [x, y];
    }

    return { d: sampled.join(' '), startPt, endPt };
  }, [points]);

  if (!pathData) {
    return (
      <div className={`${className} rounded-2xl bg-[var(--card-elevated)] border border-[var(--border)] flex items-center justify-center text-[10px] font-mono-num text-[var(--muted-foreground)]`}>
        NO GPS
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} rounded-2xl bg-[#07090c] border border-[var(--border-strong)] shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="miniRouteGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00e58f" />
          <stop offset="52%" stopColor="#ff4500" />
          <stop offset="100%" stopColor="#c8ff00" />
        </linearGradient>
      </defs>
      {/* Subtle topographic contour rings */}
      <ellipse cx="52" cy="52" rx="44" ry="30" fill="none" stroke="rgba(243,240,232,0.05)" strokeWidth="0.7" transform="rotate(-18 52 52)" />
      <ellipse cx="52" cy="52" rx="31" ry="20" fill="none" stroke="rgba(243,240,232,0.06)" strokeWidth="0.7" transform="rotate(-18 52 52)" />
      <ellipse cx="52" cy="52" rx="18" ry="11" fill="none" stroke="rgba(243,240,232,0.07)" strokeWidth="0.7" transform="rotate(-18 52 52)" />
      {/* Route glow + crisp core */}
      <path
        d={pathData.d}
        fill="none"
        stroke="rgba(255,69,0,0.3)"
        strokeWidth="9.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={pathData.d}
        fill="none"
        stroke="url(#miniRouteGrad2)"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={pathData.startPt[0]} cy={pathData.startPt[1]} r="3.6" fill="#00e58f" stroke="#07090c" strokeWidth="1.4" />
      <circle cx={pathData.endPt[0]} cy={pathData.endPt[1]} r="4" fill="#ff4500" stroke="#f3f0e8" strokeWidth="1.5" />
    </svg>
  );
}

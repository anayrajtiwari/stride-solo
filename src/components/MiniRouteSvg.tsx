import { useMemo } from 'react';
import type { GpsPoint } from '../types';
import { simplifyTrack } from '../lib/gps-filter';

interface MiniRouteSvgProps {
  points: GpsPoint[];
  className?: string;
}

export function MiniRouteSvg({ points, className = 'w-24 h-24' }: MiniRouteSvgProps) {
  const pathData = useMemo(() => {
    if (points.length < 2) return null;
    const pts = simplifyTrack(points, 4);
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    for (const p of pts) {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lon < minLon) minLon = p.lon;
      if (p.lon > maxLon) maxLon = p.lon;
    }
    const latSpan = Math.max(0.0002, maxLat - minLat);
    const lonSpan = Math.max(0.0002, maxLon - minLon);
    const pad = 14;
    const size = 100 - pad * 2;
    const scale = size / Math.max(latSpan, lonSpan);
    const offsetX = pad + (size - lonSpan * scale) / 2;
    const offsetY = pad + (size - latSpan * scale) / 2;

    const d = pts
      .map((p, i) => {
        const x = offsetX + (p.lon - minLon) * scale;
        const y = 100 - (offsetY + (p.lat - minLat) * scale);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

    const first = pts[0];
    const last = pts[pts.length - 1];
    return {
      d,
      startPt: [offsetX + (first.lon - minLon) * scale, 100 - (offsetY + (first.lat - minLat) * scale)],
      endPt: [offsetX + (last.lon - minLon) * scale, 100 - (offsetY + (last.lat - minLat) * scale)],
    };
  }, [points]);

  if (!pathData) {
    return (
      <div className={`${className} rounded-2xl bg-[var(--card-elevated)] border border-[var(--border)] flex items-center justify-center text-[11px] text-[var(--muted-foreground)]`}>
        No route
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} rounded-2xl bg-[#0d0f13] border border-[var(--border)] shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="strideMiniGrad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#f4f4f2" />
          <stop offset="100%" stopColor="#f24b1d" />
        </linearGradient>
      </defs>
      <path
        d={pathData.d}
        fill="none"
        stroke="rgba(242,75,29,0.22)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={pathData.d}
        fill="none"
        stroke="url(#strideMiniGrad)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={pathData.startPt[0]} cy={pathData.startPt[1]} r="2.8" fill="#f4f4f2" />
      <circle cx={pathData.endPt[0]} cy={pathData.endPt[1]} r="3.2" fill="#f24b1d" />
    </svg>
  );
}

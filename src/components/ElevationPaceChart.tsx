import { useMemo } from 'react';
import type { GpsPoint, UnitSystem } from '../types';
import { elevationUnitLabel, formatElevation, formatPace, paceUnitLabel } from '../lib/format';
import { haversineDistanceM } from '../lib/gps-filter';

interface ElevationPaceChartProps {
  track: GpsPoint[];
  activeIndex: number | null;
  units: UnitSystem;
  onScrub?: (index: number) => void;
}

export function ElevationPaceChart({
  track,
  activeIndex,
  units,
  onScrub,
}: ElevationPaceChartProps) {
  const chart = useMemo(() => {
    if (track.length < 3) return null;
    const width = 600;
    const height = 148;
    const padX = 8;
    const padTop = 18;
    const padBottom = 18;

    const eles = track.map((p) => p.ele);
    const minEle = Math.min(...eles);
    const maxEle = Math.max(...eles);
    const eleSpan = Math.max(8, maxEle - minEle);

    const paces: number[] = [];
    for (let i = 0; i < track.length; i++) {
      // Sum actual arc-length along window instead of straight-line chord distance
      const lo = Math.max(0, i - 3);
      const hi = Math.min(track.length - 1, i + 3);
      let arcD = 0;
      for (let j = lo + 1; j <= hi; j++) {
        arcD += haversineDistanceM(track[j - 1], track[j]);
      }
      const dt = Math.max(0.5, (track[hi].time - track[lo].time) / 1000);
      const p = arcD > 4 ? dt / (arcD / 1000) : 320;
      paces.push(Math.max(150, Math.min(720, p)));
    }
    const minPace = Math.min(...paces);
    const maxPace = Math.max(...paces);
    const paceSpan = Math.max(40, maxPace - minPace);

    const xAt = (i: number) => padX + (i / (track.length - 1)) * (width - padX * 2);
    const eleY = (e: number) => height - padBottom - ((e - minEle) / eleSpan) * (height - padTop - padBottom);
    const paceY = (p: number) => padTop + ((p - minPace) / paceSpan) * (height - padTop - padBottom);

    const elePath = track
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${eleY(p.ele).toFixed(1)}`)
      .join(' ');
    const eleArea = `${elePath} L ${xAt(track.length - 1).toFixed(1)} ${height - padBottom} L ${xAt(0).toFixed(1)} ${height - padBottom} Z`;
    const pacePath = paces
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${paceY(p).toFixed(1)}`)
      .join(' ');

    return { width, height, padBottom, elePath, eleArea, pacePath, xAt, eleY, minEle, maxEle, paces };
  }, [track]);

  if (!chart) return null;

  const cursorIdx = activeIndex !== null ? Math.max(0, Math.min(track.length - 1, activeIndex)) : null;
  const cursorX = cursorIdx !== null ? chart.xAt(cursorIdx) : null;

  const handlePointer = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onScrub) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onScrub(Math.round(ratio * (track.length - 1)));
  };

  return (
    <div className="rounded-2xl instrument-card p-4">
      <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-wider mb-2">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-[var(--muted-foreground)]">
            <span className="w-2.5 h-2 rounded-sm bg-[var(--emerald)]/55" />
            Elev ({elevationUnitLabel(units)})
          </span>
          <span className="flex items-center gap-1.5 text-[var(--muted-foreground)]">
            <span className="w-2.5 h-0.5 rounded bg-[var(--primary)]" />
            Pace ({paceUnitLabel(units)})
          </span>
        </div>
        {cursorIdx !== null ? (
          <div className="text-[var(--foreground)] font-bold">
            {formatElevation(track[cursorIdx].ele, units)}{elevationUnitLabel(units)} ·{' '}
            <span className="text-[var(--primary)]">{formatPace(chart.paces[cursorIdx], units)}</span>
          </div>
        ) : (
          <span className="text-[var(--muted-foreground)]">
            {formatElevation(chart.minEle, units)}–{formatElevation(chart.maxEle, units)}{elevationUnitLabel(units)}
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        className="w-full h-32 touch-none cursor-crosshair select-none"
        onPointerDown={handlePointer}
        onPointerMove={(e) => {
          if (e.buttons === 1) handlePointer(e);
        }}
      >
        <defs>
          <linearGradient id="eleFillEmerald" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00e58f" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#00e58f" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1="8"
            y1={chart.height * f}
            x2={chart.width - 8}
            y2={chart.height * f}
            stroke="rgba(243,240,232,0.06)"
            strokeDasharray="2 4"
          />
        ))}
        <path d={chart.eleArea} fill="url(#eleFillEmerald)" />
        <path d={chart.elePath} fill="none" stroke="#00e58f" strokeWidth="1.8" strokeLinejoin="round" />
        <path d={chart.pacePath} fill="none" stroke="#ff4500" strokeWidth="2.1" strokeLinejoin="round" />

        {cursorX !== null && cursorIdx !== null && (
          <g>
            <line
              x1={cursorX}
              y1={8}
              x2={cursorX}
              y2={chart.height - chart.padBottom}
              stroke="#f3f0e8"
              strokeWidth="1.3"
              strokeDasharray="3 3"
              opacity="0.7"
            />
            <circle
              cx={cursorX}
              cy={chart.eleY(track[cursorIdx].ele)}
              r="4.5"
              fill="#00e58f"
              stroke="#050608"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

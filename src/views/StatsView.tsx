import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Flame, Trophy } from 'lucide-react';
import type { AppSettings, RunRecord } from '../types';
import { computePersonalRecords } from '../lib/gps-filter';
import {
  distanceUnitLabel,
  elevationUnitLabel,
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
  paceUnitLabel,
} from '../lib/format';

interface StatsViewProps {
  runs: RunRecord[];
  settings: AppSettings;
}

export function StatsView({ runs, settings }: StatsViewProps) {
  const prs = useMemo(() => computePersonalRecords(runs), [runs]);

  const totals = useMemo(() => {
    const distanceM = runs.reduce((s, r) => s + r.distanceM, 0);
    const durationS = runs.reduce((s, r) => s + r.durationS, 0);
    const eleGainM = runs.reduce((s, r) => s + r.eleGainM, 0);
    const calories = runs.reduce((s, r) => s + r.calories, 0);
    return { distanceM, durationS, eleGainM, calories };
  }, [runs]);

  const weeklyBars = useMemo(() => {
    const days: { label: string; distM: number; isToday: boolean }[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400_000);
      const next = d.getTime() + 86400_000;
      const distM = runs
        .filter((r) => r.createdAt >= d.getTime() && r.createdAt < next)
        .reduce((s, r) => s + r.distanceM, 0);
      days.push({
        label: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2),
        distM,
        isToday: i === 0,
      });
    }
    const max = Math.max(1000, ...days.map((d) => d.distM));
    const weekTotalM = days.reduce((s, d) => s + d.distM, 0);
    return { days, max, weekTotalM };
  }, [runs]);

  const streak = useMemo(() => {
    const realRuns = runs.filter((r) => r.distanceM > 0 || r.durationS > 0);
    if (realRuns.length === 0) return 0;
    const daySet = new Set(
      realRuns.map((r) => {
        const d = new Date(r.createdAt);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
      })
    );
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let cursor = today.getTime();
    if (!daySet.has(cursor)) cursor -= 86400_000;
    let count = 0;
    while (daySet.has(cursor)) {
      count++;
      cursor -= 86400_000;
    }
    return count;
  }, [runs]);

  return (
    <div className="h-full w-full scroll-area bg-[var(--background)] px-4 sm:px-6 pt-[max(22px,var(--safe-top))] pb-[calc(104px+var(--safe-bottom))] md:pb-12">
      <div className="max-w-2xl mx-auto flex flex-col gap-4">
        <header>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-none">
            Stats
          </h1>
          <p className="text-xs text-[var(--muted-foreground)] mt-1.5">
            All-time totals and personal bests
          </p>
        </header>

        {/* Hero Summary */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-[var(--card)] border border-[var(--border)] p-6"
        >
          <div className="text-xs text-[var(--muted-foreground)]">Total distance</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-display text-6xl sm:text-7xl font-bold tracking-tight leading-none">
              {formatDistance(totals.distanceM, settings.units, 1)}
            </span>
            <span className="text-lg text-[var(--muted-foreground)] font-medium">
              {distanceUnitLabel(settings.units)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-4 mt-6 pt-5 border-t border-[var(--border)]">
            <div>
              <div className="text-[11px] text-[var(--muted-foreground)]">Moving time</div>
              <div className="font-display text-xl sm:text-2xl font-semibold mt-0.5 tabular-nums">
                {formatDuration(totals.durationS)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--muted-foreground)]">Elevation</div>
              <div className="font-display text-xl sm:text-2xl font-semibold mt-0.5 tabular-nums">
                +{formatElevation(totals.eleGainM, settings.units)} {elevationUnitLabel(settings.units)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--muted-foreground)]">Streak</div>
              <div className="font-display text-xl sm:text-2xl font-semibold mt-0.5 flex items-center gap-1 tabular-nums">
                <Flame className="w-4 h-4 text-[var(--primary)]" />
                {streak}d
              </div>
            </div>
          </div>
        </motion.div>

        {/* Weekly Volume */}
        <div className="rounded-3xl bg-[var(--card)] border border-[var(--border)] p-6">
          <div className="flex items-baseline justify-between mb-6">
            <h2 className="text-sm font-semibold">Last 7 days</h2>
            <span className="text-sm font-medium text-[var(--muted-foreground)] tabular-nums">
              {formatDistance(weeklyBars.weekTotalM, settings.units, 1)} {distanceUnitLabel(settings.units)}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2.5 h-36 items-end">
            {weeklyBars.days.map((d) => {
              const pct = d.distM > 0 ? Math.max(12, Math.round((d.distM / weeklyBars.max) * 100)) : 5;
              return (
                <div key={d.label} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] text-[var(--muted-foreground)] tabular-nums h-3">
                    {d.distM > 0 ? formatDistance(d.distM, settings.units, 1) : ''}
                  </span>
                  <motion.div
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                    style={{ height: `${pct}%`, transformOrigin: 'bottom' }}
                    className={`w-full max-w-[34px] rounded-full ${
                      d.distM > 0
                        ? d.isToday
                          ? 'bg-[var(--primary)]'
                          : 'bg-[var(--foreground)]/80'
                        : 'bg-[var(--border-strong)]'
                    }`}
                  />
                  <span className={`text-[11px] font-medium ${d.isToday ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]'}`}>
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Personal Records */}
        <div className="rounded-3xl bg-[var(--card)] border border-[var(--border)] p-6">
          <div className="flex items-center gap-2 mb-4">
            <Trophy className="w-4 h-4 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">Personal bests</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-5 gap-x-4">
            {[
              { label: 'Fastest 1 km', val: prs.fastest1kSec ? formatDuration(prs.fastest1kSec) : '—' },
              { label: 'Fastest 5 km', val: prs.fastest5kSec ? formatDuration(prs.fastest5kSec) : '—' },
              { label: 'Fastest 10 km', val: prs.fastest10kSec ? formatDuration(prs.fastest10kSec) : '—' },
              {
                label: 'Longest',
                val: prs.longestRunM ? `${formatDistance(prs.longestRunM, settings.units)} ${distanceUnitLabel(settings.units)}` : '—',
              },
              {
                label: 'Biggest climb',
                val: prs.highestGainM !== null ? `+${formatElevation(prs.highestGainM, settings.units)} ${elevationUnitLabel(settings.units)}` : '—',
              },
              {
                label: 'Best pace',
                val: prs.bestAvgPaceSecPerKm ? `${formatPace(prs.bestAvgPaceSecPerKm, settings.units)}${paceUnitLabel(settings.units)}` : '—',
              },
            ].map((pr) => (
              <div key={pr.label}>
                <div className="text-[11px] text-[var(--muted-foreground)]">{pr.label}</div>
                <div className="font-display text-2xl font-semibold tracking-tight mt-0.5 tabular-nums">{pr.val}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

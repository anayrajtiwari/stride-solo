import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Flame, ShieldCheck, Trophy, Zap } from 'lucide-react';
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
    const driftCutM = runs.reduce((s, r) => s + r.accuracyStats.driftRemovedM, 0);
    const spikesCut = runs.reduce((s, r) => s + r.accuracyStats.rejectedOutliers, 0);
    const avgScore = runs.length
      ? Math.round(runs.reduce((s, r) => s + r.accuracyStats.confidenceScore, 0) / runs.length)
      : 0;
    return { distanceM, durationS, eleGainM, driftCutM, spikesCut, avgScore };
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
        label: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2).toUpperCase(),
        distM,
        isToday: i === 0,
      });
    }
    const max = Math.max(1000, ...days.map((d) => d.distM));
    const weekTotalM = days.reduce((s, d) => s + d.distM, 0);
    return { days, max, weekTotalM };
  }, [runs]);

  const streak = useMemo(() => {
    if (runs.length === 0) return 0;
    const daySet = new Set(
      runs.map((r) => {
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

  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.min(1, totals.avgScore / 100));

  return (
    <div className="h-full w-full scroll-area topo-bg px-4 pt-[max(24px,var(--safe-top))] pb-[calc(100px+var(--safe-bottom))] md:pb-10">
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <header>
          <div className="text-[10px] font-mono-num uppercase tracking-[0.24em] text-[var(--primary)] font-semibold">
            PERFORMANCE // ANALYTICS
          </div>
          <h1 className="font-display text-5xl font-black italic uppercase tracking-tight leading-[0.88] mt-0.5">
            Telemetry
          </h1>
        </header>

        {/* Asymmetric Hero Bento */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="sm:col-span-7 rounded-3xl instrument-card p-5 relative overflow-hidden"
          >
            <div className="absolute -right-8 -top-10 w-44 h-44 rounded-full bg-[var(--primary)]/14 blur-3xl pointer-events-none" />
            <div className="text-[10px] font-mono-num uppercase tracking-[0.22em] text-[var(--muted-foreground)]">
              Lifetime Distance ({distanceUnitLabel(settings.units)})
            </div>
            <div className="font-display text-7xl sm:text-8xl font-black italic leading-[0.86] text-[var(--primary)] mt-1">
              {formatDistance(totals.distanceM, settings.units, 1)}
            </div>
            <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t border-[var(--border)]">
              <div>
                <div className="text-[9px] font-mono-num uppercase text-[var(--muted-foreground)]">Moving</div>
                <div className="font-display text-2xl font-extrabold leading-none mt-0.5">{formatDuration(totals.durationS)}</div>
              </div>
              <div>
                <div className="text-[9px] font-mono-num uppercase text-[var(--muted-foreground)]">Climb</div>
                <div className="font-display text-2xl font-extrabold leading-none mt-0.5 text-[var(--emerald)]">
                  +{formatElevation(totals.eleGainM, settings.units)}
                  <span className="text-[10px] font-mono-num ml-0.5">{elevationUnitLabel(settings.units)}</span>
                </div>
              </div>
              <div>
                <div className="text-[9px] font-mono-num uppercase text-[var(--muted-foreground)]">Streak</div>
                <div className="font-display text-2xl font-extrabold leading-none mt-0.5 flex items-center gap-1">
                  <Flame className="w-4 h-4 text-amber-400" />
                  {streak}D
                </div>
              </div>
            </div>
          </motion.div>

          {/* GPS Precision Ring Card */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="sm:col-span-5 rounded-3xl instrument-card border-[var(--emerald)]/28 p-5 flex items-center justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-widest text-[var(--emerald)]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Kalman Engine
              </div>
              <div className="font-display text-3xl font-black uppercase leading-tight mt-1">
                Signal Lock
              </div>
              <div className="mt-3 flex flex-col gap-1 text-[11px] font-mono-num text-[var(--muted-foreground)]">
                <span className="flex items-center gap-1.5">
                  <Zap className="w-3 h-3 text-amber-300" /> {totals.spikesCut} spikes cut
                </span>
                <span className="text-[var(--emerald)]">-{Math.round(totals.driftCutM)}m drift removed</span>
              </div>
            </div>

            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle cx="50" cy="50" r={ringRadius} fill="none" stroke="rgba(243,240,232,0.08)" strokeWidth="8" />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="#00e58f"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-3xl font-black leading-none">{totals.avgScore}</span>
                <span className="text-[8px] font-mono-num text-[var(--muted-foreground)]">%</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* 7-Day Volume Bar Chart */}
        <div className="rounded-3xl instrument-card p-5">
          <div className="flex items-baseline justify-between mb-5">
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">7-Day Volume</h2>
            <span className="font-display text-2xl font-black italic text-[var(--primary)]">
              {formatDistance(weeklyBars.weekTotalM, settings.units, 1)} {distanceUnitLabel(settings.units).toUpperCase()}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2 h-36 items-end">
            {weeklyBars.days.map((d) => {
              const pct = d.distM > 0 ? Math.max(14, Math.round((d.distM / weeklyBars.max) * 100)) : 5;
              return (
                <div key={d.label} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[9px] font-mono-num text-[var(--muted-foreground)]">
                    {d.distM > 0 ? formatDistance(d.distM, settings.units, 1) : ''}
                  </span>
                  <motion.div
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                    style={{ height: `${pct}%`, transformOrigin: 'bottom' }}
                    className={`w-full max-w-[38px] rounded-t-lg ${
                      d.distM > 0
                        ? d.isToday
                          ? 'bg-[var(--primary)] shadow-[0_0_18px_rgba(255,69,0,0.45)]'
                          : 'bg-gradient-to-t from-[var(--primary)]/35 to-[var(--primary)]/85'
                        : 'bg-white/8'
                    }`}
                  />
                  <span className={`text-[10px] font-mono-num font-bold ${d.isToday ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'}`}>
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Personal Records Matrix */}
        <div className="rounded-3xl instrument-card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Trophy className="w-4 h-4 text-[var(--volt)]" />
            <h2 className="font-display text-xl font-extrabold uppercase tracking-wide">Personal Records</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {[
              { label: '1K SPLIT', val: prs.fastest1kSec ? formatDuration(prs.fastest1kSec) : '—' },
              { label: '5K BEST', val: prs.fastest5kSec ? formatDuration(prs.fastest5kSec) : '—' },
              { label: '10K BEST', val: prs.fastest10kSec ? formatDuration(prs.fastest10kSec) : '—' },
              {
                label: 'LONGEST',
                val: prs.longestRunM ? `${formatDistance(prs.longestRunM, settings.units)} ${distanceUnitLabel(settings.units)}` : '—',
              },
              {
                label: 'MAX CLIMB',
                val: prs.highestGainM !== null ? `+${formatElevation(prs.highestGainM, settings.units)} ${elevationUnitLabel(settings.units)}` : '—',
              },
              {
                label: 'BEST PACE',
                val: prs.bestAvgPaceSecPerKm ? `${formatPace(prs.bestAvgPaceSecPerKm, settings.units)}${paceUnitLabel(settings.units)}` : '—',
              },
            ].map((pr) => (
              <div key={pr.label} className="rounded-2xl bg-[var(--card-elevated)] border border-[var(--border)] p-3.5">
                <div className="text-[9px] font-mono-num uppercase tracking-[0.2em] text-[var(--muted-foreground)]">
                  {pr.label}
                </div>
                <div className="font-display text-3xl font-black italic leading-none mt-1.5">{pr.val}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

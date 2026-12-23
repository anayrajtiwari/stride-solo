import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Bike, ChevronRight, Footprints, Mountain, Search, Upload } from 'lucide-react';
import type { AppSettings, RunRecord } from '../types';
import { MiniRouteSvg } from '../components/MiniRouteSvg';
import {
  distanceUnitLabel,
  elevationUnitLabel,
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
  formatRelativeDate,
  formatSpeed,
  paceUnitLabel,
  speedUnitLabel,
} from '../lib/format';
import { parseGpxToRun } from '../lib/gpx';

interface RunsViewProps {
  runs: RunRecord[];
  settings: AppSettings;
  onSelectRun: (run: RunRecord) => void;
  onImportRun: (run: RunRecord) => void;
}

export function RunsView({ runs, settings, onSelectRun, onImportRun }: RunsViewProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'run' | 'ride'>('all');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const filteredRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    return runs.filter((r) => {
      const act = r.activityType || 'run';
      if (typeFilter !== 'all' && act !== typeFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.notes && r.notes.toLowerCase().includes(q)) ||
        act.includes(q)
      );
    });
  }, [runs, query, typeFilter]);

  const totalDistM = useMemo(() => filteredRuns.reduce((s, r) => s + r.distanceM, 0), [filteredRuns]);
  const totalGainM = useMemo(() => filteredRuns.reduce((s, r) => s + r.eleGainM, 0), [filteredRuns]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseGpxToRun(text, file.name, settings.gps);
      onImportRun(parsed);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to read GPX file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-full w-full scroll-area bg-[var(--background)] px-4 sm:px-6 pt-[max(22px,var(--safe-top))] pb-[calc(104px+var(--safe-bottom))] md:pb-12">
      <div className="max-w-2xl mx-auto">
        <header className="flex items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-none">
              Activities
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] mt-1.5 tabular-nums">
              {filteredRuns.length} {filteredRuns.length === 1 ? 'session' : 'sessions'} · {formatDistance(totalDistM, settings.units, 1)} {distanceUnitLabel(settings.units)} · +{formatElevation(totalGainM, settings.units)} {elevationUnitLabel(settings.units)}
            </p>
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            className="h-9 px-3.5 rounded-full bg-[var(--card)] hover:bg-[var(--card-elevated)] border border-[var(--border-strong)] text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-all shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
            Import GPX
          </button>
          <input ref={fileRef} type="file" accept=".gpx,application/gpx+xml" onChange={handleFile} className="hidden" />
        </header>

        {importError && (
          <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400" role="alert">
            {importError}
          </div>
        )}

        {/* Search + Filter */}
        <div className="flex flex-col sm:flex-row gap-2 mb-5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search activities…"
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-[var(--card)] border border-[var(--border)] text-sm focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>
          <div className="grid grid-cols-3 gap-0.5 p-1 rounded-xl bg-[var(--card)] border border-[var(--border)] shrink-0">
            {(['all', 'run', 'ride'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setTypeFilter(f)}
                className={`h-8 px-3.5 rounded-lg text-xs font-medium capitalize transition-all ${
                  typeFilter === f
                    ? 'bg-[var(--card-elevated)] text-[var(--foreground)] shadow-sm'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                {f === 'all' ? 'All' : f === 'run' ? 'Runs' : 'Rides'}
              </button>
            ))}
          </div>
        </div>

        {/* Feed */}
        {filteredRuns.length === 0 ? (
          <div className="rounded-3xl bg-[var(--card)] border border-[var(--border)] p-12 text-center">
            <p className="text-sm font-medium">No activities yet</p>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              Record a run or ride, try Demo mode, or import a GPX file.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredRuns.map((run, idx) => {
              const isRide = run.activityType === 'ride';
              const avgSpeedMs = run.durationS > 0 ? run.distanceM / run.durationS : 0;

              return (
                <motion.button
                  key={run.id}
                  onClick={() => onSelectRun(run)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.03, 0.2), duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="group w-full text-left rounded-3xl bg-[var(--card)] hover:bg-[var(--card-elevated)]/70 border border-[var(--border)] hover:border-[var(--border-strong)] p-4 transition-all active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--foreground)]/80">
                        {isRide ? <Bike className="w-3.5 h-3.5" /> : <Footprints className="w-3.5 h-3.5" />}
                        {isRide ? 'Ride' : 'Run'}
                      </span>
                      <span>·</span>
                      <span>{formatRelativeDate(run.createdAt)}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--muted-foreground)] group-hover:translate-x-0.5 transition-transform" />
                  </div>

                  <h3 className="font-display text-lg sm:text-xl font-semibold tracking-tight leading-snug mb-3 line-clamp-1">
                    {run.name}
                  </h3>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                    <MiniRouteSvg
                      points={run.filteredTrack}
                      className="w-full h-24 sm:w-24 sm:h-24"
                    />

                    <div className="flex-1 min-w-0">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] text-[var(--muted-foreground)]">Distance</div>
                          <div className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-tight mt-0.5 truncate">
                            {formatDistance(run.distanceM, settings.units)}
                            <span className="text-xs font-normal text-[var(--muted-foreground)] ml-0.5">
                              {distanceUnitLabel(settings.units)}
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="text-[11px] text-[var(--muted-foreground)]">
                            {isRide ? 'Avg speed' : 'Pace'}
                          </div>
                          <div className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-tight mt-0.5 truncate">
                            {isRide
                              ? formatSpeed(avgSpeedMs, settings.units)
                              : formatPace(run.avgPaceSecPerKm, settings.units)}
                            <span className="text-xs font-normal text-[var(--muted-foreground)] ml-0.5">
                              {isRide ? speedUnitLabel(settings.units) : paceUnitLabel(settings.units)}
                            </span>
                          </div>
                        </div>

                        <div className="min-w-0 text-right sm:text-left">
                          <div className="text-[11px] text-[var(--muted-foreground)]">Time</div>
                          <div className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-tight mt-0.5 truncate">
                            {formatDuration(run.durationS)}
                          </div>
                        </div>
                      </div>

                      {run.eleGainM > 0 && (
                        <div className="mt-2.5 pt-2.5 border-t border-[var(--border)] flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] tabular-nums">
                          <Mountain className="w-3.5 h-3.5" />
                          <span>+{formatElevation(run.eleGainM, settings.units)} {elevationUnitLabel(settings.units)} elevation gain</span>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

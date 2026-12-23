import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Bike, Footprints, Mountain, Search, ShieldCheck, Upload } from 'lucide-react';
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
  paceUnitLabel,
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
        r.source.toLowerCase().includes(q) ||
        act.includes(q)
      );
    });
  }, [runs, query, typeFilter]);

  const totalDistM = useMemo(() => runs.reduce((s, r) => s + r.distanceM, 0), [runs]);
  const totalDriftM = useMemo(() => runs.reduce((s, r) => s + r.accuracyStats.driftRemovedM, 0), [runs]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseGpxToRun(text, file.name, settings.gps);
      onImportRun(parsed);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse GPX file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-full w-full scroll-area topo-bg px-4 pt-[max(24px,var(--safe-top))] pb-[calc(100px+var(--safe-bottom))] md:pb-10">
      <div className="max-w-3xl mx-auto">
        <header className="flex items-end justify-between gap-3 mb-5">
          <div>
            <div className="text-[10px] font-mono-num uppercase tracking-[0.24em] text-[var(--primary)] font-semibold">
              LOGBOOK // LOCAL
            </div>
            <h1 className="font-display text-5xl font-black italic uppercase tracking-tight leading-[0.88] mt-0.5">
              Solo Runs
            </h1>
            <p className="text-[11px] font-mono-num text-[var(--muted-foreground)] mt-1.5">
              {runs.length} SESSIONS · {formatDistance(totalDistM, settings.units)} {distanceUnitLabel(settings.units).toUpperCase()} · -{Math.round(totalDriftM)}M DRIFT CUT
            </p>
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            className="h-10 px-4 rounded-xl bg-[var(--card-elevated)] hover:bg-white/10 border border-[var(--border-strong)] font-display text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
            GPX
          </button>
          <input ref={fileRef} type="file" accept=".gpx,application/gpx+xml" onChange={handleFile} className="hidden" />
        </header>

        {importError && (
          <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300" role="alert">
            {importError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2 mb-5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter runs & rides…"
              className="w-full h-11 pl-10 pr-4 rounded-2xl instrument-card text-sm focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl instrument-card shrink-0">
            {(['all', 'run', 'ride'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setTypeFilter(f)}
                className={`h-9 px-3 rounded-xl font-display text-xs font-extrabold uppercase tracking-wider transition-all ${
                  typeFilter === f ? 'bg-[var(--primary)] text-white' : 'text-[var(--muted-foreground)]'
                }`}
              >
                {f === 'all' ? 'All' : f === 'run' ? 'Runs' : 'Rides'}
              </button>
            ))}
          </div>
        </div>

        {filteredRuns.length === 0 ? (
          <div className="rounded-3xl instrument-card p-12 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">No Sessions Logged</p>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              Record a live run, try Demo mode, or import a GPX track.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredRuns.map((run, idx) => (
              <motion.button
                key={run.id}
                onClick={() => onSelectRun(run)}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.04, 0.25), duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="group w-full text-left rounded-3xl instrument-card hover:border-[var(--primary)]/55 p-3.5 flex items-center gap-4 transition-all active:scale-[0.99]"
              >
                <MiniRouteSvg points={run.filteredTrack} className="w-24 h-24 sm:w-28 sm:h-28" />

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[10px] font-mono-num text-[var(--muted-foreground)] uppercase tracking-wider">
                        <span className="inline-flex items-center gap-1 text-[var(--volt)] font-bold">
                          {run.activityType === 'ride' ? <Bike className="w-3 h-3" /> : <Footprints className="w-3 h-3" />}
                          {run.activityType === 'ride' ? 'RIDE' : 'RUN'}
                        </span>
                        <span>·</span>
                        <span>{formatRelativeDate(run.createdAt)}</span>
                      </div>
                      <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight leading-none mt-1 truncate">
                        {run.name}
                      </h3>
                    </div>
                    <div className="w-8 h-8 rounded-full border border-[var(--border-strong)] group-hover:border-[var(--primary)] group-hover:bg-[var(--primary)] flex items-center justify-center shrink-0 transition-colors">
                      <ArrowUpRight className="w-4 h-4 text-[var(--muted-foreground)] group-hover:text-white transition-colors" />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-[var(--border)]">
                    <div>
                      <div className="font-display text-3xl font-black italic leading-none">
                        {formatDistance(run.distanceM, settings.units)}
                        <span className="text-xs font-mono-num font-semibold not-italic text-[var(--muted-foreground)] ml-1">
                          {distanceUnitLabel(settings.units)}
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="font-display text-3xl font-black leading-none text-[var(--primary)]">
                        {formatPace(run.avgPaceSecPerKm, settings.units)}
                      </div>
                      <div className="text-[9px] font-mono-num uppercase text-[var(--muted-foreground)]">{paceUnitLabel(settings.units)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-3xl font-extrabold leading-none">
                        {formatDuration(run.durationS)}
                      </div>
                      <div className="text-[9px] font-mono-num uppercase text-[var(--muted-foreground)]">time</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 mt-2 text-[10px] font-mono-num">
                    <span className="inline-flex items-center gap-1 text-[var(--emerald)]">
                      <ShieldCheck className="w-3 h-3" />
                      GPS {run.accuracyStats.confidenceScore}%
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-400">
                      <Mountain className="w-3 h-3" />
                      +{formatElevation(run.eleGainM, settings.units)}{elevationUnitLabel(settings.units)}
                    </span>
                    {run.accuracyStats.rejectedOutliers > 0 && (
                      <span className="text-amber-300">-{run.accuracyStats.rejectedOutliers} spikes</span>
                    )}
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bike,
  ChevronRight,
  Footprints,
  Mountain,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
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
        r.source.toLowerCase().includes(q) ||
        act.includes(q)
      );
    });
  }, [runs, query, typeFilter]);

  const totalDistM = useMemo(
    () => filteredRuns.reduce((s, r) => s + r.distanceM, 0),
    [filteredRuns]
  );
  const totalGainM = useMemo(
    () => filteredRuns.reduce((s, r) => s + r.eleGainM, 0),
    [filteredRuns]
  );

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
    <div className="h-full w-full scroll-area topo-bg px-3.5 sm:px-5 pt-[max(18px,var(--safe-top))] pb-[calc(104px+var(--safe-bottom))] md:pb-10">
      <div className="max-w-3xl mx-auto">
        {/* Compact Mobile-First Header */}
        <header className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="text-[10px] font-mono-num uppercase tracking-[0.24em] text-[var(--primary)] font-semibold">
              LOGBOOK // LOCAL
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-black italic uppercase tracking-tight leading-[0.9] mt-0.5">
              Activities
            </h1>
          </div>
          <button
            onClick={() => fileRef.current?.click()}
            className="h-10 px-3.5 rounded-xl bg-[var(--card-elevated)] hover:bg-white/10 border border-[var(--border-strong)] font-display text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all shrink-0"
            aria-label="Import GPX file"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>Import</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".gpx,application/gpx+xml"
            onChange={handleFile}
            className="hidden"
          />
        </header>

        {/* Quick Mobile Summary Strip */}
        <div className="grid grid-cols-3 gap-2 mb-3.5">
          <div className="rounded-2xl instrument-card px-3 py-2.5">
            <div className="text-[9px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)]">
              Sessions
            </div>
            <div className="font-display text-2xl sm:text-3xl font-black italic leading-none mt-0.5">
              {filteredRuns.length}
            </div>
          </div>
          <div className="rounded-2xl instrument-card px-3 py-2.5">
            <div className="text-[9px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)]">
              Distance
            </div>
            <div className="font-display text-2xl sm:text-3xl font-black italic leading-none text-[var(--primary)] mt-0.5 truncate">
              {formatDistance(totalDistM, settings.units, 1)}
              <span className="text-[10px] font-mono-num not-italic text-[var(--muted-foreground)] ml-0.5">
                {distanceUnitLabel(settings.units)}
              </span>
            </div>
          </div>
          <div className="rounded-2xl instrument-card px-3 py-2.5">
            <div className="text-[9px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)]">
              Climb
            </div>
            <div className="font-display text-2xl sm:text-3xl font-black italic leading-none text-[var(--emerald)] mt-0.5 truncate">
              +{formatElevation(totalGainM, settings.units)}
              <span className="text-[10px] font-mono-num not-italic text-[var(--muted-foreground)] ml-0.5">
                {elevationUnitLabel(settings.units)}
              </span>
            </div>
          </div>
        </div>

        {importError && (
          <div
            className="mb-3 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300"
            role="alert"
          >
            {importError}
          </div>
        )}

        {/* Search + Segmented Activity Filter */}
        <div className="flex flex-col sm:flex-row gap-2 mb-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search runs & rides…"
              className="w-full h-11 pl-10 pr-4 rounded-2xl instrument-card text-sm focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
            />
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl instrument-card shrink-0">
            {(['all', 'run', 'ride'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setTypeFilter(f)}
                className={`h-9 px-3.5 rounded-xl font-display text-xs font-extrabold uppercase tracking-wider transition-all ${
                  typeFilter === f
                    ? 'bg-[var(--primary)] text-white shadow'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                {f === 'all' ? 'All' : f === 'run' ? 'Runs' : 'Rides'}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile-First Activity Feed Cards */}
        {filteredRuns.length === 0 ? (
          <div className="rounded-3xl instrument-card p-10 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">No Sessions Yet</p>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              Record a live run or ride, try Demo mode, or import a GPX track.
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
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: Math.min(idx * 0.035, 0.22),
                    duration: 0.22,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="group w-full text-left rounded-3xl instrument-card hover:border-[var(--primary)]/50 p-3.5 sm:p-4 transition-all active:scale-[0.985]"
                >
                  {/* Top Row: Activity Tag + Date + GPS Lock + Chevron */}
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono-num font-bold uppercase shrink-0 ${
                          isRide
                            ? 'bg-[var(--volt)]/15 text-[var(--volt)] border border-[var(--volt)]/30'
                            : 'bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30'
                        }`}
                      >
                        {isRide ? <Bike className="w-3 h-3" /> : <Footprints className="w-3 h-3" />}
                        {isRide ? 'Ride' : 'Run'}
                      </span>
                      <span className="text-[11px] font-mono-num text-[var(--muted-foreground)] truncate">
                        {formatRelativeDate(run.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--emerald)]/12 text-[var(--emerald)] text-[10px] font-mono-num font-bold">
                        <ShieldCheck className="w-3 h-3" />
                        {run.accuracyStats.confidenceScore}%
                      </span>
                      <ChevronRight className="w-4 h-4 text-[var(--muted-foreground)] group-hover:text-[var(--primary)] group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </div>

                  {/* Full-width Title (never squished on narrow phones) */}
                  <h3 className="font-display text-2xl sm:text-[26px] font-black italic uppercase tracking-tight leading-tight mb-3 line-clamp-1">
                    {run.name}
                  </h3>

                  {/* Responsive Body: Stacked full-width route banner on mobile, side thumbnail on sm+ */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="relative sm:shrink-0">
                      <MiniRouteSvg
                        points={run.filteredTrack}
                        className="w-full h-24 sm:w-24 sm:h-24"
                      />
                      {run.eleGainM > 0 && (
                        <span className="sm:hidden absolute bottom-2 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-white/10 text-[10px] font-mono-num text-sky-300">
                          <Mountain className="w-3 h-3" />
                          +{formatElevation(run.eleGainM, settings.units)}{elevationUnitLabel(settings.units)}
                        </span>
                      )}
                      {run.accuracyStats.rejectedOutliers > 0 && (
                        <span className="sm:hidden absolute bottom-2 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-white/10 text-[10px] font-mono-num text-amber-300">
                          <Sparkles className="w-3 h-3" />
                          -{run.accuracyStats.rejectedOutliers} spikes
                        </span>
                      )}
                    </div>

                    {/* Full-Width 3-Column Metrics Strip — zero crowding on 360px phones */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="grid grid-cols-3 gap-2 pt-1 sm:pt-0 sm:pb-2 sm:border-b sm:border-[var(--border)]">
                        <div className="min-w-0">
                          <div className="text-[9px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)]">
                            Dist ({distanceUnitLabel(settings.units)})
                          </div>
                          <div className="font-display text-3xl font-black italic leading-none mt-0.5 truncate">
                            {formatDistance(run.distanceM, settings.units)}
                          </div>
                        </div>

                        <div className="min-w-0 text-center">
                          <div className="text-[9px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)]">
                            {isRide ? `Avg ${speedUnitLabel(settings.units)}` : `Pace ${paceUnitLabel(settings.units)}`}
                          </div>
                          <div className="font-display text-3xl font-black italic leading-none text-[var(--primary)] mt-0.5 truncate">
                            {isRide
                              ? formatSpeed(avgSpeedMs, settings.units)
                              : formatPace(run.avgPaceSecPerKm, settings.units)}
                          </div>
                        </div>

                        <div className="min-w-0 text-right">
                          <div className="text-[9px] font-mono-num uppercase tracking-wider text-[var(--muted-foreground)]">
                            Time
                          </div>
                          <div className="font-display text-3xl font-extrabold leading-none mt-0.5 truncate">
                            {formatDuration(run.durationS)}
                          </div>
                        </div>
                      </div>

                      {/* Desktop extra metadata line */}
                      <div className="hidden sm:flex items-center gap-3 mt-2 text-[10px] font-mono-num text-[var(--muted-foreground)]">
                        <span className="inline-flex items-center gap-1 text-sky-400">
                          <Mountain className="w-3 h-3" />
                          +{formatElevation(run.eleGainM, settings.units)}{elevationUnitLabel(settings.units)} climb
                        </span>
                        {run.accuracyStats.rejectedOutliers > 0 && (
                          <span className="text-amber-300">
                            -{run.accuracyStats.rejectedOutliers} spikes cut
                          </span>
                        )}
                        <span className="ml-auto uppercase">{run.source}</span>
                      </div>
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

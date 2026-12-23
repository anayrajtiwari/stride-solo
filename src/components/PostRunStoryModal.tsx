import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, Download, Film, Play, Share2, X } from 'lucide-react';
import type { AppSettings, RunRecord } from '../types';
import {
  computeRunInsights,
  drawStoryTemplate,
  exportReplayVideo,
  renderShareStoryPng,
  STORY_TEMPLATES,
  type StoryTemplateId,
} from '../lib/analytics';
import {
  distanceUnitLabel,
  formatDistance,
  formatPace,
  paceUnitLabel,
} from '../lib/format';

interface PostRunStoryModalProps {
  open: boolean;
  run: RunRecord;
  allRuns: RunRecord[];
  settings: AppSettings;
  isJustFinished?: boolean;
  onClose: () => void;
  onOpenReplay?: () => void;
}

export function PostRunStoryModal({
  open,
  run,
  allRuns,
  settings,
  isJustFinished = false,
  onClose,
  onOpenReplay,
}: PostRunStoryModalProps) {
  const [template, setTemplate] = useState<StoryTemplateId>('carbon');
  const [exportingPng, setExportingPng] = useState(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [videoPct, setVideoPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const insights = useMemo(() => computeRunInsights(run, allRuns), [run, allRuns]);
  const activeMeta = STORY_TEMPLATES.find((t) => t.id === template) ?? STORY_TEMPLATES[0];

  // Redraw crisp 9:16 live preview whenever template or run changes
  useEffect(() => {
    if (!open || !previewCanvasRef.current) return;
    drawStoryTemplate(previewCanvasRef.current, run, settings.units, insights, template);
  }, [open, run, settings.units, insights, template]);

  const slug = run.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'session';

  const handleExportPng = async (tryShare: boolean) => {
    setExportingPng(true);
    setErrorMsg(null);
    try {
      const blob = await renderShareStoryPng(run, settings.units, insights, template);
      if (!blob) return;
      const filename = `stridesolo-${slug}-${template}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      if (tryShare && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: run.name,
          text: `${formatDistance(run.distanceM, settings.units)} ${distanceUnitLabel(settings.units)} · ${formatPace(run.avgPaceSecPerKm, settings.units)}${paceUnitLabel(settings.units)} on StrideSolo`,
        });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
      }
    } catch {
      // user canceled share
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadVideo = async () => {
    setRenderingVideo(true);
    setVideoPct(0);
    setErrorMsg(null);
    try {
      const { blob, ext } = await exportReplayVideo(run, settings.units, insights, setVideoPct);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `stridesolo-replay-${slug}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to export video.');
    } finally {
      setRenderingVideo(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040507]/90 backdrop-blur-xl p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="relative w-full max-w-md max-h-[94vh] rounded-[28px] hud-glass overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-4 pt-4 pb-2.5 flex items-start justify-between border-b border-[var(--border)]">
              <div className="min-w-0">
                <div className="text-[10px] font-mono-num uppercase tracking-[0.22em] text-[var(--volt)] font-bold">
                  {isJustFinished ? 'SESSION SAVED // STUDIO' : 'REELS & STORY STUDIO'}
                </div>
                <h2 className="font-display text-2xl font-black italic uppercase tracking-tight leading-none mt-0.5 truncate">
                  {run.name}
                </h2>
              </div>
              <button
                onClick={onClose}
                disabled={renderingVideo}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40"
                aria-label="Close studio"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 scroll-area flex flex-col gap-3">
              {/* Live 9:16 Preview (checkerboard behind transparent overlays!) */}
              <div className="flex justify-center">
                <div
                  className="relative w-[228px] aspect-[9/16] rounded-2xl overflow-hidden border border-[var(--border-strong)] shadow-2xl"
                  style={
                    activeMeta.isTransparent
                      ? {
                          backgroundImage:
                            'linear-gradient(45deg,#27272a 25%,transparent 25%),linear-gradient(-45deg,#27272a 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#27272a 75%),linear-gradient(-45deg,transparent 75%,#27272a 75%)',
                          backgroundSize: '18px 18px',
                          backgroundPosition: '0 0,0 9px,9px -9px,-9px 0',
                          backgroundColor: '#18181b',
                        }
                      : { backgroundColor: '#07080b' }
                  }
                >
                  <canvas
                    ref={previewCanvasRef}
                    className="w-full h-full object-contain"
                  />
                  {activeMeta.isTransparent && (
                    <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[8px] font-mono-num text-[var(--volt)] font-bold">
                      ALPHA PNG
                    </span>
                  )}
                </div>
              </div>

              {/* 5 Template Switcher Pills */}
              <div className="grid grid-cols-5 gap-1.5">
                {STORY_TEMPLATES.map((t) => {
                  const active = template === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTemplate(t.id)}
                      className={`rounded-xl p-1.5 border text-center transition-all active:scale-95 ${
                        active
                          ? 'border-[var(--primary)] bg-[var(--primary)]/14'
                          : 'border-[var(--border)] bg-[var(--card-elevated)]'
                      }`}
                    >
                      <div
                        className="h-5 w-full rounded-md mb-1 border border-white/10"
                        style={{ background: t.swatch }}
                      />
                      <div className="text-[9px] font-mono-num font-bold leading-none truncate">
                        {t.name.split(' ')[0]}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Unlocked Achievements */}
              {insights.badges.length > 0 && (
                <div className="flex flex-wrap gap-1 justify-center">
                  {insights.badges.slice(0, 4).map((b) => (
                    <span
                      key={b.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 border border-[var(--border)] text-[9px] font-mono-num font-bold text-[var(--emerald)]"
                    >
                      <Award className="w-2.5 h-2.5" />
                      {b.title}
                    </span>
                  ))}
                </div>
              )}

              {errorMsg && (
                <p className="text-[11px] font-mono-num text-rose-400 text-center">{errorMsg}</p>
              )}

              {/* Encoding progress bar for Video Replay */}
              {renderingVideo && (
                <div className="rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] p-2.5">
                  <div className="flex justify-between text-[10px] font-mono-num mb-1.5">
                    <span className="text-[var(--primary)] font-bold">Rendering 9:16 Replay Video…</span>
                    <span>{videoPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[var(--primary)] transition-all duration-100"
                      style={{ width: `${videoPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* PNG Template Export Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleExportPng(false)}
                  disabled={exportingPng || renderingVideo}
                  className="h-11 rounded-2xl bg-[var(--card-elevated)] border border-[var(--border-strong)] font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 hover:bg-white/10 disabled:opacity-50"
                >
                  <Download className="w-4 h-4 text-[var(--emerald)]" />
                  Save PNG
                </button>
                <button
                  onClick={() => handleExportPng(true)}
                  disabled={exportingPng || renderingVideo}
                  className="h-11 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow disabled:opacity-50"
                >
                  <Share2 className="w-4 h-4" />
                  {exportingPng ? 'Saving…' : 'Share PNG'}
                </button>
              </div>

              {/* Download 9:16 Video & 3D Flyover Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => void handleDownloadVideo()}
                  disabled={renderingVideo}
                  className="h-10 rounded-2xl bg-[var(--volt)]/15 border border-[var(--volt)]/45 text-[var(--volt)] font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 hover:bg-[var(--volt)]/22 disabled:opacity-50"
                >
                  <Film className="w-4 h-4" />
                  {renderingVideo ? `${videoPct}%` : 'Download Video'}
                </button>
                {onOpenReplay ? (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenReplay();
                    }}
                    disabled={renderingVideo}
                    className="h-10 rounded-2xl bg-white/5 border border-[var(--border)] font-display text-sm font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 hover:bg-white/10"
                  >
                    <Play className="w-3.5 h-3.5 fill-current text-[var(--primary)]" />
                    3D Flyover
                  </button>
                ) : (
                  <button
                    onClick={onClose}
                    disabled={renderingVideo}
                    className="h-10 rounded-2xl bg-white/5 border border-[var(--border)] font-display text-sm font-extrabold uppercase tracking-wider"
                  >
                    Done
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

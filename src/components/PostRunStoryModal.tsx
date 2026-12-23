import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Film, Play, Share2, X } from 'lucide-react';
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
  const [template, setTemplate] = useState<StoryTemplateId>('obsidian');
  const [exportingPng, setExportingPng] = useState(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [videoPct, setVideoPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const insights = useMemo(() => computeRunInsights(run, allRuns), [run, allRuns]);
  const activeMeta = STORY_TEMPLATES.find((t) => t.id === template) ?? STORY_TEMPLATES[0];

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
      const filename = `stride-${slug}-${template}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      if (tryShare && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: run.name,
          text: `${formatDistance(run.distanceM, settings.units)} ${distanceUnitLabel(settings.units)} · ${formatPace(run.avgPaceSecPerKm, settings.units)}${paceUnitLabel(settings.units)}`,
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
      a.download = `stride-replay-${slug}.${ext}`;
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xl p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative w-full max-w-md max-h-[94vh] rounded-[28px] bg-[#0e1014] border border-white/10 shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-white/[0.07]">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#8b919d]">
                  {isJustFinished ? 'Session saved' : 'Share & export'}
                </div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-[#f4f4f2] truncate">
                  {run.name}
                </h2>
              </div>
              <button
                onClick={onClose}
                disabled={renderingVideo}
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#f4f4f2] disabled:opacity-40 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 scroll-area flex flex-col gap-4">
              {/* Live 9:16 Template Preview */}
              <div className="flex justify-center">
                <div
                  className="relative w-[224px] aspect-[9/16] rounded-2xl overflow-hidden border border-white/12 shadow-2xl"
                  style={
                    activeMeta.isTransparent
                      ? {
                          backgroundImage:
                            'linear-gradient(45deg,#252830 25%,transparent 25%),linear-gradient(-45deg,#252830 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#252830 75%),linear-gradient(-45deg,transparent 75%,#252830 75%)',
                          backgroundSize: '16px 16px',
                          backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
                          backgroundColor: '#16181d',
                        }
                      : { backgroundColor: '#08090b' }
                  }
                >
                  <canvas ref={previewCanvasRef} className="w-full h-full object-contain" />
                </div>
              </div>

              {/* Template Selector */}
              <div className="grid grid-cols-5 gap-1.5">
                {STORY_TEMPLATES.map((t) => {
                  const active = template === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTemplate(t.id)}
                      className={`rounded-xl p-1.5 border text-center transition-all active:scale-95 ${
                        active
                          ? 'border-[#f4f4f2]/70 bg-white/[0.08]'
                          : 'border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05]'
                      }`}
                    >
                      <div
                        className="h-5 w-full rounded-md mb-1 border border-white/10"
                        style={{ background: t.swatch }}
                      />
                      <div className={`text-[10px] font-medium leading-none truncate ${active ? 'text-[#f4f4f2]' : 'text-[#8b919d]'}`}>
                        {t.name}
                      </div>
                    </button>
                  );
                })}
              </div>

              {errorMsg && (
                <p className="text-xs text-rose-400 text-center">{errorMsg}</p>
              )}

              {renderingVideo && (
                <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-3">
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-[#f4f4f2] font-medium">Rendering video…</span>
                    <span className="text-[#8b919d] tabular-nums">{videoPct}%</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-[#f24b1d] transition-all duration-100" style={{ width: `${videoPct}%` }} />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => handleExportPng(false)}
                  disabled={exportingPng || renderingVideo}
                  className="h-11 rounded-2xl bg-white/[0.07] hover:bg-white/[0.11] text-[#f4f4f2] text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  Save PNG
                </button>
                <button
                  onClick={() => handleExportPng(true)}
                  disabled={exportingPng || renderingVideo}
                  className="h-11 rounded-2xl bg-[#f4f4f2] hover:bg-white text-[#08090b] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Share2 className="w-4 h-4" />
                  {exportingPng ? 'Preparing…' : 'Share'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => void handleDownloadVideo()}
                  disabled={renderingVideo}
                  className="h-10 rounded-2xl border border-white/12 hover:bg-white/[0.06] text-[#f4f4f2] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Film className="w-3.5 h-3.5 text-[#f24b1d]" />
                  {renderingVideo ? `${videoPct}%` : 'Download video'}
                </button>
                {onOpenReplay ? (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenReplay();
                    }}
                    disabled={renderingVideo}
                    className="h-10 rounded-2xl border border-white/12 hover:bg-white/[0.06] text-[#f4f4f2] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    View replay
                  </button>
                ) : (
                  <button
                    onClick={onClose}
                    disabled={renderingVideo}
                    className="h-10 rounded-2xl border border-white/12 hover:bg-white/[0.06] text-[#8b919d] text-xs font-medium"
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

import { AnimatePresence, motion } from 'framer-motion';
import { DownloadCloud, X } from 'lucide-react';
import type { UpdateCheckResult } from '../types';
import { formatBytes } from '../lib/format';

interface UpdateBannerProps {
  result: UpdateCheckResult | null;
  dismissed: boolean;
  installing: boolean;
  onInstall: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({
  result,
  dismissed,
  installing,
  onInstall,
  onDismiss,
}: UpdateBannerProps) {
  const show = Boolean(result && result.status === 'update-available' && !dismissed);

  return (
    <AnimatePresence>
      {show && result && (
        <motion.div
          initial={{ opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -18 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          className="fixed top-3 left-3 right-3 z-50 md:left-auto md:right-4 md:w-[380px]"
        >
          <div className="rounded-2xl hud-glass border-[var(--primary)]/50 p-3 shadow-2xl flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/20 flex items-center justify-center shrink-0">
              <DownloadCloud className="w-5 h-5 text-[var(--primary)]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[var(--foreground)]">
                  Update v{result.latestVersion} available
                </span>
                {result.apkSizeBytes ? (
                  <span className="text-[10px] text-[var(--muted-foreground)] font-mono-num">
                    {formatBytes(result.apkSizeBytes)}
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-[var(--muted-foreground)] line-clamp-2 mt-0.5">
                {result.releaseNotes || 'New release ready directly from your repository.'}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <button
                  onClick={onInstall}
                  disabled={installing}
                  className="px-3 py-1 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-60"
                >
                  {installing ? 'Fetching…' : result.apkUrl ? 'Download APK' : 'Update Now'}
                </button>
                <button
                  onClick={onDismiss}
                  className="px-2 py-1 rounded-lg text-[11px] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  Later
                </button>
              </div>
            </div>
            <button
              onClick={onDismiss}
              className="p-1 rounded-lg hover:bg-white/10 text-[var(--muted-foreground)]"
              aria-label="Dismiss update banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

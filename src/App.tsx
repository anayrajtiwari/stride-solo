import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { BarChart3, ListChecks, Navigation, Settings } from 'lucide-react';
import type { AppSettings, MapLayerId, NavTab, RunRecord, UpdateCheckResult } from './types';
import { clearAllRuns, deleteRun, loadAllRuns, loadSettings, saveRun, saveSettings } from './lib/db';
import { checkForRepoUpdate, installRepoUpdate } from './lib/updater';
import { seedBundledOfflineRegions, setAutoTileCaching } from './lib/offline-maps';
import { useTracker } from './hooks/useTracker';
import { RecordView } from './views/RecordView';
import { RunsView } from './views/RunsView';
import { RunDetailView } from './views/RunDetailView';
import { StatsView } from './views/StatsView';
import { SettingsView } from './views/SettingsView';
import { UpdateBanner } from './components/UpdateBanner';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Navigation }[] = [
  { id: 'record', label: 'Record', icon: Navigation },
  { id: 'runs', label: 'Runs', icon: ListChecks },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>('record');
  const [activeLayer, setActiveLayer] = useState<MapLayerId>(() => loadSettings().defaultLayer);
  const [selectedRun, setSelectedRun] = useState<RunRecord | null>(null);
  const [settingsFocus, setSettingsFocus] = useState<'custom-map' | 'updater' | null>(null);

  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);

  const tracker = useTracker(settings.gps, settings.countdownEnabled, settings.voiceHaptics);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  useEffect(() => {
    setAutoTileCaching(settings.offlineAutoCache);
  }, [settings.offlineAutoCache]);

  useEffect(() => {
    void seedBundledOfflineRegions();
  }, []);

  const reloadRuns = useCallback(async () => {
    const loaded = await loadAllRuns(true);
    setRuns(loaded);
  }, []);

  useEffect(() => {
    reloadRuns();
  }, [reloadRuns]);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleCheckUpdate = useCallback(async (silent = false) => {
    if (!silent) setCheckingUpdate(true);
    setUpdateMessage(null);
    const res = await checkForRepoUpdate(settings.updater);
    setUpdateResult(res);
    setCheckingUpdate(false);
    if (res.status === 'update-available') {
      setBannerDismissed(settings.updater.skippedVersion === res.latestVersion);
    }
    const nextSettings: AppSettings = {
      ...settings,
      updater: { ...settings.updater, lastCheckedAt: Date.now() },
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
  }, [settings]);

  // Auto-check repo updates on launch when configured
  useEffect(() => {
    if (settings.updater.autoCheck && settings.updater.repo.trim()) {
      const timer = window.setTimeout(() => {
        handleCheckUpdate(true);
      }, 2200);
      return () => window.clearTimeout(timer);
    }
    // Only on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleInstallUpdate = useCallback(async () => {
    if (!updateResult) return;
    setInstallingUpdate(true);
    const msg = await installRepoUpdate(updateResult);
    setUpdateMessage(msg);
    setInstallingUpdate(false);
  }, [updateResult]);

  const handleDismissBanner = useCallback(() => {
    setBannerDismissed(true);
    if (updateResult?.latestVersion) {
      updateSettings({
        ...settings,
        updater: { ...settings.updater, skippedVersion: updateResult.latestVersion },
      });
    }
  }, [settings, updateResult, updateSettings]);

  const handleFinishRun = useCallback(
    async (customName?: string) => {
      const record = tracker.finishRun(customName);
      if (record) {
        await saveRun(record);
        setRuns((prev) => [record, ...prev]);
        setSelectedRun(record);
      }
      return record;
    },
    [tracker]
  );

  const handleImportRun = useCallback(async (run: RunRecord) => {
    await saveRun(run);
    setRuns((prev) => [run, ...prev]);
    setSelectedRun(run);
  }, []);

  const handleDeleteRun = useCallback(async (id: string) => {
    await deleteRun(id);
    setRuns((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleClearRuns = useCallback(async () => {
    await clearAllRuns();
    setRuns([]);
  }, []);

  const handleOpenCustomSettings = useCallback(() => {
    setSettingsFocus('custom-map');
    setActiveTab('settings');
  }, []);

  const handleChangeLayer = useCallback(
    (id: MapLayerId) => {
      setActiveLayer(id);
      updateSettings({
        ...settings,
        defaultLayer: id,
        terrain3dEnabled: id === 'terrain3d' || id === 'hillshade' ? true : settings.terrain3dEnabled,
      });
    },
    [settings, updateSettings]
  );

  const handleToggle3D = useCallback(() => {
    updateSettings({ ...settings, terrain3dEnabled: !settings.terrain3dEnabled });
  }, [settings, updateSettings]);

  const handleToggleTrails = useCallback(() => {
    updateSettings({ ...settings, trailsOverlay: !settings.trailsOverlay });
  }, [settings, updateSettings]);

  const handleToggleRawOverlay = useCallback(() => {
    updateSettings({ ...settings, showRawOverlay: !settings.showRawOverlay });
  }, [settings, updateSettings]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-full w-full flex flex-col md:flex-row bg-[var(--background)] text-[var(--foreground)] overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-[var(--border)] bg-[var(--card)] p-4 z-30">
          <div className="flex items-center gap-2.5 px-2 mb-7">
            <img src="/icon.svg" alt="StrideSolo logo" className="w-9 h-9 rounded-xl shadow-lg" />
            <div>
              <div className="font-display text-2xl font-black italic uppercase tracking-tight leading-none">
                Stride<span className="text-[var(--primary)]">Solo</span>
              </div>
              <div className="text-[9px] font-mono-num uppercase tracking-[0.2em] text-[var(--muted-foreground)] mt-0.5">
                GPS // OFFLINE
              </div>
            </div>
          </div>

          <nav className="flex flex-col gap-1 flex-1" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSettingsFocus(null);
                    setActiveTab(item.id);
                  }}
                  className={`relative h-10 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                    active ? 'text-white' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-white/5'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopNavPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[var(--primary)] shadow-md"
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10" />
                  <span className="relative z-10">{item.label}</span>
                  {item.id === 'settings' && updateResult?.status === 'update-available' && (
                    <span className="relative z-10 ml-auto w-2 h-2 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="rounded-xl bg-[var(--card-elevated)] border border-[var(--border)] p-3 text-[11px] text-[var(--muted-foreground)]">
            <div className="font-semibold text-[var(--foreground)]">Kalman Precision</div>
            <div className="mt-0.5">Preset: <span className="uppercase text-emerald-400 font-bold">{settings.gps.preset}</span></div>
            <div className="mt-0.5">{runs.length} runs saved locally</div>
          </div>
        </aside>

        {/* Main View Canvas */}
        <main className="flex-1 relative overflow-hidden">
          {activeTab === 'record' && (
            <RecordView
              settings={settings}
              tracker={tracker.state}
              activeLayer={activeLayer}
              onChangeLayer={handleChangeLayer}
              onToggle3D={handleToggle3D}
              onToggleTrails={handleToggleTrails}
              onToggleRawOverlay={handleToggleRawOverlay}
              onOpenCustomSettings={handleOpenCustomSettings}
              onRequestLocation={tracker.requestLocation}
              onStart={tracker.startRun}
              onPause={tracker.pauseRun}
              onResume={tracker.resumeRun}
              onLap={tracker.addLap}
              onFinish={(name) => {
                handleFinishRun(name);
                return null;
              }}
              onDiscard={tracker.discardRun}
            />
          )}

          {activeTab === 'runs' && (
            <RunsView
              runs={runs}
              settings={settings}
              onSelectRun={setSelectedRun}
              onImportRun={handleImportRun}
            />
          )}

          {activeTab === 'stats' && <StatsView runs={runs} settings={settings} />}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              updateResult={updateResult}
              checkingUpdate={checkingUpdate}
              installingUpdate={installingUpdate}
              updateMessage={updateMessage}
              onUpdateSettings={updateSettings}
              onCheckUpdate={() => handleCheckUpdate(false)}
              onInstallUpdate={handleInstallUpdate}
              onClearRuns={handleClearRuns}
              onReloadRuns={reloadRuns}
              focusSection={settingsFocus}
            />
          )}

          {/* Mobile Bottom Nav */}
          <nav
            className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-3 pb-[max(10px,var(--safe-bottom))] pt-2 pointer-events-none"
            aria-label="Mobile navigation"
          >
            <div className="pointer-events-auto max-w-md mx-auto rounded-2xl hud-glass grid grid-cols-4 p-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSettingsFocus(null);
                      setActiveTab(item.id);
                    }}
                    className={`relative h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                      active ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="mobileNavPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-[var(--primary)]/14 border border-[var(--primary)]/30"
                      />
                    )}
                    <Icon className="w-4 h-4 relative z-10" />
                    <span className="font-display text-[11px] font-extrabold uppercase tracking-wider leading-none relative z-10">
                      {item.label}
                    </span>
                    {item.id === 'settings' && updateResult?.status === 'update-available' && (
                      <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-[var(--emerald)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        </main>

        {/* Full-screen Animated Run Replay Modal */}
        <AnimatePresence>
          {selectedRun && (
            <RunDetailView
              run={selectedRun}
              settings={settings}
              activeLayer={activeLayer}
              onChangeLayer={handleChangeLayer}
              onToggle3D={handleToggle3D}
              onToggleTrails={handleToggleTrails}
              onToggleRawOverlay={handleToggleRawOverlay}
              onOpenCustomSettings={handleOpenCustomSettings}
              onBack={() => setSelectedRun(null)}
              onDelete={handleDeleteRun}
            />
          )}
        </AnimatePresence>

        {/* Repo Update Banner */}
        <UpdateBanner
          result={updateResult}
          dismissed={bannerDismissed}
          installing={installingUpdate}
          onInstall={handleInstallUpdate}
          onDismiss={handleDismissBanner}
        />
      </div>
    </MotionConfig>
  );
}

export default App;

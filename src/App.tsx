import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { BarChart3, ListChecks, Navigation, Settings } from 'lucide-react';
import type { ActivityType, AppSettings, MapLayerId, NavTab, RunRecord } from './types';
import { clearAllRuns, deleteRun, loadAllRuns, loadSettings, saveRun, saveSettings } from './lib/db';
import { seedBundledOfflineRegions, setAutoTileCaching } from './lib/offline-maps';
import { initSilentAutoUpdate } from './lib/silent-ota';
import { useTracker } from './hooks/useTracker';
import { RecordView } from './views/RecordView';
import { RunsView } from './views/RunsView';
import { RunDetailView } from './views/RunDetailView';
import { StatsView } from './views/StatsView';
import { SettingsView } from './views/SettingsView';
import { LandingPage } from './views/LandingPage';
import { PostRunStoryModal } from './components/PostRunStoryModal';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Navigation }[] = [
  { id: 'record', label: 'Record', icon: Navigation },
  { id: 'runs', label: 'Activities', icon: ListChecks },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function App() {
  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (Capacitor.isNativePlatform()) return false;
    const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches;
    if (isStandalone) return false;
    return window.location.pathname === '/' || window.location.pathname === '';
  });

  useEffect(() => {
    const onPop = () => {
      if (Capacitor.isNativePlatform()) return;
      setShowLanding(window.location.pathname === '/' || window.location.pathname === '');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [activeTab, setActiveTab] = useState<NavTab>('record');
  const [activeLayer, setActiveLayer] = useState<MapLayerId>(() => loadSettings().defaultLayer);
  const [activityType, setActivityType] = useState<ActivityType>(() => loadSettings().defaultActivity || 'run');
  const [selectedRun, setSelectedRun] = useState<RunRecord | null>(null);
  const [justFinishedRun, setJustFinishedRun] = useState<RunRecord | null>(null);
  const [settingsFocus, setSettingsFocus] = useState<'custom-map' | null>(null);

  const tracker = useTracker(settings.gps, settings.countdownEnabled, settings.voiceHaptics, activityType);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [settings.theme]);

  useEffect(() => {
    setAutoTileCaching(settings.offlineAutoCache);
  }, [settings.offlineAutoCache]);

  useEffect(() => {
    void seedBundledOfflineRegions();
  }, []);

  const isIdleRef = useRef(true);
  isIdleRef.current = tracker.state.status === 'idle';

  useEffect(() => {
    return initSilentAutoUpdate(() => isIdleRef.current);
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

  const handleFinishRun = useCallback(
    async (customName?: string) => {
      const record = tracker.finishRun(customName);
      if (record) {
        await saveRun(record);
        setRuns((prev) => [record, ...prev]);
        // Celebrate immediately with Strava-style animated post-run story recap!
        setJustFinishedRun(record);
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
        terrain3dEnabled: false,
      });
    },
    [settings, updateSettings]
  );

  const handleChangeActivity = useCallback(
    (type: ActivityType) => {
      setActivityType(type);
      updateSettings({ ...settings, defaultActivity: type });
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

  if (showLanding) {
    return (
      <MotionConfig reducedMotion="user">
        <LandingPage
          onOpenWebApp={() => {
            window.history.pushState({}, '', '/app');
            setShowLanding(false);
          }}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-full w-full flex flex-col md:flex-row bg-[var(--background)] text-[var(--foreground)] overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-60 shrink-0 border-r border-[var(--border)] bg-[var(--card)] p-4 z-30">
          <div className="flex items-center gap-2.5 px-2 mb-7">
            <img src="/icon.svg" alt="Stride" className="w-8 h-8 rounded-xl" />
            <div>
              <div className="font-display text-lg font-bold tracking-tight leading-none">
                Stride
              </div>
              <div className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                Run &amp; cycle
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
                  className={`relative h-10 px-3 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                    active ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-white/[0.04]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopNavPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-[var(--card-elevated)] border border-[var(--border)]"
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="px-3 py-2 text-[11px] text-[var(--muted-foreground)]">
            {runs.length} {runs.length === 1 ? 'activity' : 'activities'} saved locally
          </div>
        </aside>

        {/* Main Canvas */}
        <main className="flex-1 relative overflow-hidden">
          {activeTab === 'record' && (
            <RecordView
              settings={settings}
              tracker={tracker.state}
              activityType={activityType}
              onChangeActivity={handleChangeActivity}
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
                void handleFinishRun(name);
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
              onUpdateSettings={updateSettings}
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
                    <span className="text-[11px] font-medium leading-none relative z-10">
                      {item.label}
                    </span>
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
              allRuns={runs}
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

        {/* Strava-style Animated Post-Run Celebration & Story Modal */}
        {justFinishedRun && (
          <PostRunStoryModal
            open={true}
            run={justFinishedRun}
            allRuns={runs}
            settings={settings}
            isJustFinished={true}
            onClose={() => {
              const finished = justFinishedRun;
              setJustFinishedRun(null);
              setSelectedRun(finished);
            }}
            onOpenReplay={() => {
              const finished = justFinishedRun;
              setJustFinishedRun(null);
              setSelectedRun(finished);
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
}

export default App;

# StrideSolo

A zero-login, solo-runner GPS tracking app built with **React + TypeScript + Vite + MapLibre GL + Framer Motion + Capacitor (Android)**.

## What's Included

- **Multi-stage Kalman GPS Accuracy Engine** (`src/lib/gps-filter.ts`)
  - Accuracy gate drops noisy fixes above threshold
  - Velocity & acceleration spike rejection cuts urban-canyon multipath jumps
  - 2D Kalman filter with dynamic measurement covariance scaled by reported GPS horizontal accuracy
  - Stationary drift suppression + median/EMA elevation smoother with hysteresis
  - **Raw vs Filtered overlay**: dashed amber raw track + red outlier dots vs solid pace-gradient filtered track
  - Presets: `Balanced`, `Strict Lock`, `Trail / Forest`, and `Raw Unfiltered`
- **Every Map Type** (`src/lib/maps.ts`)
  - Obsidian Dark (Carto), Street (OSM), Satellite HD (Esri), Hybrid Labels, Topographic (OpenTopoMap), **Terrain 3D** (AWS Terrarium DEM elevation mesh), Trails & Cycle (CyclOSM), Relief Hillshade, Minimal Light (Carto)
  - Plus **Custom Layer** in Settings (supports any XYZ tile template or MapLibre Style JSON with optional API key)
- **Smooth Animations**
  - Animated 3D Flyover Replay (0.5x–16x speed, scrubbing timeline, chase camera with auto-bearing & pitch, progressive pace-colored route drawing)
  - Live pulsing GPS beacon, 3-2-1-GO countdown, spring tab pills, staggered run cards, reduced-motion accessible
- **Zero-Login Local Storage**
  - IndexedDB stores all runs, laps, splits, and personal records (1K / 5K / 10K / Longest / Highest Climb / Best Pace)
  - GPX & GeoJSON export, GPX import, full JSON backup/restore
- **Demo Mode (Indoor Testing)**
  - Hit **Demo** on the Record screen to simulate a noisy solo run and watch the Kalman filter reject multipath spikes in real time
- **Direct Repo Auto-Update** (`src/lib/updater.ts` + `AppUpdaterPlugin.java`)
  - Configure your GitHub repo (`owner/repo`) in **Settings → Auto-Update from Repository**
  - **Releases channel**: checks `releases/latest` for version bump and APK asset; on Android, downloads via `DownloadManager` and launches the Package Installer via `FileProvider`
  - **Branch channel**: checks `update-manifest.json` or latest commit SHA on your chosen branch
  - Includes `.github/workflows/release.yml` — push a tag like `v0.2.0` to build the APK, generate `update-manifest.json`, and publish a GitHub Release automatically

## Quick Start

```bash
cd /home/anayrajtiwari/Projects/stride-solo
npm install
npm run dev
```

## Build Web + Sync Android

```bash
npm run cap:build
```

To build a debug APK locally with your installed Android SDK:

```bash
cd android
ANDROID_HOME=/home/anayrajtiwari/android-sdk ./gradlew assembleDebug
```

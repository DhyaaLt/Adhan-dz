# Changelog — Adhan DZ (الأذان الجزائر)

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) — versions follow [Semantic Versioning](https://semver.org/).

---

## [1.0.0] — 2026-11-27

### ✨ Added

- **Developer credit**: All metadata updated — `package.json`, `electron-builder.yml`, About page, tray menu, and footer now show the developer name ضياء لطرش (Diaa Latrach) with GitHub link and MIT licence.
- **Constants file** (`src/shared/constants.ts`): Single source of truth for GitHub owner/repo and developer name — edit once, propagates everywhere.
- **Auto-update** (`electron-updater` + GitHub Releases):
  - Silent check 30 s after startup, then every 12 h.
  - Toggle in Settings > General ("التحديث التلقائي") and Settings > About.
  - In-app RTL update card: "تحديث جديد متوفر", version, release notes, download progress bar, "تحميل وتثبيت" / "لاحقًا" buttons, install-on-quit.
  - Manual "Check for Updates" button in Settings > About.
  - Defers update UI while adhan or adhkar notch is active.
  - Offline / network errors fail silently with a friendly message.
  - Dev mode: logs only, no network calls.
  - "What's new" one-time card after a successful update.
- **npm script `release`**: `npm run build && electron-builder --win --publish always` (requires `GH_TOKEN` env var).
- **Rich About page** (Settings > About): app name, version read from app, developer in Arabic + Latin, description, GitHub link, CREDITS.md link, licence, auto-update toggle, manual check button.
- **Tray menu "About"** item: navigates to Settings > About.
- **Main window footer**: "بناه بحب ضياء لطرش (Diaa Latrach) · vX.Y.Z".
- **Updated README** (Arabic + English): GitHub release workflow, `release` script documentation, placeholder notes for `GITHUB_OWNER` / `GITHUB_REPO`.
- **MIT LICENSE** with copyright holder = ضياء لطرش (Diaa Latrach).
- **Updated CREDITS.md**: developer credit header, full third-party library table.
- **CHANGELOG.md**: this file.

### 🔧 Changed

- `AppSettings.general.autoUpdateEnabled` boolean added (default: `true`).
- `AppBootstrapPayload` extended with `appVersion`, `developerAr`, `developerLat`, `githubUrl`, `shouldShowWhatsNew`.
- `UpdaterState` union type added to `src/shared/types.ts`.
- `MainApp.tsx`: added UpdateCard + WhatsNewCard components, footer, updater state management.
- `SettingsPage.tsx`: About section completely rewritten; `appVersion`, `updaterState`, `onCheckForUpdates` props added.
- `electron/main.ts`: imports `updater.ts`, calls `setupUpdater`, `setMainWindowRef`, `pushUpdaterState`, `setNotchActive`, and `stopUpdater`.
- `electron/preload.ts`: added `checkForUpdates`, `downloadUpdate`, `quitAndInstall`, `getUpdaterState`, `dismissWhatsNew`, `onUpdaterState`, `onWhatsNew`.

---

*Older versions pre-date this changelog.*

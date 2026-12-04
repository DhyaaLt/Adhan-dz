# Changelog — Yusr (يُسْر)

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) — versions follow [Semantic Versioning](https://semver.org/).

---

## [2.0.0] — 2026-12-04

### Added
- **Unified English Experience:** All UI views, navigation, settings, tray menus, desktop notifications, floating notch controls, error messages, and logs unified in English.
- **Monochrome Classic-Modern Aesthetic:** Pure black & alabaster monochrome palette with editorial `Amiri` + geometric `Cairo` typography, tabular numerals, and regenerated monochrome app/tray icons.
- **Global Cities & Timezone Engine:** Added 92 major global cities across Maghreb, Middle East, Europe, North America, South America, Asia, Africa, and Oceania alongside all 8,167 Algerian places across 58 wilayas, with timezone-aware prayer calculation and scheduler rollover.
- **Offline Schedule Cache (`electron/services/schedule-cache.ts`):** Persists computed monthly timetables locally for instant offline access.
- **Expanded Calculation Methods & Per-Prayer Alert Matrix:** Added Moonsighting Committee, Dubai, Qatar, Kuwait, Singapore, Turkey, and Tehran presets, plus per-prayer alert modes (`Full Adhan`, `Short Chime`, `System Notification`, `Silent`), inline audio preview, fade-out control, global Quiet Mode, and 5-minute alert Snooze.
- **Holy Quran Audio Player (`QuranPage.tsx` & `src/shared/quran.ts`):** All 114 Surahs with search and Meccan/Medinan filtering, 8 renowned reciters, seek bar, speed (`0.75x–2x`), repeat, auto-next, volume/mute, persistent background playback across tabs, last-played resume persistence, and offline error recovery.

### Changed
- Modularized Electron main process into dedicated services (`electron/services/cities.ts`, `electron/services/audio-library.ts`, `electron/services/schedule-cache.ts`).
- Aligned `electron/updater.ts` state payloads strictly with `src/shared/types.ts`.
- Fixed TypeScript env typing in `scripts/dev.ts`.

---

## [1.0.0] — 2026-11-27

- Initial Algerian 58-wilayas prayer times desktop release with Dynamic-Island Adhan Notch, Floating Countdown Notch, Adhkar reminders, and `electron-updater`.

# Yusr (يُسْر)

An open-source, monochrome Windows desktop prayer companion built with Electron, TypeScript, React, and Vite. Provides accurate offline prayer schedules for major **global cities** and all **58 Algerian wilayas** (8,167 communes), a sleek **Floating Countdown Notch**, **Adhan Alert Notch**, **Adhkar Reminders**, and a built-in **Holy Quran Audio Player**.

> **Author:** Diaa Latrach  
> **License:** MIT  
> **GitHub:** https://github.com/diaa-latrach/adhan-dz

---

## Key Features

- **Monochrome Classic-Modern Design:** High-contrast Obsidian Dark and Alabaster Light themes with editorial serif & tabular numeric typography.
- **Global Cities & All 58 Algerian Wilayas:** Instant search across 8,167 Algerian places and 90+ major global cities across Europe, North America, Middle East, Maghreb, Asia, Africa, and Oceania, with automatic IP location detection, manual coordinates + IANA timezone support, and local offline schedule caching.
- **14 Calculation Conventions & Per-Prayer Controls:** Algerian Ministry (18°/17°), MWL, ISNA, Umm al-Qura, Egyptian, Karachi, Moonsighting Committee, Dubai, Qatar, Kuwait, Singapore, Turkey, Tehran, and Custom angles; Standard vs. Hanafi Asr; manual minute offsets (±30 min); and per-prayer notification modes (**Full Adhan**, **Short Chime**, **System Notification**, **Silent**).
- **Holy Quran Audio Player:** Browse and search all 114 Surahs (Meccan/Medinan filter, verse counts, Arabic & English titles), select from 8 renowned reciters (`Qaris`), seek, adjust playback speed (`0.75x–2x`), repeat/auto-next, volume/mute, and resume from your last saved position.
- **Compact Floating Notch & Alert Overlay:** Optional draggable or docked top-center countdown pill, Dynamic-Island Adhan alert notch with live audio waveform, Snooze (+5m), Mute, Fade-in/out, Post-Adhan Dua, and Iqama countdown.
- **System Tray & Auto-Update:** Clean English tray menu with quick Quiet Mode & Compact Notch toggles, plus `electron-updater` GitHub Releases integration.

---

## Development & Build

### Prerequisites

- Node.js 20+
- Windows 10/11 x64

### Commands

```bash
# Install dependencies
npm install

# Run in development mode (Vite + TypeScript + Electron)
npm run dev

# Typecheck renderer + Electron main
npm run typecheck

# Run unit tests
npm test

# Regenerate monochrome app icons & built-in audio chimes
npm run generate:assets

# Build renderer and Electron main
npm run build

# Build Windows installer + portable EXE into release/
npm run dist
```

---

## Release & Auto-Update

1. Set your GitHub coordinates in `electron-builder.yml` and `src/shared/constants.ts`.
2. Export `GH_TOKEN` in your shell with `repo` access.
3. Bump `version` in `package.json`, update `CHANGELOG.md`, and run `npm run release`.

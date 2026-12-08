<p align="center">
  <img src="public/logo.svg" alt="SLOT Logo" width="88"/>
</p>

<h1 align="center">S L O T</h1>

<p align="center">
  <strong>Offline-first desktop time-blocking &amp; focus workspace</strong>
</p>

<p align="center">
  Minimalist, cozy, zero-cloud desktop planner built with Tauri v2, Vite, React, and Tailwind CSS v4.
</p>

<br/>

<p align="center">
  <img src="docs/screenshot-planner.png" alt="SLOT Planner — Paper Theme" width="860" />
</p>

---

## Overview

**SLOT** is a standalone, completely offline desktop application for intentional day planning. There are no accounts, no cloud sync delays, and no background telemetry servers—your schedule, unscheduled inbox, recurring routines, focus history, and daily Markdown notes are stored atomically on your local disk (`slot-data.json` inside your OS AppData folder).

---

## Screenshots

<p align="center">
  <img src="docs/screenshot-timer.png" alt="SLOT Focus Timer — Dark Amber Theme" width="860" />
</p>

<p align="center">
  <img src="docs/screenshot-telemetry.png" alt="SLOT Telemetry & Desktop Preferences — Moss Theme" width="860" />
</p>

---

## Capabilities

### Visual Timeline & Stationery Details
* **Drag-to-Create & Drag-to-Move:** Click and drag directly on any empty hour slot to create a block, drag blocks across the visible week with live 15-minute drop previews, and resize with a live end-time & duration pill.
* **Unscheduled Task Inbox:** Park tasks without a fixed time in the collapsible sidebar **Inbox** (click duration pills to cycle `30m / 1h / 1.5h / 2h`), then drag them directly onto any timeline slot when ready.
* **Offline `.ics` Import:** Drag-and-drop any `.ics` / `.ical` file onto the window (or use **Telemetry → Import .ics**) to parse events offline into your local schedule with duplicate skipping and one-step undo.
* **Dot-Grid Canvas & Live Now Line:** Subtle `18px` dot-grid timeline with 30m/60m gutter ticks, a live `HH:mm` badge in the time gutter, gentle dimming of elapsed hours, and a breathing indicator on any block happening right now.
* **Smart Overlaps:** Overlapping blocks automatically split into side-by-side columns so nothing is hidden.
* **Recurring Routines:** Convert any slot to `Daily` or `Weekdays` inside the slot editor (or `/routine`), and delete either a single day (`This Day`) or the entire recurring `Series`.
* **Single-Step Undo:** Accidental deletions, `.ics` imports, or `/clear` actions can be undone immediately via `Ctrl+Z` or the floating undo toast.

### Floating Command Palette (`/` or `Ctrl+K`)
Summon the keyboard-first palette from anywhere in the app—or press `Ctrl+Shift+Space` globally on desktop—to trigger quick actions or run terminal commands:
* `/add "Deep Work" 09:00 2h #focus` — Schedule a block.
* `/inbox "Write tests" 45m #dev` — Park an unscheduled task in the Inbox.
* `/routine "Morning Coffee" 08:00 30m --daily #ritual` — Add a recurring routine.
* `/note Review PR #42` — Append a bullet to today's Markdown notebook.
* `/done "Deep Work"` / `/undone` / `/rm` — Complete, reactivate, or remove a slot.
* `/timer 50m` / `/timer start` / `/mode focus` / `/theme moss`

### Cozy Daily Notebook
Per-day collapsible Markdown drawer with `Write` and `Read` (GFM) modes, auto-focused editor, clickable `- [ ]` task checkboxes in `Read` mode, and automatic local disk persistence.

### Desk-Clock Focus Timer, Reminders & Tray
Switch to **Focus** (`2`) for a calm circular timer + signature ASCII progress bar (`[████····]`), presets (`25m`, `50m`, `1h`, `2h`), optional linked task selection, Web Audio chimes, and native OS notifications.
* **Slot Start Reminders:** Optional local desktop notification and gentle chime when a scheduled slot begins.
* **Pin Mini Desk Clock (`M`):** Shrinks the window into a `340×340` always-on-top desk widget while you work, and restores your full window when expanded (`Esc`).
* **System Tray & Silent Startup:** Closing the window hides SLOT to the tray with a live countdown tooltip, and **Launch at Startup** starts SLOT quietly in the tray ready for `Ctrl+Shift+Space`.

### Local Telemetry & Backup
Switch to **Telemetry** (`3`) for completion rate, deep focus hours logged, active completion streak, a 90-day rhythm heatmap, desktop preferences, `.ics` import, and one-click JSON backup Export/Import.

### Three Cozy Themes
* **Paper:** Warm linen & charcoal ink with terracotta accents.
* **Dark Amber:** Cozy late-night obsidian & phosphor amber.
* **Moss:** Botanical pine slate & soft sage-mint.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `/` or `Ctrl+K` | Open / toggle floating Command Palette |
| `Ctrl+Shift+Space` | Global desktop shortcut to summon SLOT & focus palette |
| `Ctrl+B` | Collapse / expand sidebar |
| `Ctrl+Z` | Undo last deleted slot, `.ics` import, routine series, or cleared day |
| `1` / `2` / `3` | Switch between **Planner**, **Focus**, and **Telemetry** |
| `T` | Jump to Today and scroll to the current hour |
| `←` / `→` | Navigate previous / next day or week in Planner |
| `Space` | Start / pause timer in Focus mode |
| `M` | Toggle Always-on-Top Mini Desk Clock in Focus mode |

---

## Architecture

* **Desktop Shell:** [Tauri v2](https://v2.tauri.app/) (Rust backend, system tray, global shortcut, native notifications, single-instance lock, registry/XDG/LaunchAgent autostart, atomic AppData JSON storage)
* **Frontend:** React 19 + TypeScript + Vite 8 (lazy-loaded Focus, Telemetry, and Markdown chunks) + Tailwind CSS v4 + `@fontsource/geist-mono` (bundled offline)
* **State & Interactions:** Zustand v5 + `@dnd-kit/core` + `date-fns` + `react-markdown`

---

## Development & Building

### Prerequisites (Desktop Build)
* **Node.js** 20+
* **Rust** (`rustup`) & **Visual Studio Build Tools** (*Desktop development with C++* on Windows)

### Commands

```bash
npm install

# Run frontend preview in browser (localStorage fallback)
npm run dev

# Run native Tauri desktop app in dev mode
npm run tauri dev

# Build standalone offline installer (.exe / .msi)
npm run tauri build
```

Push a version tag (e.g. `git tag v0.3.0 && git push origin v0.3.0`) to trigger [.github/workflows/release.yml](.github/workflows/release.yml) and generate draft release installers for Windows, macOS, and Linux.

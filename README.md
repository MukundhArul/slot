<p align="center">
  <img src="public/logo.svg" alt="SLOT Logo" width="96"/>
</p>

<h1 align="center">S L O T</h1>

<p align="center">
  <strong>Offline-first desktop time-blocking &amp; focus workspace</strong>
</p>

<p align="center">
  Minimalist, cozy, zero-cloud desktop planner built with Tauri v2, Vite, React, and Tailwind CSS v4.
</p>

---

## Overview

**SLOT** is a standalone, completely offline desktop application for intentional day planning. There are no accounts, no cloud sync delays, and no telemetry servers—your schedule, routines, focus history, and daily notes are stored atomically on your local disk (`slot-data.json` in your OS AppData folder).

---

## Capabilities

### Visual Timeline & Routines
* **Drag-to-Create & Drag-to-Move:** Click and drag directly on any hour slot to create a block, move blocks across days with live 15-minute drop previews, and resize with a live time pill.
* **Smart Overlaps & Live Now Line:** Overlapping blocks automatically split into side-by-side columns, with a live current-time line across today.
* **Recurring Routines:** Convert any slot to `Daily` or `Weekdays` from the editor (or `/routine`), and delete either a single occurrence or the entire series.
* **Single-Step Undo:** Accidental deletions or `/clear` actions can be undone via `Ctrl+Z` or the floating undo toast.

### Floating Command Palette (`/` or `Ctrl+K`)
Summon the keyboard-first palette from anywhere (`Ctrl+Shift+Space` globally on desktop) to trigger actions or run terminal commands:
* `/add "Deep Work" 09:00 2h #focus` — Schedule a block.
* `/routine "Morning Walk" 07:30 30m --daily #health` — Add a recurring routine.
* `/note Review PR #42` — Append a bullet to today's Markdown notebook.
* `/done "Deep Work"` / `/undone` / `/rm` — Complete, reactivate, or remove a slot.
* `/timer 25m` / `/timer start` / `/mode focus` / `/theme moss`

### Cozy Daily Notebook
Per-day collapsible Markdown drawer with `Write` and `Read` (GFM) modes, auto-focus, and automatic local persistence.

### Desk-Clock Focus Timer
Switch to **Focus** (`2`) for a calm circular timer + signature ASCII progress bar (`[████····]`), presets (`25m`, `50m`, `1h`, `2h`), optional linked task selection, Web Audio square-wave terminal chimes, and native OS notifications—continuing seamlessly in the system tray if you hide the window.

### Local Telemetry & Backup
Switch to **Telemetry** (`3`) for completion rate, deep focus hours logged, active streak, a 90-day productivity heatmap, and one-click JSON backup Export/Import.

### Themes
* **Paper:** Warm linen & charcoal ink.
* **Dark Amber:** Cozy late-night obsidian & phosphor amber.
* **Moss:** Botanical pine slate & soft sage-mint.

---

## Architecture

* **Desktop Shell:** [Tauri v2](https://v2.tauri.app/) (Rust backend, system tray, global shortcut, native notifications, single-instance lock, atomic AppData JSON storage)
* **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + `@fontsource/geist-mono` (bundled offline)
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

import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { listen } from '@tauri-apps/api/event';
import type { StateStorage } from 'zustand/middleware';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__ !== 'undefined';
}

export async function minimizeDesktopWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeDesktopWindow(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const win = getCurrentWindow();
  const maximized = await win.isMaximized();
  if (maximized) {
    await win.unmaximize();
    return false;
  }
  await win.maximize();
  return true;
}

export async function hideDesktopWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().hide();
}

export async function quitDesktopApp(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('quit_app');
}

export async function setDesktopMiniMode(enabled: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('set_mini_mode', { enabled });
  } catch (err) {
    console.error('Failed to toggle mini mode:', err);
  }
}

export async function updateDesktopTrayTooltip(tooltip: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('update_tray_tooltip', { tooltip });
  } catch {
    // Ignore transient tray errors
  }
}

export async function getStorageFilePath(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<string>('get_data_path');
  } catch {
    return null;
  }
}

export async function getAutostartEnabled(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    return await invoke<boolean>('get_autostart_enabled');
  } catch {
    return false;
  }
}

export async function setAutostartEnabled(enabled: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    await invoke('set_autostart_enabled', { enabled });
    return enabled;
  } catch (err) {
    console.error('Failed to update autostart:', err);
    return !enabled;
  }
}

export async function subscribeQuickFocusShortcut(handler: () => void): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const unlisten = await listen('slot://focus-cli', () => handler());
  return unlisten;
}

export async function readDesktopIcsFile(path: string): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error('Not running in desktop shell');
  }
  return await invoke<string>('read_ics_file', { path });
}

export async function subscribeTauriFileDrop(callbacks: {
  onHover: (active: boolean) => void;
  onDropIcs: (paths: string[]) => void;
}): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const unlisten = await getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload;
    if (payload.type === 'enter' || payload.type === 'over') {
      callbacks.onHover(true);
    } else if (payload.type === 'leave') {
      callbacks.onHover(false);
    } else if (payload.type === 'drop') {
      callbacks.onHover(false);
      const icsPaths = payload.paths.filter((p) => /\.(ics|ical)$/i.test(p));
      if (icsPaths.length > 0) {
        callbacks.onDropIcs(icsPaths);
      }
    }
  });
  return unlisten;
}

const LEGACY_STORAGE_KEY = 'slot-storage';
let pendingWriteTimer: ReturnType<typeof setTimeout> | null = null;
let pendingWriteValue: string | null = null;

async function flushPendingDiskWrite(): Promise<void> {
  if (pendingWriteValue === null || !isTauriRuntime()) return;
  const payload = pendingWriteValue;
  pendingWriteValue = null;
  if (pendingWriteTimer !== null) {
    clearTimeout(pendingWriteTimer);
    pendingWriteTimer = null;
  }
  try {
    await invoke('save_store_data', { payload });
  } catch (err) {
    console.error('Failed to persist desktop store to disk:', err);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    void flushPendingDiskWrite();
  });
}

/**
 * Zustand StateStorage adapter:
 * - In Tauri: reads/writes atomically to OS AppData JSON file with 250ms write coalescing.
 *   Automatically migrates legacy browser localStorage data on first desktop run.
 * - In browser preview: falls back to localStorage.
 */
export const slotDesktopStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (!isTauriRuntime()) {
      return typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
    }
    try {
      const diskData = await Promise.race<string | null>([
        invoke<string | null>('load_store_data'),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
      ]);
      if (diskData) return diskData;

      // One-time migration if user previously ran web version in same WebView
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        await invoke('save_store_data', { payload: legacy });
        return legacy;
      }
      return null;
    } catch (err) {
      console.error('Failed to read desktop store:', err);
      return window.localStorage.getItem(name);
    }
  },

  setItem: (name: string, value: string): void => {
    if (!isTauriRuntime()) {
      window.localStorage.setItem(name, value);
      return;
    }
    pendingWriteValue = value;
    if (pendingWriteTimer !== null) {
      clearTimeout(pendingWriteTimer);
    }
    pendingWriteTimer = setTimeout(() => {
      void flushPendingDiskWrite();
    }, 250);
  },

  removeItem: async (name: string): Promise<void> => {
    if (!isTauriRuntime()) {
      window.localStorage.removeItem(name);
      return;
    }
    pendingWriteValue = null;
    if (pendingWriteTimer !== null) {
      clearTimeout(pendingWriteTimer);
      pendingWriteTimer = null;
    }
    try {
      await invoke('save_store_data', { payload: '' });
    } catch (err) {
      console.error('Failed to clear desktop store:', err);
    }
  },
};

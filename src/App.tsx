import { Suspense, lazy, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  DndContext,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { format } from 'date-fns';
import { CalendarPlus } from 'lucide-react';
import TitleBar from '@/components/TitleBar';
import Sidebar from '@/components/Sidebar';
import CommandBar from '@/components/CommandBar';
import CalendarGrid from '@/components/CalendarGrid';
import TaskModal from '@/components/TaskModal';
import CommandPalette from '@/components/CommandPalette';
import Scratchpad from '@/components/Scratchpad';
import UndoToast from '@/components/UndoToast';
import { InboxItem, useCalendarStore } from '@/store/useCalendarStore';
import {
  playSlotStartChime,
  playTerminalBeep,
  sendDesktopNotification,
} from '@/lib/notifications';
import {
  readDesktopIcsFile,
  setDesktopMiniMode,
  subscribeQuickFocusShortcut,
  subscribeTauriFileDrop,
  updateDesktopTrayTooltip,
} from '@/lib/desktop';
import { parseIcsToBlocks } from '@/lib/ics';
import { timeToMinutes } from '@/lib/utils';

const FocusTimer = lazy(() => import('@/components/FocusTimer'));
const ShelfView = lazy(() => import('@/components/ShelfView'));
const StatsDashboard = lazy(() => import('@/components/StatsDashboard'));

const subscribeHydration = (onChange: () => void) =>
  useCalendarStore.persist.onFinishHydration(onChange);
const getHydratedSnapshot = () => useCalendarStore.persist.hasHydrated();

export default function App() {
  const theme = useCalendarStore((s) => s.theme);
  const appMode = useCalendarStore((s) => s.appMode);
  const miniMode = useCalendarStore((s) => s.miniMode);
  const timerIsActive = useCalendarStore((s) => s.timerIsActive);
  const timerTimeLeft = useCalendarStore((s) => s.timerTimeLeft);
  const timerMode = useCalendarStore((s) => s.timerMode);
  const activeFocusBlockId = useCalendarStore((s) => s.activeFocusBlockId);
  const remindersEnabled = useCalendarStore((s) => s.remindersEnabled);
  const tickTimer = useCalendarStore((s) => s.tickTimer);
  const setCliOpen = useCalendarStore((s) => s.setCliOpen);
  const setSidebarOpen = useCalendarStore((s) => s.setSidebarOpen);

  const hydrated = useSyncExternalStore(
    subscribeHydration,
    getHydratedSnapshot,
    getHydratedSnapshot
  );
  const [activeInboxItem, setActiveInboxItem] = useState<InboxItem | null>(null);
  const [icsDragActive, setIcsDragActive] = useState(false);

  const notifiedSlotsRef = useRef<Set<string>>(new Set());
  const reminderBootstrappedRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 3 },
    })
  );

  const handleIcsContent = useCallback((content: string, fileName: string) => {
    const parsed = parseIcsToBlocks(content);
    const store = useCalendarStore.getState();
    const count = store.importBlocks(parsed, fileName);
    if (count > 0) {
      store.setAppMode('PLANNER');
      if (parsed[0]) {
        const [y, m, d] = parsed[0].date.split('-').map(Number);
        store.setCurrentDate(new Date(y, m - 1, d));
      }
      if (store.soundEnabled) {
        playSlotStartChime();
      }
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Native Tauri .ics file drop listener
  useEffect(() => {
    const unlistenPromise = subscribeTauriFileDrop({
      onHover: (active) => setIcsDragActive(active),
      onDropIcs: (paths) => {
        void (async () => {
          for (const p of paths) {
            try {
              const content = await readDesktopIcsFile(p);
              const base = p.split(/[\\/]/).pop() || 'calendar.ics';
              handleIcsContent(content, base);
            } catch (err) {
              console.error('Failed to import dropped .ics file:', err);
            }
          }
        })();
      },
    });
    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, [handleIcsContent]);

  // Global timer tick (only allocated while timer is running)
  useEffect(() => {
    if (!timerIsActive) return;
    const interval = setInterval(() => {
      const { completedMode } = tickTimer();
      if (completedMode) {
        if (useCalendarStore.getState().soundEnabled) {
          playTerminalBeep();
        }
        void sendDesktopNotification(
          completedMode === 'FOCUS' ? 'SLOT // Focus Complete' : 'SLOT // Break Complete',
          completedMode === 'FOCUS'
            ? 'Session logged. Take a gentle 5-minute breather.'
            : 'Break finished. Ready for your next slot.'
        );
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [timerIsActive, tickTimer]);

  // Scheduled slot start reminders (20s check, skips past slots on startup)
  useEffect(() => {
    if (!hydrated || !remindersEnabled) return;

    const collectTodayItems = () => {
      const state = useCalendarStore.getState();
      const now = new Date();
      const todayStr = format(now, 'yyyy-MM-dd');
      const dow = now.getDay();
      const nowMins = now.getHours() * 60 + now.getMinutes();

      const items: { id: string; title: string; startTime: string; duration: number }[] = [];
      for (const b of state.blocks) {
        if (b.date === todayStr && !b.deleted && !b.completed) {
          items.push({ id: b.id, title: b.title, startTime: b.startTime, duration: b.duration });
        }
      }
      for (const r of state.routines) {
        const virtualId = `routine_${r.id}_${todayStr}`;
        if (
          todayStr >= r.startDate &&
          r.daysOfWeek.includes(dow) &&
          !state.blocks.some((b) => b.id === virtualId)
        ) {
          items.push({
            id: virtualId,
            title: r.title,
            startTime: r.startTime,
            duration: r.duration,
          });
        }
      }

      return { items, todayStr, nowMins, soundEnabled: state.soundEnabled };
    };

    if (!reminderBootstrappedRef.current) {
      reminderBootstrappedRef.current = true;
      const { items, todayStr, nowMins } = collectTodayItems();
      for (const item of items) {
        if (timeToMinutes(item.startTime) < nowMins) {
          notifiedSlotsRef.current.add(`${item.id}_${todayStr}_${item.startTime}`);
        }
      }
    }

    const checkReminders = () => {
      const { items, todayStr, nowMins, soundEnabled } = collectTodayItems();
      for (const item of items) {
        const startMins = timeToMinutes(item.startTime);
        const key = `${item.id}_${todayStr}_${item.startTime}`;
        if (nowMins >= startMins && nowMins <= startMins + 1 && !notifiedSlotsRef.current.has(key)) {
          notifiedSlotsRef.current.add(key);
          if (soundEnabled) {
            playSlotStartChime();
          }
          void sendDesktopNotification(
            'SLOT // Starting Now',
            `${item.title} (${item.startTime} · ${item.duration}m)`
          );
        }
      }
      if (notifiedSlotsRef.current.size > 200) {
        notifiedSlotsRef.current.clear();
      }
    };

    checkReminders();
    const interval = setInterval(checkReminders, 20000);
    return () => clearInterval(interval);
  }, [hydrated, remindersEnabled]);

  // Live desktop system tray countdown tooltip
  useEffect(() => {
    if (!timerIsActive) {
      void updateDesktopTrayTooltip('SLOT // Local Planner');
      return;
    }
    const mins = Math.floor(timerTimeLeft / 60).toString().padStart(2, '0');
    const secs = (timerTimeLeft % 60).toString().padStart(2, '0');
    const state = useCalendarStore.getState();
    const linked = activeFocusBlockId
      ? state.blocks.find((b) => b.id === activeFocusBlockId)?.title
      : undefined;
    const label = timerMode === 'FOCUS' ? 'Focus' : 'Break';
    void updateDesktopTrayTooltip(
      linked ? `SLOT · ${mins}:${secs} ${label} (${linked})` : `SLOT · ${mins}:${secs} ${label}`
    );
  }, [timerIsActive, timerTimeLeft, timerMode, activeFocusBlockId]);

  // Global keyboard shortcuts & Tauri summon
  useEffect(() => {
    const openPalette = () => {
      setCliOpen(true);
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const tag = document.activeElement?.tagName;
      const isEditingText = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCliOpen(!useCalendarStore.getState().cliOpen);
        return;
      }
      if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen(!useCalendarStore.getState().sidebarOpen);
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey && !isEditingText) {
        const s = useCalendarStore.getState();
        if (s.undoSnapshot) {
          e.preventDefault();
          s.undoLastAction();
        }
        return;
      }

      if (isEditingText) return;

      const s = useCalendarStore.getState();
      if (s.cliOpen || s.selectedBlockId) return;

      if (e.key === 'Escape' && s.miniMode) {
        s.setMiniMode(false);
        void setDesktopMiniMode(false);
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        openPalette();
      } else if (e.key === '1' && !s.miniMode) {
        s.setAppMode('PLANNER');
      } else if (e.key === '2' && !s.miniMode) {
        s.setAppMode('TIMER');
      } else if (e.key === '3' && !s.miniMode) {
        s.setAppMode('SHELF');
      } else if (e.key === '4' && !s.miniMode) {
        s.setAppMode('STATS');
      } else if (e.key.toLowerCase() === 't' && !s.miniMode) {
        s.jumpToToday();
        s.setAppMode('PLANNER');
        requestAnimationFrame(() =>
          window.dispatchEvent(new CustomEvent('slot:scroll-to-now'))
        );
      } else if (e.key.toLowerCase() === 'm' && s.appMode === 'TIMER') {
        const next = !s.miniMode;
        s.setMiniMode(next);
        void setDesktopMiniMode(next);
      } else if (e.key === 'ArrowLeft' && s.appMode === 'PLANNER' && !s.miniMode) {
        e.preventDefault();
        s.navigatePrevious();
      } else if (e.key === 'ArrowRight' && s.appMode === 'PLANNER' && !s.miniMode) {
        e.preventDefault();
        s.navigateNext();
      } else if (e.code === 'Space' && (s.appMode === 'TIMER' || s.miniMode)) {
        e.preventDefault();
        s.setTimerState({ timerIsActive: !s.timerIsActive });
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    const unlistenPromise = subscribeQuickFocusShortcut(openPalette);

    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, [setCliOpen, setSidebarOpen]);

  const handleDndStart = (event: DragStartEvent) => {
    const data = event.active.data.current;
    if (data?.kind === 'inbox' && data.item) {
      setActiveInboxItem(data.item as InboxItem);
    }
  };

  // HTML5 browser fallback for dropping .ics files when previewing outside Tauri
  const handleBrowserDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      setIcsDragActive(true);
    }
  };

  const handleBrowserDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIcsDragActive(false);
  };

  const handleBrowserDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
      /\.(ics|ical)$/i.test(f.name)
    );
    if (files.length === 0) {
      setIcsDragActive(false);
      return;
    }
    e.preventDefault();
    setIcsDragActive(false);
    void (async () => {
      for (const file of files) {
        const text = await file.text();
        handleIcsContent(text, file.name);
      }
    })();
  };

  if (!hydrated) {
    return (
      <main className="flex flex-col h-screen w-full bg-background items-center justify-center text-foreground/70 font-mono text-xs tracking-widest animate-slot-fade">
        LOADING SLOT...
      </main>
    );
  }

  return (
    <div
      onDragOver={handleBrowserDragOver}
      onDragLeave={handleBrowserDragLeave}
      onDrop={handleBrowserDrop}
      className="flex flex-col h-screen w-full overflow-hidden bg-background text-foreground relative"
    >
      <TitleBar />
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDndStart}
        onDragEnd={() => setActiveInboxItem(null)}
        onDragCancel={() => setActiveInboxItem(null)}
      >
        <main className="flex flex-row flex-1 min-h-0 w-full overflow-hidden">
          {!miniMode && <Sidebar />}
          <div className="flex flex-col flex-1 h-full min-w-0">
            {!miniMode && appMode === 'PLANNER' && <CommandBar />}

            <div className="flex-1 overflow-auto min-h-0 relative flex">
              {(miniMode || appMode === 'TIMER') && (
                <div key="TIMER" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                  <Suspense
                    fallback={
                      <div className="flex-1 flex items-center justify-center text-xs text-foreground/50">
                        Loading Focus...
                      </div>
                    }
                  >
                    <FocusTimer />
                  </Suspense>
                </div>
              )}
              {!miniMode && appMode === 'PLANNER' && (
                <div key="PLANNER" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                  <CalendarGrid />
                  <Scratchpad />
                </div>
              )}
              {!miniMode && appMode === 'SHELF' && (
                <div key="SHELF" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                  <Suspense
                    fallback={
                      <div className="flex-1 flex items-center justify-center text-xs text-foreground/50">
                        Loading Shelf...
                      </div>
                    }
                  >
                    <ShelfView />
                  </Suspense>
                </div>
              )}
              {!miniMode && appMode === 'STATS' && (
                <div key="STATS" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                  <Suspense
                    fallback={
                      <div className="flex-1 flex items-center justify-center text-xs text-foreground/50">
                        Loading Telemetry...
                      </div>
                    }
                  >
                    <StatsDashboard />
                  </Suspense>
                </div>
              )}
            </div>
          </div>
          {!miniMode && <TaskModal />}
          {!miniMode && <CommandPalette />}
          {!miniMode && <UndoToast />}
        </main>

        {/* Floating Drag Overlay for Inbox items crossed from Sidebar to Grid */}
        <DragOverlay dropAnimation={null}>
          {activeInboxItem ? (
            <div
              style={{
                backgroundColor: `color-mix(in srgb, ${activeInboxItem.color} 30%, var(--surface))`,
                borderColor: activeInboxItem.color,
                borderLeftWidth: '4px',
              }}
              className="rounded-md border px-2.5 py-1.5 text-xs font-semibold text-foreground shadow-lg flex items-center gap-2 w-48 pointer-events-none"
            >
              <span className="truncate flex-1">{activeInboxItem.title}</span>
              <span className="text-[10px] text-foreground/65 tabular-nums shrink-0">
                {activeInboxItem.duration}m
              </span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Offline .ics Drop Overlay */}
      {icsDragActive && (
        <div className="fixed inset-0 z-50 bg-background/85 flex items-center justify-center p-6 pointer-events-none animate-slot-fade">
          <div className="rounded-2xl border-2 border-dashed border-amber bg-surface px-10 py-8 flex flex-col items-center gap-2 text-center animate-slot-modal">
            <CalendarPlus className="w-8 h-8 text-amber" />
            <div className="text-sm font-bold text-foreground">Drop .ics Calendar File</div>
            <div className="text-xs text-foreground/60">
              Import events 100% offline into your local schedule
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import TitleBar from '@/components/TitleBar';
import Sidebar from '@/components/Sidebar';
import CommandBar from '@/components/CommandBar';
import CalendarGrid from '@/components/CalendarGrid';
import FocusTimer from '@/components/FocusTimer';
import StatsDashboard from '@/components/StatsDashboard';
import TaskModal from '@/components/TaskModal';
import CommandPalette from '@/components/CommandPalette';
import Scratchpad from '@/components/Scratchpad';
import UndoToast from '@/components/UndoToast';
import { useCalendarStore } from '@/store/useCalendarStore';
import { playTerminalBeep, sendDesktopNotification } from '@/lib/notifications';
import {
  setDesktopMiniMode,
  subscribeQuickFocusShortcut,
  updateDesktopTrayTooltip,
} from '@/lib/desktop';

export default function App() {
  const theme = useCalendarStore((s) => s.theme);
  const appMode = useCalendarStore((s) => s.appMode);
  const miniMode = useCalendarStore((s) => s.miniMode);
  const timerIsActive = useCalendarStore((s) => s.timerIsActive);
  const timerTimeLeft = useCalendarStore((s) => s.timerTimeLeft);
  const timerMode = useCalendarStore((s) => s.timerMode);
  const activeFocusBlockId = useCalendarStore((s) => s.activeFocusBlockId);
  const tickTimer = useCalendarStore((s) => s.tickTimer);
  const setCliOpen = useCalendarStore((s) => s.setCliOpen);
  const setSidebarOpen = useCalendarStore((s) => s.setSidebarOpen);

  const [hydrated, setHydrated] = useState(() => useCalendarStore.persist.hasHydrated());

  useEffect(() => {
    const unsub = useCalendarStore.persist.onFinishHydration(() => {
      setHydrated(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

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

  if (!hydrated) {
    return (
      <main className="flex flex-col h-screen w-full bg-background items-center justify-center text-foreground/70 font-mono text-xs tracking-widest animate-slot-fade">
        LOADING SLOT...
      </main>
    );
  }

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden bg-background text-foreground">
      <TitleBar />
      <main className="flex flex-row flex-1 min-h-0 w-full overflow-hidden">
        {!miniMode && <Sidebar />}
        <div className="flex flex-col flex-1 h-full min-w-0">
          {!miniMode && appMode === 'PLANNER' && <CommandBar />}

          <div className="flex-1 overflow-auto min-h-0 relative flex">
            {(miniMode || appMode === 'TIMER') && (
              <div key="TIMER" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                <FocusTimer />
              </div>
            )}
            {!miniMode && appMode === 'PLANNER' && (
              <div key="PLANNER" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                <CalendarGrid />
                <Scratchpad />
              </div>
            )}
            {!miniMode && appMode === 'STATS' && (
              <div key="STATS" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                <StatsDashboard />
              </div>
            )}
          </div>
        </div>
        {!miniMode && <TaskModal />}
        {!miniMode && <CommandPalette />}
        {!miniMode && <UndoToast />}
      </main>
    </div>
  );
}

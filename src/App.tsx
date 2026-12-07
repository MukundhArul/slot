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
import { subscribeQuickFocusShortcut } from '@/lib/desktop';

export default function App() {
  const theme = useCalendarStore((s) => s.theme);
  const appMode = useCalendarStore((s) => s.appMode);
  const timerIsActive = useCalendarStore((s) => s.timerIsActive);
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

      if (e.key === '/') {
        e.preventDefault();
        openPalette();
      } else if (e.key === '1') {
        s.setAppMode('PLANNER');
      } else if (e.key === '2') {
        s.setAppMode('TIMER');
      } else if (e.key === '3') {
        s.setAppMode('STATS');
      } else if (e.key.toLowerCase() === 't') {
        s.jumpToToday();
        s.setAppMode('PLANNER');
        requestAnimationFrame(() =>
          window.dispatchEvent(new CustomEvent('slot:scroll-to-now'))
        );
      } else if (e.key === 'ArrowLeft' && s.appMode === 'PLANNER') {
        e.preventDefault();
        s.navigatePrevious();
      } else if (e.key === 'ArrowRight' && s.appMode === 'PLANNER') {
        e.preventDefault();
        s.navigateNext();
      } else if (e.code === 'Space' && s.appMode === 'TIMER') {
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
        <Sidebar />
        <div className="flex flex-col flex-1 h-full min-w-0">
          {appMode === 'PLANNER' && <CommandBar />}

          <div className="flex-1 overflow-auto min-h-0 relative flex">
            {appMode === 'PLANNER' && (
              <div key="PLANNER" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                <CalendarGrid />
                <Scratchpad />
              </div>
            )}
            {appMode === 'TIMER' && (
              <div key="TIMER" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                <FocusTimer />
              </div>
            )}
            {appMode === 'STATS' && (
              <div key="STATS" className="flex-1 flex min-w-0 min-h-0 animate-slot-view">
                <StatsDashboard />
              </div>
            )}
          </div>
        </div>
        <TaskModal />
        <CommandPalette />
        <UndoToast />
      </main>
    </div>
  );
}

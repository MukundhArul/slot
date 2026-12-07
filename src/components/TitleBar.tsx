import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Minus, Square, Copy, X, EyeOff, PanelLeft, Command, NotebookPen, PinOff } from 'lucide-react';
import { AppMode, useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';
import {
  hideDesktopWindow,
  isTauriRuntime,
  minimizeDesktopWindow,
  quitDesktopApp,
  setDesktopMiniMode,
  toggleMaximizeDesktopWindow,
} from '@/lib/desktop';

const MODES: { id: AppMode; label: string }[] = [
  { id: 'PLANNER', label: 'Planner' },
  { id: 'TIMER', label: 'Focus' },
  { id: 'STATS', label: 'Telemetry' },
];

function HeaderClock({ onClickNow }: { onClickNow: () => void }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  return (
    <button
      type="button"
      onClick={onClickNow}
      className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-foreground/60 hover:text-color-amber tabular-nums font-medium px-1.5 py-0.5 rounded-md hover:bg-foreground/6 transition-colors duration-150"
      title="Jump to Today & Current Time (T)"
    >
      <span>{format(now, 'EEE d')}</span>
      <span className="opacity-40">·</span>
      <span>{format(now, 'HH:mm')}</span>
    </button>
  );
}

export default function TitleBar() {
  const {
    appMode,
    setAppMode,
    sidebarOpen,
    setSidebarOpen,
    setMobileMenuOpen,
    scratchpadOpen,
    setScratchpadOpen,
    setCliOpen,
    jumpToToday,
    miniMode,
    setMiniMode,
    timerIsActive,
    timerTimeLeft,
  } = useCalendarStore(
    useShallow((s) => ({
      appMode: s.appMode,
      setAppMode: s.setAppMode,
      sidebarOpen: s.sidebarOpen,
      setSidebarOpen: s.setSidebarOpen,
      setMobileMenuOpen: s.setMobileMenuOpen,
      scratchpadOpen: s.scratchpadOpen,
      setScratchpadOpen: s.setScratchpadOpen,
      setCliOpen: s.setCliOpen,
      jumpToToday: s.jumpToToday,
      miniMode: s.miniMode,
      setMiniMode: s.setMiniMode,
      timerIsActive: s.timerIsActive,
      timerTimeLeft: s.timerTimeLeft,
    }))
  );

  const [isMaximized, setIsMaximized] = useState(false);
  const desktop = isTauriRuntime();
  const activeIndex = Math.max(0, MODES.findIndex((m) => m.id === appMode));

  const mins = Math.floor(timerTimeLeft / 60).toString().padStart(2, '0');
  const secs = (timerTimeLeft % 60).toString().padStart(2, '0');

  if (miniMode) {
    return (
      <header
        data-tauri-drag-region
        className="h-9 border-b border-[var(--border-subtle)] bg-surface/90 flex items-center justify-between px-3 text-xs shrink-0 select-none"
      >
        <div className="flex items-center gap-2 pointer-events-none">
          <span className="w-1.5 h-1.5 rounded-full bg-color-amber" />
          <span className="font-bold tracking-[0.16em] text-[10px]">SLOT // DESK</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setMiniMode(false);
              void setDesktopMiniMode(false);
            }}
            className="p-1 rounded text-color-amber hover:bg-color-amber/15 transition-colors duration-150"
            title="Expand window"
          >
            <PinOff className="w-3.5 h-3.5" />
          </button>
          {desktop && (
            <button
              type="button"
              onClick={() => void hideDesktopWindow()}
              className="p-1 rounded text-foreground/60 hover:text-color-amber hover:bg-color-amber/10 transition-colors duration-150"
              title="Hide to tray"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>
    );
  }

  return (
    <header
      data-tauri-drag-region
      className="h-11 border-b border-[var(--border-subtle)] bg-surface/90 flex items-center justify-between px-3 text-xs shrink-0 select-none"
    >
      {/* Left: Sidebar toggle + Brand glyph + Cozy Clock */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (window.innerWidth < 768) {
              setMobileMenuOpen(true);
            } else {
              setSidebarOpen(!sidebarOpen);
            }
          }}
          className="p-1.5 rounded-md text-foreground/65 hover:text-foreground hover:bg-foreground/8 transition-colors duration-150"
          title="Toggle Sidebar (Ctrl+B)"
        >
          <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <div className="flex items-center gap-2 pointer-events-none">
          <svg
            className="w-4 h-4 theme-logo opacity-90"
            viewBox="0 0 108.89 108.89"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="18.15" width="18.15" height="18.15" />
            <rect x="18.15" y="36.3" width="18.15" height="36.3" />
            <rect x="18.15" y="90.74" width="18.15" height="18.15" />
            <rect x="72.6" width="18.15" height="18.15" />
            <rect x="72.6" y="36.3" width="18.15" height="36.3" />
            <rect x="72.6" y="90.74" width="18.15" height="18.15" />
            <rect x="0" y="18.15" width="18.15" height="18.15" />
            <rect x="36.3" y="18.15" width="36.3" height="18.15" />
            <rect x="90.74" y="18.15" width="18.15" height="18.15" />
            <rect x="0" y="72.6" width="18.15" height="18.15" />
            <rect x="36.3" y="72.6" width="36.3" height="18.15" />
            <rect x="90.74" y="72.6" width="18.15" height="18.15" />
          </svg>
          <span className="font-bold tracking-[0.18em] text-foreground text-[11px]">SLOT</span>
        </div>

        <span className="hidden lg:inline text-foreground/20">|</span>
        <HeaderClock
          onClickNow={() => {
            jumpToToday();
            setAppMode('PLANNER');
            requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('slot:scroll-to-now')));
          }}
        />

        {timerIsActive && appMode !== 'TIMER' && (
          <button
            type="button"
            onClick={() => setAppMode('TIMER')}
            className="inline-flex items-center gap-1.5 rounded-full bg-color-amber/15 border border-color-amber/40 px-2.5 py-0.5 text-[11px] font-bold text-color-amber tabular-nums hover:bg-color-amber/25 transition-colors duration-150 animate-slot-fade"
            title="Return to active Focus timer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-color-amber animate-slot-pulse" />
            {mins}:{secs}
          </button>
        )}
      </div>

      {/* Center: Fluid Sliding Segmented Control */}
      <nav
        aria-label="Workspace mode"
        className="relative grid grid-cols-3 p-0.5 rounded-lg bg-background/80 border border-[var(--border-subtle)] w-[252px] sm:w-[276px]"
      >
        <div
          aria-hidden="true"
          className="absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md bg-surface-raised border border-[var(--border-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
        />
        {MODES.map((mode) => {
          const active = appMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => setAppMode(mode.id)}
              className={`relative z-10 py-1 text-[11px] font-semibold tracking-wide transition-colors duration-150 text-center rounded-md ${
                active ? 'text-foreground' : 'text-foreground/55 hover:text-foreground/85'
              }`}
            >
              {mode.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Command Palette + Notes + Desktop Window Controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setCliOpen(true)}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-background/60 hover:border-color-amber/60 hover:text-color-amber text-foreground/75 text-[11px] font-medium transition-colors duration-150"
          title="Command Palette (/ or Ctrl+K)"
        >
          <Command className="w-3 h-3" strokeWidth={1.75} />
          <span className="hidden sm:inline">K</span>
          <span className="hidden md:inline text-foreground/35">/</span>
        </button>

        {appMode === 'PLANNER' && (
          <button
            type="button"
            onClick={() => setScratchpadOpen(!scratchpadOpen)}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors duration-150 border ${
              scratchpadOpen
                ? 'bg-color-amber/15 text-color-amber border-color-amber/40'
                : 'border-[var(--border-subtle)] bg-background/60 text-foreground/70 hover:text-foreground'
            }`}
            title="Toggle Daily Notes"
          >
            <NotebookPen className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Notes</span>
          </button>
        )}

        {desktop && (
          <div className="flex items-center gap-0.5 pl-1.5 ml-1 border-l border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => void minimizeDesktopWindow()}
              className="p-1.5 rounded-md text-foreground/60 hover:text-foreground hover:bg-foreground/10 transition-colors duration-150"
              title="Minimize"
            >
              <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => void toggleMaximizeDesktopWindow().then(setIsMaximized)}
              className="p-1.5 rounded-md text-foreground/60 hover:text-foreground hover:bg-foreground/10 transition-colors duration-150"
              title={isMaximized ? 'Restore' : 'Maximize'}
            >
              {isMaximized ? (
                <Copy className="w-3 h-3" strokeWidth={1.75} />
              ) : (
                <Square className="w-3 h-3" strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              onClick={() => void hideDesktopWindow()}
              className="p-1.5 rounded-md text-foreground/60 hover:text-color-amber hover:bg-color-amber/10 transition-colors duration-150"
              title="Hide to Tray (Ctrl+Shift+Space to summon)"
            >
              <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => void quitDesktopApp()}
              className="p-1.5 rounded-md text-foreground/60 hover:text-color-red hover:bg-color-red/12 transition-colors duration-150"
              title="Quit SLOT"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

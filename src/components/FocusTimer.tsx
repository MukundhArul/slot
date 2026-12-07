import { useMemo } from 'react';
import { format } from 'date-fns';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Pin, PinOff } from 'lucide-react';
import { useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';
import { playTerminalBeep } from '@/lib/notifications';
import { setDesktopMiniMode } from '@/lib/desktop';

const PRESETS = [
  { label: '25m', value: 25 },
  { label: '50m', value: 50 },
  { label: '1h', value: 60 },
  { label: '2h', value: 120 },
] as const;

export default function FocusTimer() {
  const {
    blocks,
    routines,
    timerTimeLeft,
    timerIsActive,
    timerMode,
    timerDuration,
    soundEnabled,
    activeFocusBlockId,
    miniMode,
    setTimerState,
    setSoundEnabled,
    setActiveFocusBlockId,
    setMiniMode,
  } = useCalendarStore(
    useShallow((s) => ({
      blocks: s.blocks,
      routines: s.routines,
      timerTimeLeft: s.timerTimeLeft,
      timerIsActive: s.timerIsActive,
      timerMode: s.timerMode,
      timerDuration: s.timerDuration,
      soundEnabled: s.soundEnabled,
      activeFocusBlockId: s.activeFocusBlockId,
      miniMode: s.miniMode,
      setTimerState: s.setTimerState,
      setSoundEnabled: s.setSoundEnabled,
      setActiveFocusBlockId: s.setActiveFocusBlockId,
      setMiniMode: s.setMiniMode,
    }))
  );

  const todayBlocks = useMemo(() => {
    const now = new Date();
    const todayStr = format(now, 'yyyy-MM-dd');
    const dow = now.getDay();
    const list = blocks.filter((b) => b.date === todayStr && !b.deleted && !b.completed);
    for (const r of routines) {
      const virtualId = `routine_${r.id}_${todayStr}`;
      if (
        todayStr >= r.startDate &&
        r.daysOfWeek.includes(dow) &&
        !blocks.some((b) => b.id === virtualId)
      ) {
        list.push({
          id: virtualId,
          title: r.title,
          description: '',
          color: r.color,
          date: todayStr,
          startTime: r.startTime,
          duration: r.duration,
          tags: r.tags,
          isRoutine: true,
          routineId: r.id,
        });
      }
    }
    return list;
  }, [blocks, routines]);

  const activeBlock = activeFocusBlockId
    ? todayBlocks.find((b) => b.id === activeFocusBlockId) ??
      blocks.find((b) => b.id === activeFocusBlockId && !b.deleted)
    : undefined;

  const toggleTimer = () => setTimerState({ timerIsActive: !timerIsActive });

  const resetTimer = () => {
    setTimerState({
      timerIsActive: false,
      timerTimeLeft: timerMode === 'FOCUS' ? timerDuration * 60 : 5 * 60,
    });
  };

  const switchMode = (newMode: 'FOCUS' | 'BREAK') => {
    setTimerState({
      timerMode: newMode,
      timerIsActive: false,
      timerTimeLeft: newMode === 'FOCUS' ? timerDuration * 60 : 5 * 60,
    });
  };

  const changeFocusDuration = (mins: number) => {
    if (timerMode === 'FOCUS') {
      setTimerState({
        timerDuration: mins,
        timerIsActive: false,
        timerTimeLeft: mins * 60,
      });
    } else {
      setTimerState({ timerDuration: mins });
    }
  };

  const toggleMiniMode = () => {
    const next = !miniMode;
    setMiniMode(next);
    void setDesktopMiniMode(next);
  };

  const minutes = Math.floor(timerTimeLeft / 60);
  const seconds = timerTimeLeft % 60;
  const totalSeconds = timerMode === 'FOCUS' ? timerDuration * 60 : 5 * 60;
  const progress =
    totalSeconds === 0 ? 0 : Math.min(1, Math.max(0, 1 - timerTimeLeft / totalSeconds));

  const ringRadius = miniMode ? 76 : 108;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeOffset = ringCircumference * (1 - progress);

  const barLength = 24;
  const filledBars = Math.floor(progress * barLength);
  const asciiBar = `[${'█'.repeat(filledBars)}${'·'.repeat(barLength - filledBars)}]`;
  const modeIndex = timerMode === 'FOCUS' ? 0 : 1;

  if (miniMode) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-background p-3 overflow-hidden select-none">
        <div className="relative flex items-center justify-center w-44 h-44">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 180 180">
            <circle
              cx="90"
              cy="90"
              r={ringRadius}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="4"
            />
            <circle
              cx="90"
              cy="90"
              r={ringRadius}
              fill="none"
              stroke={timerMode === 'FOCUS' ? 'var(--color-amber)' : 'var(--color-blue)'}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={strokeOffset}
              className="transition-[stroke-dashoffset] duration-500 ease-linear"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-foreground/55">
              {timerMode}
            </span>
            <div className="text-4xl font-bold tracking-tight tabular-nums text-foreground mt-0.5">
              {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
            </div>
            {activeBlock && (
              <span className="text-[10px] text-color-amber truncate max-w-[116px] mt-1 font-medium">
                {activeBlock.title}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 mt-2">
          <button
            type="button"
            onClick={toggleTimer}
            className="inline-flex items-center gap-1.5 rounded-md bg-foreground text-background px-4 py-1.5 text-xs font-bold hover:opacity-90 transition-opacity duration-150"
          >
            {timerIsActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {timerIsActive ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={resetTimer}
            className="p-1.5 rounded-md border border-[var(--border-subtle)] bg-surface text-foreground/75 hover:text-foreground transition-colors duration-150"
            title="Reset"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleMiniMode}
            className="p-1.5 rounded-md border border-color-amber/40 bg-color-amber/15 text-color-amber hover:bg-color-amber/25 transition-colors duration-150"
            title="Expand to full workspace"
          >
            <PinOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center bg-background p-4 md:p-8 overflow-auto">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-surface/80 p-6 md:p-10 flex flex-col items-center gap-7">
        {/* Top Row: Mode Switcher + Sound & Mini Pin */}
        <div className="w-full flex items-center justify-between gap-3">
          <div className="relative grid grid-cols-2 p-0.5 rounded-lg bg-background border border-[var(--border-subtle)] w-44">
            <div
              aria-hidden="true"
              className="absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/2)] rounded-md bg-surface-raised border border-[var(--border-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: `translateX(${modeIndex * 100}%)` }}
            />
            <button
              type="button"
              onClick={() => switchMode('FOCUS')}
              className={`relative z-10 py-1 text-xs font-semibold text-center transition-colors duration-150 ${
                timerMode === 'FOCUS' ? 'text-color-amber' : 'text-foreground/55 hover:text-foreground'
              }`}
            >
              Focus
            </button>
            <button
              type="button"
              onClick={() => switchMode('BREAK')}
              className={`relative z-10 py-1 text-xs font-semibold text-center transition-colors duration-150 ${
                timerMode === 'BREAK' ? 'text-color-blue' : 'text-foreground/55 hover:text-foreground'
              }`}
            >
              Break
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-background/60 text-foreground/70 hover:text-foreground transition-colors duration-150"
              title={soundEnabled ? 'Mute terminal chime' : 'Enable terminal chime'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={playTerminalBeep}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-background/60 text-[11px] font-medium text-foreground/65 hover:text-foreground transition-colors duration-150"
              title="Preview terminal chime"
            >
              Chime
            </button>
            <button
              type="button"
              onClick={toggleMiniMode}
              className="p-2 rounded-lg border border-[var(--border-subtle)] bg-background/60 text-foreground/70 hover:text-color-amber hover:border-color-amber/50 transition-colors duration-150"
              title="Pin Mini Desk Clock (Always on top)"
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Optional Linked Task Selector */}
        <div className="w-full">
          <select
            value={activeBlock ? activeBlock.id : ''}
            onChange={(e) => setActiveFocusBlockId(e.target.value || null)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-background/70 px-3 py-2 text-xs text-foreground/85 focus:outline-none focus:border-color-amber transition-colors duration-150"
          >
            <option value="">Free focus session (no linked slot)</option>
            {todayBlocks.map((b) => (
              <option key={b.id} value={b.id}>
                Focusing on: {b.title} ({b.startTime})
              </option>
            ))}
          </select>
        </div>

        {/* Desk Clock Ring */}
        <div className="relative flex items-center justify-center w-60 h-60">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
            <circle
              cx="120"
              cy="120"
              r={ringRadius}
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="4"
            />
            <circle
              cx="120"
              cy="120"
              r={ringRadius}
              fill="none"
              stroke={timerMode === 'FOCUS' ? 'var(--color-amber)' : 'var(--color-blue)'}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={strokeOffset}
              className="transition-[stroke-dashoffset] duration-500 ease-linear"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-5xl font-bold tracking-tight tabular-nums text-foreground">
              {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
            </div>
            <div className="mt-2 text-[11px] text-foreground/55 uppercase tracking-[0.16em] flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  timerIsActive ? 'bg-color-green animate-slot-pulse' : 'bg-foreground/30'
                }`}
              />
              {timerIsActive ? 'Running' : 'Paused'}
            </div>
          </div>
        </div>

        {/* Signature ASCII Progress Novelty */}
        <div className="text-color-amber/85 font-semibold tracking-widest text-xs select-none">
          {asciiBar}
        </div>

        {/* Duration Presets */}
        {timerMode === 'FOCUS' && (
          <div className="flex flex-wrap justify-center gap-1.5 animate-slot-fade">
            {PRESETS.map((opt) => {
              const active = timerDuration === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => changeFocusDuration(opt.value)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors duration-150 border ${
                    active
                      ? 'bg-color-amber/18 border-color-amber/50 text-color-amber font-semibold'
                      : 'bg-background/60 border-[var(--border-subtle)] text-foreground/65 hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Controls */}
        <div className="flex items-center gap-3 w-full justify-center">
          <button
            type="button"
            onClick={toggleTimer}
            className="inline-flex items-center gap-2 rounded-lg bg-foreground text-background px-6 py-2.5 text-xs font-bold tracking-wide hover:opacity-90 active:translate-y-px transition-[opacity,transform] duration-150"
          >
            {timerIsActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {timerIsActive ? 'Pause' : 'Start Session'}
          </button>
          <button
            type="button"
            onClick={resetTimer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-background/60 px-4 py-2.5 text-xs font-medium text-foreground/75 hover:text-foreground hover:border-[var(--border-strong)] transition-colors duration-150"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Play, Repeat, Trash2, X } from 'lucide-react';
import { Routine, TimeBlock, useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';
import { minutesToTime, timeToMinutes } from '@/lib/utils';
import { LEGACY_COLORS } from '@/lib/constants';

const QUICK_DURATIONS = [
  { label: '15m', mins: 15 },
  { label: '30m', mins: 30 },
  { label: '1h', mins: 60 },
  { label: '1.5h', mins: 90 },
  { label: '2h', mins: 120 },
] as const;

type RepeatMode = 'ONCE' | 'DAILY' | 'WEEKDAYS';

interface TaskModalFormProps {
  block: TimeBlock;
  onUpdate: (id: string, updates: Partial<TimeBlock>) => void;
  onRemove: (id: string) => void;
  onConvertToRoutine: (block: TimeBlock, routine: Omit<Routine, 'id'>) => void;
  onDeleteRoutineSeries: (routineId: string) => void;
  onFocusNow: (block: TimeBlock) => void;
  onClose: () => void;
}

function TaskModalForm({
  block,
  onUpdate,
  onRemove,
  onConvertToRoutine,
  onDeleteRoutineSeries,
  onFocusNow,
  onClose,
}: TaskModalFormProps) {
  const [title, setTitle] = useState(block.title);
  const [description, setDescription] = useState(block.description);
  const [date, setDate] = useState(block.date);
  const [startTime, setStartTime] = useState(block.startTime);
  const [endTime, setEndTime] = useState(() =>
    minutesToTime(timeToMinutes(block.startTime) + block.duration)
  );
  const [color, setColor] = useState(block.color || 'var(--color-amber)');
  const [tags, setTags] = useState(() => block.tags?.join(' ') || '');
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('ONCE');

  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (block.title === 'New Slot') {
      titleRef.current?.focus();
      titleRef.current?.select();
    }
  }, [block.title]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSave = () => {
    const startMins = Math.min(24 * 60 - 15, Math.max(0, timeToMinutes(startTime)));
    let endMins = timeToMinutes(endTime);
    if (endMins <= startMins) {
      endMins = Math.min(24 * 60, startMins + 15);
    }
    const duration = Math.max(15, endMins - startMins);
    const normalizedStart = minutesToTime(startMins);
    const parsedTags = tags
      .split(/\s+/)
      .map((t) => (t.startsWith('#') ? t : `#${t}`))
      .filter((t) => t !== '#');

    if (!block.isRoutine && repeatMode !== 'ONCE') {
      onConvertToRoutine(block, {
        title: title.trim() || 'Untitled Routine',
        color,
        startTime: normalizedStart,
        duration,
        daysOfWeek: repeatMode === 'WEEKDAYS' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6],
        startDate: date,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
      });
      onClose();
      return;
    }

    onUpdate(block.id, {
      title: title.trim() || 'Untitled Slot',
      description,
      date,
      startTime: normalizedStart,
      duration,
      color,
      tags: parsedTags.length > 0 ? parsedTags : undefined,
    });
    onClose();
  };

  const applyDuration = (mins: number) => {
    const startMins = timeToMinutes(startTime);
    setEndTime(minutesToTime(Math.min(24 * 60 - 1, startMins + mins)));
  };

  const currentDur = Math.max(15, timeToMinutes(endTime) - timeToMinutes(startTime));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-slot-fade"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] max-h-[90vh] overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-surface shadow-lg animate-slot-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-color-amber flex items-center gap-1.5">
            {block.isRoutine && <Repeat className="w-3.5 h-3.5" />}
            {block.isRoutine ? 'Edit Routine Slot' : 'Edit Slot'}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFocusNow(block)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-color-amber/15 text-color-amber hover:bg-color-amber/25 text-[11px] font-semibold transition-colors duration-150"
              title="Start Focus Timer with this slot"
            >
              <Play className="w-3 h-3" /> Focus
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-foreground/55 hover:text-foreground hover:bg-foreground/10 transition-colors duration-150"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-4 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-foreground/60 mb-1">
              Title
            </label>
            <input
              ref={titleRef}
              className="w-full bg-background border border-[var(--border-subtle)] rounded-md px-3 py-2 text-sm font-medium text-foreground focus:outline-none focus:border-color-amber transition-colors duration-150"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
              placeholder="What are you focusing on?"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-foreground/60 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-background border border-[var(--border-subtle)] rounded-md px-2 py-1.5 outline-none focus:border-color-amber transition-colors duration-150"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-foreground/60 mb-1">
                From
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full bg-background border border-[var(--border-subtle)] rounded-md px-2 py-1.5 outline-none focus:border-color-amber transition-colors duration-150"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-foreground/60 mb-1">
                To
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full bg-background border border-[var(--border-subtle)] rounded-md px-2 py-1.5 outline-none focus:border-color-amber transition-colors duration-150"
              />
            </div>
          </div>

          {/* Quick Duration Chips */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {QUICK_DURATIONS.map((d) => (
              <button
                key={d.mins}
                type="button"
                onClick={() => applyDuration(d.mins)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors duration-150 ${
                  currentDur === d.mins
                    ? 'bg-color-amber/18 border-color-amber/50 text-color-amber font-semibold'
                    : 'bg-background/60 border-[var(--border-subtle)] text-foreground/65 hover:text-foreground'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          {/* Repeat selector (when converting a single block into a recurring routine) */}
          {!block.isRoutine && (
            <div>
              <label className="block text-[11px] font-semibold text-foreground/60 mb-1.5">
                Repeat
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['ONCE', 'DAILY', 'WEEKDAYS'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setRepeatMode(mode)}
                    className={`py-1 rounded-md text-[11px] font-medium border transition-colors duration-150 ${
                      repeatMode === mode
                        ? 'bg-color-amber/18 border-color-amber/50 text-color-amber font-semibold'
                        : 'bg-background/60 border-[var(--border-subtle)] text-foreground/65 hover:text-foreground'
                    }`}
                  >
                    {mode === 'ONCE' ? 'Once' : mode === 'DAILY' ? 'Daily' : 'Weekdays'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-foreground/60 mb-1">
              Tags
            </label>
            <input
              className="w-full bg-background border border-[var(--border-subtle)] rounded-md px-3 py-1.5 text-foreground focus:outline-none focus:border-color-amber transition-colors duration-150"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="#deep-work #study"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-foreground/60 mb-1">
              Notes
            </label>
            <textarea
              className="w-full bg-background border border-[var(--border-subtle)] rounded-md px-3 py-2 text-foreground focus:outline-none focus:border-color-amber transition-colors duration-150 resize-none h-20"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context or checklist..."
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-foreground/60 mb-1.5">
              Color
            </label>
            <div className="flex gap-2 flex-wrap">
              {LEGACY_COLORS.map((c) => {
                const active = color === c.value;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setColor(c.value)}
                    className={`w-6 h-6 rounded-full transition-transform duration-150 border-2 ${
                      active
                        ? 'border-foreground scale-110'
                        : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.value }}
                    title={c.name}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-[var(--border-subtle)] gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onRemove(block.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-color-red hover:bg-color-red/12 transition-colors duration-150 font-medium"
                title={block.isRoutine ? 'Skip only this day' : 'Delete slot'}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {block.isRoutine ? 'This Day' : 'Delete'}
              </button>

              {block.isRoutine && block.routineId && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteRoutineSeries(block.routineId!);
                    onClose();
                  }}
                  className="px-2 py-1.5 rounded-md text-color-red/85 hover:bg-color-red/12 transition-colors duration-150 font-medium"
                  title="Delete entire recurring routine series"
                >
                  Series
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-md text-foreground/70 hover:bg-foreground/8 transition-colors duration-150 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-4 py-1.5 rounded-md bg-foreground text-background font-semibold hover:opacity-90 transition-opacity duration-150"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TaskModal() {
  const {
    blocks,
    routines,
    selectedBlockId,
    updateBlock,
    removeBlock,
    addRoutine,
    removeRoutine,
    setSelectedBlockId,
    setActiveFocusBlockId,
    setTimerState,
    setAppMode,
  } = useCalendarStore(
    useShallow((s) => ({
      blocks: s.blocks,
      routines: s.routines,
      selectedBlockId: s.selectedBlockId,
      updateBlock: s.updateBlock,
      removeBlock: s.removeBlock,
      addRoutine: s.addRoutine,
      removeRoutine: s.removeRoutine,
      setSelectedBlockId: s.setSelectedBlockId,
      setActiveFocusBlockId: s.setActiveFocusBlockId,
      setTimerState: s.setTimerState,
      setAppMode: s.setAppMode,
    }))
  );

  let block = selectedBlockId
    ? blocks.find((b) => b.id === selectedBlockId && !b.deleted)
    : undefined;
  if (!block && selectedBlockId?.startsWith('routine_')) {
    const [, routineId, dateStr] = selectedBlockId.split('_');
    const routine = routines.find((r) => r.id === routineId);
    if (routine && dateStr) {
      block = {
        id: selectedBlockId,
        title: routine.title,
        description: '',
        color: routine.color,
        date: dateStr,
        startTime: routine.startTime,
        duration: routine.duration,
        tags: routine.tags,
        isRoutine: true,
        routineId: routine.id,
      };
    }
  }
  if (!block) return null;

  const handleFocusNow = (b: TimeBlock) => {
    const dur = Math.max(5, Math.min(180, b.duration));
    setActiveFocusBlockId(b.id);
    setTimerState({
      timerMode: 'FOCUS',
      timerDuration: dur,
      timerTimeLeft: dur * 60,
      timerIsActive: true,
    });
    setSelectedBlockId(null);
    setAppMode('TIMER');
  };

  const handleConvertToRoutine = (b: TimeBlock, routine: Omit<Routine, 'id'>) => {
    addRoutine(routine);
    removeBlock(b.id);
  };

  return (
    <TaskModalForm
      key={block.id}
      block={block}
      onUpdate={updateBlock}
      onRemove={removeBlock}
      onConvertToRoutine={handleConvertToRoutine}
      onDeleteRoutineSeries={removeRoutine}
      onFocusNow={handleFocusNow}
      onClose={() => setSelectedBlockId(null)}
    />
  );
}

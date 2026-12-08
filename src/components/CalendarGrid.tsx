import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DragEndEvent,
  DragMoveEvent,
  DragStartEvent,
  useDndMonitor,
} from '@dnd-kit/core';
import { addDays, format, isSameDay, parseISO, startOfWeek } from 'date-fns';
import { InboxItem, TimeBlock as TimeBlockType, useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';
import { HOURS, HOUR_HEIGHT, MINUTE_HEIGHT } from '@/lib/constants';
import { minutesToTime, snapToGrid, timeToMinutes } from '@/lib/utils';
import TimeBlock from './TimeBlock';

interface PositionedBlock {
  block: TimeBlockType;
  colIndex: number;
  totalCols: number;
}

function layoutDayBlocks(dayBlocks: TimeBlockType[]): PositionedBlock[] {
  if (dayBlocks.length === 0) return [];
  const sorted = [...dayBlocks].sort((a, b) => {
    const diff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    return diff !== 0 ? diff : b.duration - a.duration;
  });

  const result: PositionedBlock[] = [];
  let cluster: TimeBlockType[] = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const laneEnds: number[] = [];
    const assigned: { block: TimeBlockType; lane: number }[] = [];

    for (const b of cluster) {
      const start = timeToMinutes(b.startTime);
      const end = start + Math.max(15, b.duration);
      let lane = laneEnds.findIndex((le) => le <= start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(end);
      } else {
        laneEnds[lane] = end;
      }
      assigned.push({ block: b, lane });
    }

    const totalCols = Math.max(1, laneEnds.length);
    for (const item of assigned) {
      result.push({ block: item.block, colIndex: item.lane, totalCols });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const b of sorted) {
    const start = timeToMinutes(b.startTime);
    const end = start + Math.max(15, b.duration);
    if (cluster.length > 0 && start >= clusterEnd) {
      flushCluster();
    }
    cluster.push(b);
    clusterEnd = Math.max(clusterEnd, end);
  }
  flushCluster();

  return result;
}

function formatMinutesBadge(mins: number): string {
  const h = Math.floor(mins / 60).toString().padStart(2, '0');
  const m = (mins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function getActivatorPoint(evt: Event | null): { x: number; y: number } | null {
  if (!evt) return null;
  if ('clientX' in evt && typeof (evt as MouseEvent).clientX === 'number') {
    const me = evt as MouseEvent;
    return { x: me.clientX, y: me.clientY };
  }
  if ('touches' in evt) {
    const te = evt as TouchEvent;
    if (te.touches[0]) return { x: te.touches[0].clientX, y: te.touches[0].clientY };
  }
  return null;
}

function NowLine({ topPx }: { topPx: number }) {
  return (
    <div
      aria-hidden="true"
      className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
      style={{ top: `${topPx}px`, transform: 'translateY(-50%)' }}
    >
      <span className="w-2 h-2 rounded-full bg-red -ml-1 shrink-0 animate-slot-pulse" />
      <div className="h-[1.5px] flex-1 bg-red/80" />
    </div>
  );
}

interface DraftSlot {
  dayStr: string;
  anchorMins: number;
  currentMins: number;
}

interface DropPreview {
  dayStr: string;
  startMins: number;
  duration: number;
  color: string;
  title: string;
}

export default function CalendarGrid() {
  const {
    blocks,
    routines,
    inbox,
    currentDate,
    viewMode,
    activeTagFilter,
    updateBlock,
    addBlock,
    scheduleInboxItem,
    setSelectedBlockId,
    setLastDroppedId,
  } = useCalendarStore(
    useShallow((s) => ({
      blocks: s.blocks,
      routines: s.routines,
      inbox: s.inbox,
      currentDate: s.currentDate,
      viewMode: s.viewMode,
      activeTagFilter: s.activeTagFilter,
      updateBlock: s.updateBlock,
      addBlock: s.addBlock,
      scheduleInboxItem: s.scheduleInboxItem,
      setSelectedBlockId: s.setSelectedBlockId,
      setLastDroppedId: s.setLastDroppedId,
    }))
  );

  const gridRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lastDragEndAtRef = useRef(0);
  const [draft, setDraft] = useState<DraftSlot | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
  const [minutesNow, setMinutesNow] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const GRID_OFFSET = 14;

  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setMinutesNow(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 7.5 * HOUR_HEIGHT;
    }

    const handleScrollToNow = () => {
      if (!scrollContainerRef.current) return;
      const now = new Date();
      const mins = now.getHours() * 60 + now.getMinutes();
      const targetTop = Math.max(0, mins * MINUTE_HEIGHT - 160);
      scrollContainerRef.current.scrollTo({ top: targetTop, behavior: 'smooth' });
    };

    window.addEventListener('slot:scroll-to-now', handleScrollToNow);
    return () => window.removeEventListener('slot:scroll-to-now', handleScrollToNow);
  }, []);

  const days = useMemo(() => {
    if (viewMode === 'DAY') return [currentDate];
    const start = startOfWeek(currentDate, { weekStartsOn: 0 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [currentDate, viewMode]);

  const viewKey = `${viewMode}-${format(days[0], 'yyyy-MM-dd')}`;
  const today = new Date();
  const hasTodayInView = days.some((d) => isSameDay(d, today));
  const nowTopPx = minutesNow * MINUTE_HEIGHT + GRID_OFFSET;

  const computeSnappedDrop = useCallback(
    (
      block: TimeBlockType,
      activatorEvent: Event | null,
      deltaX: number,
      deltaY: number
    ) => {
      if (!gridRef.current || !scrollContainerRef.current) return null;

      const gridRect = gridRef.current.getBoundingClientRect();
      const viewRect = scrollContainerRef.current.getBoundingClientRect();
      const pt = getActivatorPoint(activatorEvent);
      if (pt) {
        const pointerX = pt.x + deltaX;
        const pointerY = pt.y + deltaY;
        // Cancel move if dragged outside the visible timeline columns (e.g. into Sidebar or Scratchpad)
        if (
          pointerX < gridRect.left ||
          pointerX > gridRect.right ||
          pointerY < viewRect.top ||
          pointerY > viewRect.bottom
        ) {
          return null;
        }
      }

      const dayWidth = gridRect.width / days.length;
      const dayDelta = Math.round(deltaX / dayWidth);
      const minuteDelta = snapToGrid(deltaY / MINUTE_HEIGHT);

      const blockDate = parseISO(block.date);
      const rawTargetDate = addDays(blockDate, dayDelta);
      const minDateStr = format(days[0], 'yyyy-MM-dd');
      const maxDateStr = format(days[days.length - 1], 'yyyy-MM-dd');
      const rawDateStr = format(rawTargetDate, 'yyyy-MM-dd');

      // Keep drop strictly within the currently visible columns
      const clampedDateStr =
        rawDateStr < minDateStr
          ? minDateStr
          : rawDateStr > maxDateStr
            ? maxDateStr
            : rawDateStr;

      const newStartMinutes = timeToMinutes(block.startTime) + minuteDelta;
      const clampedMinutes = Math.max(0, Math.min(24 * 60 - block.duration, newStartMinutes));

      return {
        dayStr: clampedDateStr,
        startMins: clampedMinutes,
        changed: clampedDateStr !== block.date || clampedMinutes !== timeToMinutes(block.startTime),
      };
    },
    [days]
  );

  const computeInboxDrop = useCallback(
    (item: InboxItem, activatorEvent: Event | null, deltaX: number, deltaY: number) => {
      if (!gridRef.current) return null;
      const pt = getActivatorPoint(activatorEvent);
      if (!pt) return null;

      const pointerX = pt.x + deltaX;
      const pointerY = pt.y + deltaY;
      const rect = gridRef.current.getBoundingClientRect();

      if (
        pointerX < rect.left ||
        pointerX > rect.right ||
        pointerY < rect.top ||
        pointerY > rect.bottom
      ) {
        return null;
      }

      const colIdx = Math.min(
        days.length - 1,
        Math.max(0, Math.floor(((pointerX - rect.left) / rect.width) * days.length))
      );
      const rawMins = (pointerY - rect.top - GRID_OFFSET) / MINUTE_HEIGHT;
      const snappedMins = Math.max(0, Math.min(24 * 60 - item.duration, snapToGrid(rawMins)));

      return {
        dayStr: format(days[colIdx], 'yyyy-MM-dd'),
        startMins: snappedMins,
      };
    },
    [days]
  );

  useDndMonitor({
    onDragStart(event: DragStartEvent) {
      const data = event.active.data.current;
      if (data?.kind === 'inbox' && data.item) {
        const item = data.item as InboxItem;
        const snapped = computeInboxDrop(item, event.activatorEvent, 0, 0);
        if (snapped) {
          setDropPreview({
            dayStr: snapped.dayStr,
            startMins: snapped.startMins,
            duration: item.duration,
            color: item.color || 'var(--color-amber)',
            title: item.title,
          });
        }
        return;
      }
      const block = data?.block as TimeBlockType | undefined;
      if (!block) return;
      setDropPreview({
        dayStr: block.date,
        startMins: timeToMinutes(block.startTime),
        duration: block.duration,
        color: block.color || 'var(--color-amber)',
        title: block.title,
      });
    },
    onDragMove(event: DragMoveEvent) {
      const data = event.active.data.current;
      if (data?.kind === 'inbox' && data.item) {
        const item = data.item as InboxItem;
        const snapped = computeInboxDrop(item, event.activatorEvent, event.delta.x, event.delta.y);
        if (!snapped) {
          setDropPreview(null);
          return;
        }
        setDropPreview((prev) => {
          if (prev && prev.dayStr === snapped.dayStr && prev.startMins === snapped.startMins) {
            return prev;
          }
          return {
            dayStr: snapped.dayStr,
            startMins: snapped.startMins,
            duration: item.duration,
            color: item.color || 'var(--color-amber)',
            title: item.title,
          };
        });
        return;
      }

      const block = data?.block as TimeBlockType | undefined;
      if (!block) return;
      const snapped = computeSnappedDrop(block, event.activatorEvent, event.delta.x, event.delta.y);
      if (!snapped) {
        setDropPreview(null);
        return;
      }

      setDropPreview((prev) => {
        if (prev && prev.dayStr === snapped.dayStr && prev.startMins === snapped.startMins) {
          return prev;
        }
        return {
          dayStr: snapped.dayStr,
          startMins: snapped.startMins,
          duration: block.duration,
          color: block.color || 'var(--color-amber)',
          title: block.title,
        };
      });
    },
    onDragEnd(event: DragEndEvent) {
      setDropPreview(null);
      lastDragEndAtRef.current = Date.now();

      const data = event.active.data.current;
      if (data?.kind === 'inbox' && data.item) {
        const item = data.item as InboxItem;
        const snapped = computeInboxDrop(item, event.activatorEvent, event.delta.x, event.delta.y);
        if (snapped) {
          scheduleInboxItem(item.id, snapped.dayStr, minutesToTime(snapped.startMins));
        }
        return;
      }

      const block = data?.block as TimeBlockType | undefined;
      if (!block) return;

      const snapped = computeSnappedDrop(block, event.activatorEvent, event.delta.x, event.delta.y);
      if (!snapped || !snapped.changed) return;

      updateBlock(block.id, {
        date: snapped.dayStr,
        startTime: minutesToTime(snapped.startMins),
      });
      setLastDroppedId(block.id);
      setTimeout(() => {
        if (useCalendarStore.getState().lastDroppedId === block.id) {
          setLastDroppedId(null);
        }
      }, 260);
    },
    onDragCancel() {
      setDropPreview(null);
      lastDragEndAtRef.current = Date.now();
    },
  });

  const handleBlockClick = useCallback(
    (id: string) => {
      if (Date.now() - lastDragEndAtRef.current < 180) return;
      setSelectedBlockId(id);
    },
    [setSelectedBlockId]
  );

  const handleResize = useCallback(
    (id: string, newDuration: number) => {
      updateBlock(id, { duration: Math.max(15, newDuration) });
    },
    [updateBlock]
  );

  const handleColumnPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    dayStr: string
  ) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const yToMinutes = (clientY: number) => {
      const raw = (clientY - rect.top - GRID_OFFSET) / MINUTE_HEIGHT;
      return Math.max(0, Math.min(24 * 60 - 15, snapToGrid(raw)));
    };

    const anchorMins = yToMinutes(e.clientY);
    let latestMins = anchorMins;
    setDraft({ dayStr, anchorMins, currentMins: anchorMins });

    const onMove = (moveEvt: PointerEvent) => {
      latestMins = yToMinutes(moveEvt.clientY);
      setDraft({ dayStr, anchorMins, currentMins: latestMins });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDraft(null);

      const startMins = Math.min(anchorMins, latestMins);
      const endMins = Math.max(anchorMins, latestMins);
      const duration = Math.max(30, endMins - startMins === 0 ? 60 : endMins - startMins);
      const clampedStart = Math.min(startMins, 24 * 60 - duration);

      const newId = addBlock({
        title: 'New Slot',
        description: '',
        color: 'var(--color-amber)',
        date: dayStr,
        startTime: minutesToTime(clampedStart),
        duration,
      });
      setSelectedBlockId(newId);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const isFirstRunEmpty = useMemo(
    () => routines.length === 0 && inbox.length === 0 && blocks.every((b) => b.deleted),
    [blocks, routines.length, inbox.length]
  );

  return (
    <div className="flex flex-col flex-1 overflow-hidden bg-background relative">
      <div ref={scrollContainerRef} className="flex-1 overflow-auto relative flex flex-col">
        {/* Sticky Day Headers */}
        <div
          className={`flex border-b border-[var(--border-subtle)] bg-surface/95 pl-16 sticky top-0 z-30 ${
            viewMode === 'WEEK' ? 'min-w-[760px] md:min-w-0' : ''
          }`}
        >
          {days.map((day) => {
            const isToday = isSameDay(day, today);
            return (
              <div
                key={day.toISOString()}
                className={`flex-1 text-center py-2.5 border-r border-[var(--border-subtle)] text-xs font-semibold flex items-center justify-center gap-1.5 ${
                  isToday ? 'text-amber bg-amber/6' : 'text-foreground/75'
                }`}
              >
                <span className="uppercase tracking-wider">{format(day, 'EEE')}</span>
                <span
                  className={`tabular-nums px-1.5 py-0.5 rounded-full text-[11px] ${
                    isToday ? 'bg-amber text-background font-bold' : ''
                  }`}
                >
                  {format(day, 'd')}
                </span>
              </div>
            );
          })}
        </div>

        {/* Grid Body */}
        <div className={`flex-1 flex ${viewMode === 'WEEK' ? 'min-w-[760px] md:min-w-0' : ''}`}>
          {/* Time Y-Axis with 30m/60m hardware ticks and live Now badge */}
          <div
            className="w-16 relative border-r border-[var(--border-subtle)] bg-surface sticky left-0 z-20 shrink-0"
            style={{ height: `${24 * HOUR_HEIGHT + GRID_OFFSET}px` }}
          >
            {HOURS.map((hour) => (
              <div key={hour}>
                <div
                  className="absolute w-full text-[10px] text-right pr-3 font-medium text-foreground/45 tabular-nums flex items-center justify-end"
                  style={{
                    top: `${hour * HOUR_HEIGHT + GRID_OFFSET}px`,
                    transform: 'translateY(-50%)',
                  }}
                >
                  <span>{hour.toString().padStart(2, '0')}:00</span>
                  <span className="absolute right-0 w-1.5 h-px bg-[var(--border-strong)]" />
                </div>
                <div
                  className="absolute right-0 w-1 h-px bg-[var(--border-subtle)]"
                  style={{ top: `${hour * HOUR_HEIGHT + HOUR_HEIGHT / 2 + GRID_OFFSET}px` }}
                />
              </div>
            ))}

            {hasTodayInView && (
              <div
                className="absolute right-1 z-30 rounded px-1.5 py-0.5 bg-red text-background text-[9px] font-bold tabular-nums leading-none pointer-events-none"
                style={{ top: `${nowTopPx}px`, transform: 'translateY(-50%)' }}
              >
                {formatMinutesBadge(minutesNow)}
              </div>
            )}
          </div>

          {/* Day Columns */}
          <div key={viewKey} className="flex-1 flex slot-dot-grid animate-slot-view" ref={gridRef}>
            {days.map((day) => {
              const dayStr = format(day, 'yyyy-MM-dd');
              const isToday = isSameDay(day, today);

              const dayBlocks = blocks.filter((b) => {
                if (b.date !== dayStr || b.deleted) return false;
                if (activeTagFilter) return b.tags?.includes(activeTagFilter);
                return true;
              });

              routines.forEach((routine) => {
                if (dayStr >= routine.startDate && routine.daysOfWeek.includes(day.getDay())) {
                  const virtualId = `routine_${routine.id}_${dayStr}`;
                  const isMaterialized = blocks.some((b) => b.id === virtualId);
                  if (!isMaterialized) {
                    const virtualBlock: TimeBlockType = {
                      id: virtualId,
                      title: routine.title,
                      description: '',
                      color: routine.color,
                      date: dayStr,
                      startTime: routine.startTime,
                      duration: routine.duration,
                      tags: routine.tags,
                      isRoutine: true,
                      routineId: routine.id,
                    };
                    if (!activeTagFilter || virtualBlock.tags?.includes(activeTagFilter)) {
                      dayBlocks.push(virtualBlock);
                    }
                  }
                }
              });

              const positioned = layoutDayBlocks(dayBlocks);
              const activeDraft = draft && draft.dayStr === dayStr ? draft : null;
              const draftStart = activeDraft
                ? Math.min(activeDraft.anchorMins, activeDraft.currentMins)
                : 0;
              const draftEnd = activeDraft
                ? Math.max(activeDraft.anchorMins, activeDraft.currentMins)
                : 0;
              const draftDur = Math.max(30, draftEnd - draftStart);

              const activeDrop =
                dropPreview && dropPreview.dayStr === dayStr ? dropPreview : null;

              return (
                <div
                  key={dayStr}
                  onPointerDown={(e) => handleColumnPointerDown(e, dayStr)}
                  className={`flex-1 relative border-r border-[var(--border-subtle)] min-w-0 cursor-crosshair ${
                    isToday ? 'bg-amber/[0.025]' : ''
                  }`}
                  style={{ height: `${24 * HOUR_HEIGHT + GRID_OFFSET}px` }}
                >
                  {/* Hour Hairlines */}
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="absolute inset-x-0 border-t border-[var(--border-subtle)] pointer-events-none"
                      style={{
                        top: `${hour * HOUR_HEIGHT + GRID_OFFSET}px`,
                        height: `${HOUR_HEIGHT}px`,
                      }}
                    />
                  ))}

                  {/* Gentle Past-Hours Veil on Today */}
                  {isToday && (
                    <div
                      aria-hidden="true"
                      className="absolute left-0 right-0 bg-foreground/[0.032] pointer-events-none z-5"
                      style={{
                        top: `${GRID_OFFSET}px`,
                        height: `${Math.max(0, minutesNow * MINUTE_HEIGHT)}px`,
                      }}
                    />
                  )}

                  {isToday && <NowLine topPx={nowTopPx} />}

                  {/* Snapped Drop-Target Preview while dragging */}
                  {activeDrop && (
                    <div
                      aria-hidden="true"
                      className="absolute left-1 right-1 rounded-md border border-dashed pointer-events-none z-15 px-2 py-1 text-[10px] font-semibold transition-[top] duration-75 ease-out"
                      style={{
                        top: `${activeDrop.startMins * MINUTE_HEIGHT + GRID_OFFSET}px`,
                        height: `${Math.max(20, activeDrop.duration * MINUTE_HEIGHT)}px`,
                        borderColor: activeDrop.color,
                        backgroundColor: `color-mix(in srgb, ${activeDrop.color} 14%, transparent)`,
                        color: activeDrop.color,
                      }}
                    >
                      {activeDrop.title} · {minutesToTime(activeDrop.startMins)} –{' '}
                      {minutesToTime(activeDrop.startMins + activeDrop.duration)}
                    </div>
                  )}

                  {/* Drag-to-Create Ghost */}
                  {activeDraft && (
                    <div
                      className="absolute left-1 right-1 rounded-md border border-dashed border-amber bg-amber/15 pointer-events-none z-30 px-2 py-1 text-[11px] font-semibold text-amber animate-slot-fade"
                      style={{
                        top: `${draftStart * MINUTE_HEIGHT + GRID_OFFSET}px`,
                        height: `${draftDur * MINUTE_HEIGHT}px`,
                      }}
                    >
                      {minutesToTime(draftStart)} – {minutesToTime(draftStart + draftDur)}
                    </div>
                  )}

                  {/* Scheduled Blocks */}
                  {positioned.map(({ block, colIndex, totalCols }) => {
                    const bStart = timeToMinutes(block.startTime);
                    const isLiveNow =
                      isToday &&
                      !block.completed &&
                      minutesNow >= bStart &&
                      minutesNow < bStart + block.duration;

                    return (
                      <TimeBlock
                        key={block.id}
                        block={block}
                        colIndex={colIndex}
                        totalCols={totalCols}
                        isLiveNow={isLiveNow}
                        onClick={handleBlockClick}
                        onResize={handleResize}
                        timeOffset={GRID_OFFSET}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quiet First-Run Whisper */}
      {isFirstRunEmpty && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 rounded-full border border-[var(--border-subtle)] bg-surface/90 px-3.5 py-1.5 text-[11px] text-foreground/60 whitespace-nowrap animate-slot-fade">
          Drag anywhere on the timeline to slot time · Drop an .ics file · Press{' '}
          <span className="text-amber font-semibold">/</span> or{' '}
          <span className="text-amber font-semibold">Ctrl+K</span>
        </div>
      )}
    </div>
  );
}

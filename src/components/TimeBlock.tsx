import { memo, useEffect, useRef, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Check, Repeat } from 'lucide-react';
import { TimeBlock as TimeBlockType, useCalendarStore } from '@/store/useCalendarStore';
import { MINUTE_HEIGHT } from '@/lib/constants';
import { minutesToTime, snapToGrid, timeToMinutes } from '@/lib/utils';

interface TimeBlockProps {
  block: TimeBlockType;
  colIndex: number;
  totalCols: number;
  isLiveNow?: boolean;
  onClick: (id: string) => void;
  onResize: (id: string, newDuration: number) => void;
  timeOffset: number;
}

function TimeBlock({
  block,
  colIndex,
  totalCols,
  isLiveNow = false,
  onClick,
  onResize,
  timeOffset,
}: TimeBlockProps) {
  const updateBlock = useCalendarStore((state) => state.updateBlock);
  const lastCreatedId = useCalendarStore((state) => state.lastCreatedId);
  const lastDroppedId = useCalendarStore((state) => state.lastDroppedId);
  const lastCompletedId = useCalendarStore((state) => state.lastCompletedId);

  const [justCreated] = useState(() => lastCreatedId === block.id);
  const [completeFlash, setCompleteFlash] = useState(false);
  const [resizingDuration, setResizingDuration] = useState<number | null>(null);
  const prevCompletedRef = useRef(Boolean(block.completed));
  const lastResizeEndAtRef = useRef(0);

  // Trigger brief completion sheen when completed transitions false -> true
  useEffect(() => {
    const nowCompleted = Boolean(block.completed);
    if (nowCompleted && (!prevCompletedRef.current || lastCompletedId === block.id)) {
      const frame = requestAnimationFrame(() => setCompleteFlash(true));
      const timer = setTimeout(() => setCompleteFlash(false), 380);
      prevCompletedRef.current = true;
      return () => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
      };
    }
    prevCompletedRef.current = nowCompleted;
  }, [block.completed, block.id, lastCompletedId]);

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: block.id,
    data: { block },
  });

  const startMins = timeToMinutes(block.startTime);
  const topPx = startMins * MINUTE_HEIGHT + timeOffset;
  const heightPx = Math.max(20, block.duration * MINUTE_HEIGHT);
  const accent = block.color || 'var(--color-amber)';

  const widthPct = 100 / totalCols;
  const leftPct = colIndex * widthPct;

  const isDropped = lastDroppedId === block.id;

  const handlePointerDownResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    const startY = e.clientY;
    const startDuration = block.duration;
    let lastSnappedDuration = startDuration;
    setResizingDuration(startDuration);

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const deltaY = moveEvent.clientY - startY;
      const deltaMins = deltaY / MINUTE_HEIGHT;
      const newDuration = Math.max(15, snapToGrid(startDuration + deltaMins));
      if (newDuration !== lastSnappedDuration) {
        lastSnappedDuration = newDuration;
        setResizingDuration(newDuration);
        onResize(block.id, newDuration);
      }
    };

    const handlePointerUp = () => {
      lastResizeEndAtRef.current = Date.now();
      setResizingDuration(null);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const formatDurationBadge = (mins: number) => {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    if (hrs === 0) return `${rem}m`;
    if (rem === 0) return `${hrs}h`;
    return `${hrs}h ${rem}m`;
  };

  return (
    <div
      ref={setNodeRef}
      onClick={(e) => {
        e.stopPropagation();
        if (isDragging || Date.now() - lastResizeEndAtRef.current < 180) return;
        onClick(block.id);
      }}
      style={{
        position: 'absolute',
        top: `${topPx}px`,
        height: `${heightPx}px`,
        left: `calc(${leftPct}% + 3px)`,
        width: `calc(${widthPct}% - 6px)`,
        transform: CSS.Translate.toString(transform),
        zIndex: isDragging ? 50 : 10,
      }}
      className={`select-none ${isDragging ? 'cursor-grabbing' : 'cursor-pointer'} ${justCreated ? 'animate-slot-create' : 'animate-slot-block'
        } slot-contain-block`}
    >
      {/* Inner Card handles lift scale & drop settle separately from dnd-kit's translate */}
      <div
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${accent} 34%, var(--surface)) 0%, color-mix(in srgb, ${accent} 24%, var(--surface)) 100%)`,
          borderColor: isDragging
            ? accent
            : `color-mix(in srgb, ${accent} 62%, var(--border-subtle))`,
          borderLeftColor: accent,
          borderLeftWidth: '4px',
          opacity: isDragging ? 0.96 : block.completed ? 0.58 : 1,
          transform: isDragging ? 'scale(1.02)' : 'scale(1)',
        }}
        className={`relative h-full w-full rounded-md border flex flex-col overflow-hidden text-xs transition-[opacity,transform,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group ${isDragging ? 'shadow-md' : 'hover:shadow-sm'
          } ${isLiveNow ? 'ring-1 ring-amber/45' : ''} ${isDropped ? 'animate-slot-drop' : ''}`}
      >
        {/* Brief completion sheen */}
        {completeFlash && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-green/25 origin-left pointer-events-none animate-slot-complete-flash"
          />
        )}

        <div
          className="px-2 py-1.5 flex-1 min-h-0 overflow-hidden flex flex-col gap-0.5 relative z-10"
          title={`${block.title} (${block.startTime} – ${minutesToTime(startMins + block.duration)})`}
          {...attributes}
          {...listeners}
        >
          <div className={`flex gap-1.5 min-w-0 ${block.duration >= 60 ? 'items-start' : 'items-center'}`}>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                updateBlock(block.id, { completed: !block.completed });
              }}
              className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors duration-150 ${block.duration >= 60 ? 'mt-0.5' : ''
                } ${block.completed
                  ? 'bg-green border-green text-background'
                  : 'border-foreground/45 hover:border-amber bg-background/55'
                }`}
              title={block.completed ? 'Mark active' : 'Complete slot'}
            >
              {block.completed && (
                <Check className="w-2.5 h-2.5 animate-slot-check" strokeWidth={3} />
              )}
            </button>

            <span
              className={`font-semibold text-[12px] leading-tight transition-colors duration-150 ${block.duration >= 60 ? 'line-clamp-2 break-words' : 'truncate'
                } ${block.completed ? 'line-through text-foreground/60' : 'text-foreground'
                }`}
            >
              {block.title}
            </span>

            {isLiveNow && (
              <span
                className={`w-1.5 h-1.5 rounded-full bg-red animate-slot-pulse shrink-0 ml-auto ${block.duration >= 60 ? 'mt-1' : ''
                  }`}
                title="Happening now"
              />
            )}

            {block.isRoutine && (
              <Repeat
                className={`w-3 h-3 text-foreground/55 shrink-0 ${isLiveNow ? '' : 'ml-auto'} ${block.duration >= 60 ? 'mt-0.5' : ''
                  }`}
                aria-label="Routine"
              />
            )}
          </div>

          {block.duration >= 45 && (
            <div className="text-[10px] text-foreground/65 tabular-nums pl-5 font-medium">
              {block.startTime} – {minutesToTime(startMins + block.duration)}
            </div>
          )}

          {block.duration >= 45 && block.tags && block.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 pl-5 pt-0.5">
              {block.tags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    backgroundColor: `color-mix(in srgb, ${accent} 20%, var(--background))`,
                    borderColor: `color-mix(in srgb, ${accent} 45%, transparent)`,
                  }}
                  className="text-[9px] text-foreground/85 px-1.5 py-0.2 rounded border font-medium"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {block.duration >= 75 && block.description && (
            <div className="text-[11px] text-foreground/75 line-clamp-2 pl-5 pt-0.5 leading-snug">
              {block.description}
            </div>
          )}

          {block.duration >= 90 && (
            <div className="mt-auto self-end text-[9px] font-semibold tabular-nums text-foreground/45 tracking-wide">
              {formatDurationBadge(block.duration)}
            </div>
          )}
        </div>

        {/* Live Resize Time & Duration Pill */}
        {resizingDuration !== null && (
          <div className="absolute bottom-2.5 right-1.5 z-30 rounded-md bg-foreground text-background px-1.5 py-0.5 text-[10px] font-bold tabular-nums pointer-events-none animate-slot-fade">
            {minutesToTime(startMins + resizingDuration)} · {formatDurationBadge(resizingDuration)}
          </div>
        )}

        {/* Subtle Bottom Resize Grip */}
        <div
          onPointerDown={handlePointerDownResize}
          onClick={(e) => e.stopPropagation()}
          className="h-2 w-full cursor-ns-resize flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150 relative z-10"
          title="Drag to resize"
        >
          <div className="w-6 h-[2px] rounded-full bg-foreground/35" />
        </div>
      </div>
    </div>
  );
}

export default memo(TimeBlock);

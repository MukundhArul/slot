import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { ArrowUpRight, BookOpen, Check, Gamepad2, Plus, X } from 'lucide-react';
import { MediaKind, useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';

const MarkdownPreview = lazy(() => import('./MarkdownPreview'));

export default function Scratchpad() {
  const {
    scratchpads,
    currentDate,
    updateScratchpad,
    scratchpadOpen,
    setScratchpadOpen,
    mediaItems,
    dailyMediaLogs,
    addMediaItem,
    toggleMediaForDate,
    logMediaForDate,
    unlogMediaForDate,
    setAppMode,
  } = useCalendarStore(
    useShallow((s) => ({
      scratchpads: s.scratchpads,
      currentDate: s.currentDate,
      updateScratchpad: s.updateScratchpad,
      scratchpadOpen: s.scratchpadOpen,
      setScratchpadOpen: s.setScratchpadOpen,
      mediaItems: s.mediaItems,
      dailyMediaLogs: s.dailyMediaLogs,
      addMediaItem: s.addMediaItem,
      toggleMediaForDate: s.toggleMediaForDate,
      logMediaForDate: s.logMediaForDate,
      unlogMediaForDate: s.unlogMediaForDate,
      setAppMode: s.setAppMode,
    }))
  );

  const [mode, setMode] = useState<'EDIT' | 'PREVIEW'>('EDIT');
  const [pickerKind, setPickerKind] = useState<MediaKind | null>(null);
  const [pickerDraft, setPickerDraft] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const dateStr = format(currentDate, 'yyyy-MM-dd');

  const { loggedEntries, pickerCandidates, loggedIdSet } = useMemo(() => {
    const map = new Map(mediaItems.map((m) => [m.id, m]));
    const entries = (dailyMediaLogs[dateStr] || [])
      .map((e) => {
        const item = map.get(e.mediaId);
        return item ? { ...e, item } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const idSet = new Set(entries.map((e) => e.mediaId));
    const q = pickerDraft.trim().toLowerCase();
    const candidates = pickerKind
      ? mediaItems
          .filter((m) => m.kind === pickerKind && (!q || m.title.toLowerCase().includes(q)))
          .sort((a, b) => {
            const aActive = a.status === 'ACTIVE' ? 0 : 1;
            const bActive = b.status === 'ACTIVE' ? 0 : 1;
            if (aActive !== bActive) return aActive - bActive;
            return b.updatedAt - a.updatedAt;
          })
          .slice(0, 6)
      : [];

    return { loggedEntries: entries, pickerCandidates: candidates, loggedIdSet: idSet };
  }, [mediaItems, dailyMediaLogs, dateStr, pickerKind, pickerDraft]);

  useEffect(() => {
    if (scratchpadOpen && mode === 'EDIT') {
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }, [scratchpadOpen, mode]);

  if (!scratchpadOpen) return null;

  const content = scratchpads[dateStr] || '';
  const lineCount = content ? content.split('\n').length : 0;

  const handleQuickAddAndLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickerKind) return;
    const title = pickerDraft.trim();
    if (!title) return;

    const existing = mediaItems.find(
      (m) => m.kind === pickerKind && m.title.toLowerCase() === title.toLowerCase()
    );
    if (existing) {
      logMediaForDate(dateStr, existing.id);
    } else {
      const id = addMediaItem({
        kind: pickerKind,
        title,
        status: 'ACTIVE',
        color: pickerKind === 'GAME' ? 'var(--color-teal)' : 'var(--color-amber)',
      });
      logMediaForDate(dateStr, id);
    }
    setPickerDraft('');
    setPickerKind(null);
  };

  const handleToggleCheckbox = (lineNumber: number, nextChecked: boolean) => {
    const lines = content.split('\n');
    const idx = lineNumber - 1;
    if (idx < 0 || idx >= lines.length) return;
    const updated = lines[idx].replace(
      /^(\s*(?:[-*+]|\d+\.)\s+\[)[ xX](\])/,
      (_, prefix: string, suffix: string) => `${prefix}${nextChecked ? 'x' : ' '}${suffix}`
    );
    if (updated !== lines[idx]) {
      lines[idx] = updated;
      updateScratchpad(dateStr, lines.join('\n'));
    }
  };

  return (
    <aside className="absolute inset-y-0 right-0 w-full md:relative md:w-80 border-l border-[var(--border-subtle)] flex flex-col h-full bg-surface/85 z-30 shrink-0 animate-slot-drawer-right">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 shrink-0">
        <div>
          <h2 className="font-bold text-xs tracking-wide">Daily Notebook</h2>
          <p className="text-[10px] text-foreground/50">{format(currentDate, 'EEE, MMM d')}</p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-md border border-[var(--border-subtle)] bg-background/70 p-0.5 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => setMode('EDIT')}
              className={`px-2 py-0.5 rounded transition-colors duration-150 ${
                mode === 'EDIT'
                  ? 'bg-surface-raised text-foreground'
                  : 'text-foreground/55 hover:text-foreground'
              }`}
            >
              Write
            </button>
            <button
              type="button"
              onClick={() => setMode('PREVIEW')}
              className={`px-2 py-0.5 rounded transition-colors duration-150 ${
                mode === 'PREVIEW'
                  ? 'bg-surface-raised text-foreground'
                  : 'text-foreground/55 hover:text-foreground'
              }`}
            >
              Read
            </button>
          </div>

          <button
            type="button"
            onClick={() => setScratchpadOpen(false)}
            className="p-1 rounded-md text-foreground/55 hover:text-foreground hover:bg-foreground/10 transition-colors duration-150"
            title="Close notes"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle Margin Strip: Played & Read */}
      <div className="border-b border-[var(--border-subtle)] px-4 py-2 bg-background/40 flex flex-col gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {loggedEntries.map(({ item, note }) => (
            <span
              key={item.id}
              style={{
                borderLeftColor: item.color || 'var(--color-amber)',
                borderLeftWidth: '2px',
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-surface/90 px-1.5 py-0.5 text-[10px] font-medium text-foreground max-w-full"
            >
              {item.kind === 'GAME' ? (
                <Gamepad2 className="w-2.5 h-2.5 text-teal shrink-0" />
              ) : (
                <BookOpen className="w-2.5 h-2.5 text-amber shrink-0" />
              )}
              <span className="truncate max-w-[140px]" title={note ? `${item.title} (${note})` : item.title}>
                {item.title}
              </span>
              <button
                type="button"
                onClick={() => unlogMediaForDate(dateStr, item.id)}
                className="text-foreground/35 hover:text-red shrink-0"
                title="Remove from today"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}

          <button
            type="button"
            onClick={() => {
              setPickerKind(pickerKind === 'GAME' ? null : 'GAME');
              setPickerDraft('');
            }}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors duration-150 ${
              pickerKind === 'GAME'
                ? 'bg-teal/15 text-teal border-teal/40'
                : 'border-transparent text-foreground/50 hover:text-foreground hover:bg-foreground/6'
            }`}
            title="Log a game played this day"
          >
            <Gamepad2 className="w-2.5 h-2.5" />
            <span>+ Game</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPickerKind(pickerKind === 'BOOK' ? null : 'BOOK');
              setPickerDraft('');
            }}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors duration-150 ${
              pickerKind === 'BOOK'
                ? 'bg-amber/15 text-amber border-amber/40'
                : 'border-transparent text-foreground/50 hover:text-foreground hover:bg-foreground/6'
            }`}
            title="Log a book read this day"
          >
            <BookOpen className="w-2.5 h-2.5" />
            <span>+ Book</span>
          </button>

          <button
            type="button"
            onClick={() => setAppMode('SHELF')}
            className="ml-auto inline-flex items-center gap-0.5 text-[10px] text-foreground/45 hover:text-amber transition-colors duration-150"
            title="Open full Shelf"
          >
            <span>Shelf</span>
            <ArrowUpRight className="w-2.5 h-2.5" />
          </button>
        </div>

        {pickerKind && (
          <div className="flex flex-col gap-1.5 pt-1 animate-slot-fade">
            <form onSubmit={handleQuickAddAndLog} className="flex items-center gap-1">
              <input
                autoFocus
                type="text"
                value={pickerDraft}
                onChange={(e) => setPickerDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setPickerKind(null);
                    setPickerDraft('');
                  }
                }}
                placeholder={
                  pickerKind === 'GAME' ? 'Pick or add game...' : 'Pick or add book...'
                }
                maxLength={80}
                className="flex-1 min-w-0 bg-surface border border-[var(--border-subtle)] rounded px-2 py-1 text-[11px] text-foreground placeholder-foreground/40 focus:outline-none focus:border-amber"
              />
              {pickerDraft.trim() && (
                <button
                  type="submit"
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-foreground text-background text-[10px] font-semibold shrink-0"
                >
                  <Plus className="w-2.5 h-2.5" /> Log
                </button>
              )}
            </form>

            {pickerCandidates.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {pickerCandidates.map((item) => {
                  const logged = loggedIdSet.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleMediaForDate(dateStr, item.id)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] border transition-colors duration-150 ${
                        logged
                          ? 'bg-amber/18 text-amber border-amber/45 font-semibold'
                          : 'bg-surface/80 text-foreground/75 border-[var(--border-subtle)] hover:border-amber/60'
                      }`}
                    >
                      {logged && <Check className="w-2.5 h-2.5" />}
                      <span className="truncate max-w-[150px]">{item.title}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      <div key={mode} className="flex-1 overflow-auto p-4 flex flex-col min-h-0 animate-slot-fade">
        {mode === 'EDIT' ? (
          <textarea
            ref={textareaRef}
            className="w-full h-full bg-transparent border-none resize-none focus:outline-none text-[13px] leading-relaxed placeholder-foreground/35 select-text"
            placeholder="Capture a thought, rough plan, or markdown checklist for today..."
            value={content}
            onChange={(e) => updateScratchpad(dateStr, e.target.value)}
          />
        ) : (
          <Suspense
            fallback={
              <div className="text-xs text-foreground/50 animate-slot-fade">Rendering notes...</div>
            }
          >
            <MarkdownPreview content={content} onToggleLine={handleToggleCheckbox} />
          </Suspense>
        )}
      </div>

      {/* Subtle Footer */}
      <div className="px-4 py-2 border-t border-[var(--border-subtle)] text-[10px] text-foreground/45 flex justify-between tabular-nums shrink-0">
        <span>Markdown ready</span>
        <span>{lineCount} lines</span>
      </div>
    </aside>
  );
}

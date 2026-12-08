import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { X } from 'lucide-react';
import { useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';

const MarkdownPreview = lazy(() => import('./MarkdownPreview'));

export default function Scratchpad() {
  const { scratchpads, currentDate, updateScratchpad, scratchpadOpen, setScratchpadOpen } =
    useCalendarStore(
      useShallow((s) => ({
        scratchpads: s.scratchpads,
        currentDate: s.currentDate,
        updateScratchpad: s.updateScratchpad,
        scratchpadOpen: s.scratchpadOpen,
        setScratchpadOpen: s.setScratchpadOpen,
      }))
    );

  const [mode, setMode] = useState<'EDIT' | 'PREVIEW'>('EDIT');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (scratchpadOpen && mode === 'EDIT') {
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }, [scratchpadOpen, mode]);

  if (!scratchpadOpen) return null;

  const dateStr = format(currentDate, 'yyyy-MM-dd');
  const content = scratchpads[dateStr] || '';
  const lineCount = content ? content.split('\n').length : 0;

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

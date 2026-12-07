import { useState } from 'react';
import { format, addDays } from 'date-fns';
import { ChevronLeft, ChevronRight, Copy, Plus, X } from 'lucide-react';
import { useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';

export default function CommandBar() {
  const {
    currentDate,
    viewMode,
    setViewMode,
    activeTagFilter,
    setActiveTagFilter,
    navigatePrevious,
    navigateNext,
    addBlock,
    duplicateDay,
    setSelectedBlockId,
  } = useCalendarStore(
    useShallow((s) => ({
      currentDate: s.currentDate,
      viewMode: s.viewMode,
      setViewMode: s.setViewMode,
      activeTagFilter: s.activeTagFilter,
      setActiveTagFilter: s.setActiveTagFilter,
      navigatePrevious: s.navigatePrevious,
      navigateNext: s.navigateNext,
      addBlock: s.addBlock,
      duplicateDay: s.duplicateDay,
      setSelectedBlockId: s.setSelectedBlockId,
    }))
  );

  const [showDupModal, setShowDupModal] = useState(false);
  const [sourceDate, setSourceDate] = useState(() => format(currentDate, 'yyyy-MM-dd'));
  const [targetDate, setTargetDate] = useState(() => format(addDays(currentDate, 1), 'yyyy-MM-dd'));

  const openDupModal = () => {
    setSourceDate(format(currentDate, 'yyyy-MM-dd'));
    setTargetDate(format(addDays(currentDate, 1), 'yyyy-MM-dd'));
    setShowDupModal(true);
  };

  const viewIdx = viewMode === 'DAY' ? 0 : 1;

  return (
    <>
      <div className="h-12 border-b border-[var(--border-subtle)] px-4 bg-background/95 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Date Header & Navigation */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-surface/60">
            <button
              type="button"
              onClick={navigatePrevious}
              className="p-1.5 text-foreground/70 hover:text-foreground hover:bg-foreground/8 rounded-l-md transition-colors duration-150"
              title="Previous"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={navigateNext}
              className="p-1.5 text-foreground/70 hover:text-foreground hover:bg-foreground/8 rounded-r-md transition-colors duration-150"
              title="Next"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <h2 className="text-sm font-bold tracking-tight truncate pl-1">
            {viewMode === 'DAY'
              ? format(currentDate, 'EEEE, MMM d')
              : format(currentDate, 'MMMM yyyy')}
          </h2>

          {activeTagFilter && (
            <button
              type="button"
              onClick={() => setActiveTagFilter(null)}
              className="inline-flex items-center gap-1 rounded-full bg-color-amber/15 border border-color-amber/40 text-color-amber px-2.5 py-0.5 text-[11px] font-semibold hover:bg-color-amber/25 transition-colors duration-150 animate-slot-fade"
              title="Clear tag filter"
            >
              <span>{activeTagFilter}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Right: Actions & View Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openDupModal}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-surface/60 text-foreground/75 hover:text-foreground hover:border-[var(--border-strong)] text-[11px] font-medium transition-colors duration-150"
            title="Duplicate a day's blocks"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>

          {/* Fluid Sliding Day / Week Pill */}
          <div className="relative grid grid-cols-2 p-0.5 rounded-md bg-surface border border-[var(--border-subtle)] w-28">
            <div
              aria-hidden="true"
              className="absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/2)] rounded bg-background border border-[var(--border-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: `translateX(${viewIdx * 100}%)` }}
            />
            <button
              type="button"
              onClick={() => setViewMode('DAY')}
              className={`relative z-10 py-0.5 text-[11px] font-semibold text-center transition-colors duration-150 ${
                viewMode === 'DAY' ? 'text-foreground' : 'text-foreground/55 hover:text-foreground'
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode('WEEK')}
              className={`relative z-10 py-0.5 text-[11px] font-semibold text-center transition-colors duration-150 ${
                viewMode === 'WEEK' ? 'text-foreground' : 'text-foreground/55 hover:text-foreground'
              }`}
            >
              Week
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const newId = addBlock({
                title: 'New Slot',
                description: '',
                color: 'var(--color-amber)',
                date: format(currentDate, 'yyyy-MM-dd'),
                startTime: '09:00',
                duration: 60,
              });
              setSelectedBlockId(newId);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-foreground text-background px-2.5 py-1 text-[11px] font-semibold hover:opacity-90 active:translate-y-px transition-[opacity,transform] duration-150"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span className="hidden sm:inline">New Slot</span>
          </button>
        </div>
      </div>

      {/* Duplicate Day Modal */}
      {showDupModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-slot-fade"
          onClick={() => setShowDupModal(false)}
        >
          <div
            className="bg-surface border border-[var(--border-strong)] rounded-xl p-5 flex flex-col gap-4 w-full max-w-[340px] text-xs animate-slot-modal shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Duplicate Day</h3>
              <button
                type="button"
                onClick={() => setShowDupModal(false)}
                className="p-1 rounded-md text-foreground/55 hover:text-foreground hover:bg-foreground/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold text-foreground/60">From Date</label>
              <input
                type="date"
                value={sourceDate}
                onChange={(e) => setSourceDate(e.target.value)}
                className="bg-background border border-[var(--border-subtle)] rounded-md px-2.5 py-2 outline-none focus:border-color-amber transition-colors duration-150 text-foreground"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold text-foreground/60">To Date</label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="bg-background border border-[var(--border-subtle)] rounded-md px-2.5 py-2 outline-none focus:border-color-amber transition-colors duration-150 text-foreground"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setShowDupModal(false)}
                className="px-3 py-1.5 rounded-md text-foreground/70 hover:bg-foreground/8 transition-colors duration-150 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  duplicateDay(sourceDate, targetDate);
                  setShowDupModal(false);
                }}
                className="px-3 py-1.5 rounded-md bg-foreground text-background font-semibold hover:opacity-90 transition-opacity duration-150"
              >
                Duplicate
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

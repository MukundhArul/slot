import { useMemo, useState } from 'react';
import {
  startOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  format,
  addMonths,
  addDays,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Hash, Sparkles } from 'lucide-react';
import { Theme, useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';

const THEMES: { id: Theme; label: string; swatch: string; ring: string }[] = [
  { id: 'PAPER', label: 'Paper', swatch: '#F4EFE6', ring: '#D97724' },
  { id: 'DARK_AMBER', label: 'Dark Amber', swatch: '#141210', ring: '#F09338' },
  { id: 'MOSS', label: 'Moss', swatch: '#121916', ring: '#7FBF8E' },
];

export default function Sidebar() {
  const {
    blocks,
    routines,
    currentDate,
    setCurrentDate,
    jumpToToday,
    theme,
    setTheme,
    sidebarOpen,
    mobileMenuOpen,
    setMobileMenuOpen,
    activeTagFilter,
    setActiveTagFilter,
    setAppMode,
  } = useCalendarStore(
    useShallow((s) => ({
      blocks: s.blocks,
      routines: s.routines,
      currentDate: s.currentDate,
      setCurrentDate: s.setCurrentDate,
      jumpToToday: s.jumpToToday,
      theme: s.theme,
      setTheme: s.setTheme,
      sidebarOpen: s.sidebarOpen,
      mobileMenuOpen: s.mobileMenuOpen,
      setMobileMenuOpen: s.setMobileMenuOpen,
      activeTagFilter: s.activeTagFilter,
      setActiveTagFilter: s.setActiveTagFilter,
      setAppMode: s.setAppMode,
    }))
  );

  const [calendarDate, setCalendarDate] = useState(currentDate);

  const monthKey = format(calendarDate, 'yyyy-MM');
  const { monthStart, days } = useMemo(() => {
    const [year, month] = monthKey.split('-').map(Number);
    const mStart = new Date(year, month - 1, 1);
    const sDate = startOfWeek(mStart);
    const eDate = addDays(sDate, 41);
    return {
      monthStart: mStart,
      days: eachDayOfInterval({ start: sDate, end: eDate }),
    };
  }, [monthKey]);

  // Index days with blocks and collect all unique tags in O(N)
  const { busyDays, allTags, todayCount, todayDone } = useMemo(() => {
    const busy = new Set<string>();
    const tags = new Set<string>();
    const now = new Date();
    const todayStr = format(now, 'yyyy-MM-dd');
    const todayDow = now.getDay();
    let tCount = 0;
    let tDone = 0;

    for (const b of blocks) {
      if (b.deleted) continue;
      busy.add(b.date);
      if (b.date === todayStr) {
        tCount += 1;
        if (b.completed) tDone += 1;
      }
      b.tags?.forEach((t) => tags.add(t));
    }
    for (const r of routines) {
      r.tags?.forEach((t) => tags.add(t));
      if (
        todayStr >= r.startDate &&
        r.daysOfWeek.includes(todayDow) &&
        !blocks.some((b) => b.id === `routine_${r.id}_${todayStr}`)
      ) {
        tCount += 1;
      }
    }

    return {
      busyDays: busy,
      allTags: Array.from(tags).sort(),
      todayCount: tCount,
      todayDone: tDone,
    };
  }, [blocks, routines]);

  const weekDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const today = new Date();

  const asideContent = (
    <div className="flex flex-col h-full justify-between p-4 gap-5 overflow-y-auto">
      {/* Today Summary Pill */}
      <div className="flex flex-col gap-3">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-background/60 p-3 flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-foreground/50 font-semibold">
              Today&apos;s Pulse
            </div>
            <div className="text-xs font-bold mt-0.5 tabular-nums">
              {todayDone}/{todayCount} done
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              jumpToToday();
              setCalendarDate(now);
              setAppMode('PLANNER');
              setMobileMenuOpen(false);
              requestAnimationFrame(() =>
                window.dispatchEvent(new CustomEvent('slot:scroll-to-now'))
              );
            }}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-surface-raised hover:bg-amber/15 hover:text-amber border border-[var(--border-subtle)] transition-colors duration-150"
          >
            Today
          </button>
        </div>

        {/* Mini Calendar */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-background/40 p-3">
          <div className="flex justify-between items-center mb-3">
            <span className="font-bold text-xs tracking-wide">
              {format(calendarDate, 'MMMM yyyy')}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCalendarDate((d) => addMonths(d, -1))}
                className="p-1 rounded-md text-foreground/60 hover:text-foreground hover:bg-foreground/8 transition-colors duration-150"
                title="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCalendarDate((d) => addMonths(d, 1))}
                className="p-1 rounded-md text-foreground/60 hover:text-foreground hover:bg-foreground/8 transition-colors duration-150"
                title="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold mb-1.5 text-foreground/45">
            {weekDays.map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>

          <div key={monthKey} className="grid grid-cols-7 gap-1 text-center text-[11px] animate-slot-fade">
            {days.map((day, idx) => {
              const dayStr = format(day, 'yyyy-MM-dd');
              const isSelected = isSameDay(day, currentDate);
              const isToday = isSameDay(day, today);
              const isCurrentMonth = isSameMonth(day, monthStart);
              const hasBlocks = busyDays.has(dayStr);

              const circleClass = isSelected
                ? `bg-foreground text-background font-bold ${
                    hasBlocks ? 'ring-1 ring-amber ring-offset-1 ring-offset-background' : ''
                  }`
                : isToday
                  ? `bg-amber/18 text-amber font-bold ${
                      hasBlocks ? 'border border-amber' : ''
                    }`
                  : `${
                      !isCurrentMonth
                        ? 'text-foreground/30 hover:bg-foreground/5'
                        : 'text-foreground/85 hover:bg-foreground/8'
                    } ${
                      hasBlocks
                        ? !isCurrentMonth
                          ? 'border border-amber/35'
                          : 'border border-amber/65'
                        : ''
                    }`;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setCurrentDate(day);
                    setAppMode('PLANNER');
                    setMobileMenuOpen(false);
                  }}
                  className={`aspect-square rounded-full flex items-center justify-center transition-colors duration-150 tabular-nums ${circleClass}`}
                >
                  {format(day, 'd')}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tag Filters */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-background/40 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground/50 flex items-center gap-1">
              <Hash className="w-3 h-3" /> Tags
            </span>
            {activeTagFilter && (
              <button
                type="button"
                onClick={() => setActiveTagFilter(null)}
                className="text-[10px] text-amber hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          {allTags.length === 0 ? (
            <p className="text-[11px] text-foreground/45 leading-relaxed">
              Add #tags to slots to filter them here.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {allTags.map((tag) => {
                const active = activeTagFilter === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTagFilter(active ? null : tag)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors duration-150 border ${
                      active
                        ? 'bg-amber/18 text-amber border-amber/50 font-semibold'
                        : 'bg-surface/80 text-foreground/70 border-[var(--border-subtle)] hover:text-foreground'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom: Theme Switcher */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-background/40 p-3 shrink-0">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground/50 mb-2 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3" /> Atmosphere
        </div>
        <div className="flex flex-col gap-1">
          {THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-surface-raised text-foreground font-semibold border border-[var(--border-strong)]'
                    : 'text-foreground/65 hover:text-foreground hover:bg-foreground/6 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full border border-[var(--border-strong)]"
                    style={{ backgroundColor: t.swatch, boxShadow: `inset 0 0 0 2px ${t.ring}` }}
                  />
                  {t.label}
                </span>
                {active && <span className="text-[10px] text-amber">●</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile slide-over backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/45 z-30 md:hidden animate-slot-fade"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Desktop collapsible rail */}
      {sidebarOpen && (
        <aside className="hidden md:flex w-60 border-r border-[var(--border-subtle)] bg-surface/75 flex-col shrink-0 animate-slot-drawer-left">
          {asideContent}
        </aside>
      )}

      {/* Mobile slide-over drawer */}
      <aside
        className={`md:hidden fixed inset-y-0 left-0 w-64 border-r border-[var(--border-subtle)] bg-surface z-40 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {asideContent}
      </aside>
    </>
  );
}

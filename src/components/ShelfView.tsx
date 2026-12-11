import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format, subDays } from 'date-fns';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  MediaItem,
  MediaKind,
  MediaStatus,
  useCalendarStore,
} from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';
import { LEGACY_COLORS } from '@/lib/constants';

const STATUS_META: Record<
  MediaStatus,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  ACTIVE: {
    label: 'In Rotation',
    shortLabel: 'Active',
    badgeClass: 'bg-amber/15 text-amber border-amber/40',
  },
  BACKLOG: {
    label: 'Backlog',
    shortLabel: 'Backlog',
    badgeClass: 'bg-background/80 text-foreground/65 border-[var(--border-subtle)]',
  },
  DONE: {
    label: 'Finished',
    shortLabel: 'Done',
    badgeClass: 'bg-green/15 text-green border-green/40',
  },
  PAUSED: {
    label: 'Paused',
    shortLabel: 'Paused',
    badgeClass: 'bg-blue/15 text-blue border-blue/35',
  },
};

const KIND_FILTER_OPTIONS: { id: 'ALL' | MediaKind; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'GAME', label: 'Games' },
  { id: 'BOOK', label: 'Books' },
];

const STATUS_CYCLE: MediaStatus[] = ['ACTIVE', 'DONE', 'PAUSED', 'BACKLOG'];

function MediaIcon({ kind, className }: { kind: MediaKind; className?: string }) {
  return kind === 'GAME' ? (
    <Gamepad2 className={className} strokeWidth={1.75} />
  ) : (
    <BookOpen className={className} strokeWidth={1.75} />
  );
}

export default function ShelfView() {
  const {
    mediaItems,
    dailyMediaLogs,
    currentDate,
    setCurrentDate,
    jumpToToday,
    addMediaItem,
    updateMediaItem,
    removeMediaItem,
    toggleMediaForDate,
    logMediaForDate,
    unlogMediaForDate,
  } = useCalendarStore(
    useShallow((s) => ({
      mediaItems: s.mediaItems,
      dailyMediaLogs: s.dailyMediaLogs,
      currentDate: s.currentDate,
      setCurrentDate: s.setCurrentDate,
      jumpToToday: s.jumpToToday,
      addMediaItem: s.addMediaItem,
      updateMediaItem: s.updateMediaItem,
      removeMediaItem: s.removeMediaItem,
      toggleMediaForDate: s.toggleMediaForDate,
      logMediaForDate: s.logMediaForDate,
      unlogMediaForDate: s.unlogMediaForDate,
    }))
  );

  // Quick-add draft state
  const [draftKind, setDraftKind] = useState<MediaKind>('GAME');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftStatus, setDraftStatus] = useState<MediaStatus>('ACTIVE');
  const [draftColor, setDraftColor] = useState<string>('var(--color-teal)');
  const [logOnCreate, setLogOnCreate] = useState(true);

  // Filters & inspector state
  const [kindFilter, setKindFilter] = useState<'ALL' | MediaKind>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MediaStatus>('ALL');
  const [search, setSearch] = useState('');
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dateStr = format(currentDate, 'yyyy-MM-dd');
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const isToday = dateStr === todayStr;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!inspectId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMsg(null);
    }, 2200);
  };

  // Map mediaId -> history stats across all daily logs
  const { mediaMap, historyById, totalLogDays } = useMemo(() => {
    const mMap = new Map<string, MediaItem>();
    for (const item of mediaItems) {
      mMap.set(item.id, item);
    }

    const hist = new Map<
      string,
      { dates: string[]; count: number; lastDate: string | null }
    >();
    let activeDays = 0;

    const sortedDates = Object.keys(dailyMediaLogs).sort((a, b) => b.localeCompare(a));
    for (const d of sortedDates) {
      const entries = dailyMediaLogs[d] || [];
      if (entries.length > 0) activeDays += 1;
      for (const entry of entries) {
        const existing = hist.get(entry.mediaId) ?? { dates: [], count: 0, lastDate: null };
        existing.dates.push(d);
        existing.count += 1;
        if (!existing.lastDate) existing.lastDate = d;
        hist.set(entry.mediaId, existing);
      }
    }

    return { mediaMap: mMap, historyById: hist, totalLogDays: activeDays };
  }, [mediaItems, dailyMediaLogs]);

  const loggedTodayItems = useMemo(() => {
    const entries = dailyMediaLogs[dateStr] || [];
    return entries
      .map((e) => mediaMap.get(e.mediaId) ?? null)
      .filter((x): x is MediaItem => x !== null);
  }, [dailyMediaLogs, dateStr, mediaMap]);

  const loggedIdsForDate = useMemo(
    () => new Set(loggedTodayItems.map((m) => m.id)),
    [loggedTodayItems]
  );

  // 90-day horizontal rhythm (anchored cleanly to todayStr)
  const matrixDays = useMemo(() => {
    const [y, m, d] = todayStr.split('-').map(Number);
    const anchor = new Date(y, m - 1, d);
    const start = subDays(anchor, 89);
    return Array.from({ length: 90 }, (_, i) => {
      const day = addDays(start, i);
      const key = format(day, 'yyyy-MM-dd');
      const entries = dailyMediaLogs[key] || [];
      const games: string[] = [];
      const books: string[] = [];
      for (const e of entries) {
        const item = mediaMap.get(e.mediaId);
        if (!item) continue;
        if (item.kind === 'GAME') games.push(item.title);
        else books.push(item.title);
      }
      return { date: day, key, games, books };
    });
  }, [dailyMediaLogs, mediaMap, todayStr]);

  const counts = useMemo(() => {
    let active = 0;
    let done = 0;
    let games = 0;
    let books = 0;
    for (const m of mediaItems) {
      if (m.status === 'ACTIVE') active += 1;
      if (m.status === 'DONE') done += 1;
      if (m.kind === 'GAME') games += 1;
      else books += 1;
    }
    return { active, done, games, books };
  }, [mediaItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const statusOrder: Record<MediaStatus, number> = {
      ACTIVE: 0,
      PAUSED: 1,
      BACKLOG: 2,
      DONE: 3,
    };

    return mediaItems
      .filter((m) => {
        if (kindFilter !== 'ALL' && m.kind !== kindFilter) return false;
        if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
        if (
          q &&
          !m.title.toLowerCase().includes(q) &&
          !(m.notes || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aLogged = loggedIdsForDate.has(a.id) ? 0 : 1;
        const bLogged = loggedIdsForDate.has(b.id) ? 0 : 1;
        if (aLogged !== bLogged) return aLogged - bLogged;
        const sDiff = statusOrder[a.status] - statusOrder[b.status];
        if (sDiff !== 0) return sDiff;
        return b.updatedAt - a.updatedAt;
      });
  }, [mediaItems, kindFilter, statusFilter, search, loggedIdsForDate]);

  const inspectedItem = useMemo(
    () => (inspectId ? mediaItems.find((m) => m.id === inspectId) ?? null : null),
    [inspectId, mediaItems]
  );

  const handleKindDraftChange = (kind: MediaKind) => {
    setDraftKind(kind);
    if (kind === 'GAME' && draftColor === 'var(--color-amber)') {
      setDraftColor('var(--color-teal)');
    } else if (kind === 'BOOK' && draftColor === 'var(--color-teal)') {
      setDraftColor('var(--color-amber)');
    }
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title) return;

    const existing = mediaItems.find(
      (m) => m.kind === draftKind && m.title.toLowerCase() === title.toLowerCase()
    );

    if (existing) {
      if (logOnCreate) {
        logMediaForDate(dateStr, existing.id);
      }
      setInspectId(existing.id);
      setDraftTitle('');
      showToast(
        logOnCreate
          ? `"${existing.title}" already on Shelf · logged for ${format(currentDate, 'MMM d')}`
          : `"${existing.title}" is already on your Shelf`
      );
      return;
    }

    const id = addMediaItem({
      kind: draftKind,
      title,
      status: draftStatus,
      color: draftColor,
    });

    if (logOnCreate) {
      logMediaForDate(dateStr, id);
    }

    setDraftTitle('');
    showToast(
      logOnCreate
        ? `Added "${title}" & logged for ${format(currentDate, 'MMM d')}`
        : `Added "${title}" to Shelf`
    );
  };

  const kindIdx = Math.max(
    0,
    KIND_FILTER_OPTIONS.findIndex((k) => k.id === kindFilter)
  );

  return (
    <div className="flex-1 flex min-w-0 min-h-0 bg-background relative overflow-hidden">
      {/* Main Scrollable Studio Canvas */}
      <div className="flex-1 overflow-auto p-4 md:p-7">
        <div className="max-w-5xl mx-auto flex flex-col gap-5">
          {/* Header + Selected Day Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold tracking-tight text-foreground">Shelf</h2>
                {toastMsg && (
                  <span className="text-[11px] font-medium text-amber bg-amber/12 border border-amber/35 px-2 py-0.5 rounded-full animate-slot-fade">
                    {toastMsg}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-foreground/55 tabular-nums">
                {counts.active} active · {counts.done} finished · {counts.games} games · {counts.books} books · {totalLogDays} days logged
              </p>
            </div>

            {/* Day Stepper synced with Planner currentDate */}
            <div className="flex items-center gap-1.5 text-xs">
              <div className="flex items-center rounded-md border border-[var(--border-subtle)] bg-surface/75">
                <button
                  type="button"
                  onClick={() => setCurrentDate(subDays(currentDate, 1))}
                  className="p-1.5 text-foreground/70 hover:text-foreground hover:bg-foreground/8 rounded-l-md transition-colors duration-150"
                  title="Previous day"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 py-1 text-[11px] font-semibold tabular-nums">
                  {format(currentDate, 'EEE, MMM d')}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentDate(addDays(currentDate, 1))}
                  className="p-1.5 text-foreground/70 hover:text-foreground hover:bg-foreground/8 rounded-r-md transition-colors duration-150"
                  title="Next day"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {!isToday && (
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="px-2.5 py-1 rounded-md border border-amber/40 bg-amber/12 text-amber text-[11px] font-semibold hover:bg-amber/20 transition-colors duration-150"
                >
                  Today
                </button>
              )}
            </div>
          </div>

          {/* Selected Day Ledger */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-surface/70 slot-dot-grid p-4 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber">
                  {isToday ? 'Played & Read Today' : `Log · ${format(currentDate, 'MMM d, yyyy')}`}
                </span>
                <span className="text-[10px] text-foreground/50 tabular-nums">
                  ({loggedTodayItems.length})
                </span>
              </div>
              <span className="text-[10px] text-foreground/45">
                Click &quot;Log day&quot; on any card to mark this date
              </span>
            </div>

            {loggedTodayItems.length === 0 ? (
              <p className="text-xs text-foreground/50">
                Nothing logged on {format(currentDate, 'MMM d')} yet.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {loggedTodayItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      borderLeftColor: item.color || 'var(--color-amber)',
                      borderLeftWidth: '3px',
                    }}
                    className="rounded-lg border border-[var(--border-strong)] bg-background/90 px-2.5 py-1 flex items-center gap-2 text-xs animate-slot-fade"
                  >
                    <button
                      type="button"
                      onClick={() => setInspectId(item.id)}
                      className="flex items-center gap-1.5 font-semibold text-foreground hover:text-amber transition-colors duration-150"
                      title="Edit title, rating, color & impressions"
                    >
                      <MediaIcon kind={item.kind} className="w-3.5 h-3.5 text-amber shrink-0" />
                      <span>{item.title}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => unlogMediaForDate(dateStr, item.id)}
                      className="p-0.5 rounded text-foreground/40 hover:text-red transition-colors duration-150"
                      title="Remove from this day"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Simple Quick Add Bar: Kind · Title · Status · Color · Log checkbox */}
          <form
            onSubmit={handleQuickAdd}
            className="rounded-xl border border-[var(--border-subtle)] bg-surface/80 p-3 flex flex-wrap items-center gap-2.5"
          >
            <div className="flex rounded-md border border-[var(--border-subtle)] bg-background/70 p-0.5 text-[11px] font-semibold shrink-0">
              <button
                type="button"
                onClick={() => handleKindDraftChange('GAME')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition-colors duration-150 ${
                  draftKind === 'GAME'
                    ? 'bg-surface-raised text-foreground'
                    : 'text-foreground/55 hover:text-foreground'
                }`}
              >
                <Gamepad2 className="w-3 h-3" /> Game
              </button>
              <button
                type="button"
                onClick={() => handleKindDraftChange('BOOK')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition-colors duration-150 ${
                  draftKind === 'BOOK'
                    ? 'bg-surface-raised text-foreground'
                    : 'text-foreground/55 hover:text-foreground'
                }`}
              >
                <BookOpen className="w-3 h-3" /> Book
              </button>
            </div>

            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={
                draftKind === 'GAME'
                  ? 'Add a game title...'
                  : 'Add a book title...'
              }
              maxLength={90}
              className="flex-1 min-w-[180px] bg-background/70 border border-[var(--border-subtle)] rounded-md px-3 py-1.5 text-xs text-foreground placeholder-foreground/40 focus:outline-none focus:border-amber transition-colors duration-150"
            />

            <select
              value={draftStatus}
              onChange={(e) => setDraftStatus(e.target.value as MediaStatus)}
              className="bg-background/70 border border-[var(--border-subtle)] rounded-md px-2 py-1.5 text-[11px] font-medium text-foreground focus:outline-none focus:border-amber"
            >
              <option value="ACTIVE">In Rotation</option>
              <option value="BACKLOG">Backlog</option>
              <option value="DONE">Finished</option>
              <option value="PAUSED">Paused</option>
            </select>

            {/* Color dots */}
            <div className="hidden sm:flex items-center gap-1 px-1">
              {LEGACY_COLORS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setDraftColor(c.value)}
                  className={`w-3.5 h-3.5 rounded-full transition-transform ${
                    draftColor === c.value
                      ? 'ring-2 ring-foreground scale-110'
                      : 'opacity-65 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                />
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] text-foreground/75 cursor-pointer select-none px-1">
              <input
                type="checkbox"
                checked={logOnCreate}
                onChange={(e) => setLogOnCreate(e.target.checked)}
                className="accent-[var(--color-amber)] rounded"
              />
              <span>Log {isToday ? 'today' : format(currentDate, 'MMM d')}</span>
            </label>

            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md bg-foreground text-background px-3 py-1.5 text-xs font-semibold hover:opacity-90 active:translate-y-px transition-[opacity,transform] duration-150 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
              Add
            </button>
          </form>

          {/* 90-Day Horizontal Rhythm (matches Telemetry style) */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-surface/80 p-5 flex flex-col gap-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground/65">
                90-Day Rhythm
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-foreground/50">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-background border border-[var(--border-subtle)]" />
                  None
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-teal/75 border border-teal" />
                  Game
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-amber/75 border border-amber" />
                  Book
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-green border border-green" />
                  Both
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 p-0.5 -m-0.5">
              {matrixDays.map((day) => {
                const selected = day.key === dateStr;
                const hasGame = day.games.length > 0;
                const hasBook = day.books.length > 0;

                let cellStyle = 'bg-background border-[var(--border-subtle)]';
                if (hasGame && hasBook) cellStyle = 'bg-green border-green';
                else if (hasGame) cellStyle = 'bg-teal/75 border-teal';
                else if (hasBook) cellStyle = 'bg-amber/75 border-amber';

                const tooltipParts = [format(day.date, 'MMM d, yyyy')];
                if (hasGame) tooltipParts.push(`Played: ${day.games.join(', ')}`);
                if (hasBook) tooltipParts.push(`Read: ${day.books.join(', ')}`);
                if (!hasGame && !hasBook) tooltipParts.push('No media logged');

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => setCurrentDate(day.date)}
                    title={tooltipParts.join('\n')}
                    className={`w-3.5 h-3.5 rounded-[3px] border transition-colors duration-150 ${cellStyle} ${
                      selected
                        ? 'ring-2 ring-foreground/85 ring-offset-1 ring-offset-surface'
                        : 'hover:border-foreground/50'
                    }`}
                  />
                );
              })}
            </div>
          </section>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative grid grid-cols-3 p-0.5 rounded-md bg-surface border border-[var(--border-subtle)] w-48">
                <div
                  aria-hidden="true"
                  className="absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded bg-background border border-[var(--border-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `translateX(${kindIdx * 100}%)` }}
                />
                {KIND_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setKindFilter(opt.id)}
                    className={`relative z-10 py-1 text-[11px] font-semibold text-center transition-colors duration-150 ${
                      kindFilter === opt.id
                        ? 'text-foreground'
                        : 'text-foreground/55 hover:text-foreground'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(['ALL', 'ACTIVE', 'BACKLOG', 'DONE', 'PAUSED'] as const).map((st) => {
                  const active = statusFilter === st;
                  const label = st === 'ALL' ? 'All' : STATUS_META[st].label;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors duration-150 ${
                        active
                          ? 'bg-amber/15 text-amber border-amber/40 font-semibold'
                          : 'bg-surface/60 text-foreground/65 border-[var(--border-subtle)] hover:text-foreground'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-foreground/40 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter shelf..."
                className="w-full bg-surface/70 border border-[var(--border-subtle)] rounded-md pl-8 pr-7 py-1 text-xs text-foreground placeholder-foreground/40 focus:outline-none focus:border-amber transition-colors duration-150"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground/45 hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Shelf Cards Grid */}
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-surface/35 py-14 px-6 text-center flex flex-col items-center gap-2">
              <div className="flex items-center gap-2 text-amber/80">
                <Gamepad2 className="w-5 h-5" />
                <BookOpen className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-foreground/80">
                {mediaItems.length === 0 ? 'Your Shelf is empty' : 'No matching games or books'}
              </p>
              <p className="text-xs text-foreground/50 max-w-md">
                {mediaItems.length === 0
                  ? 'Add a game you are playing or a book you are reading above — or use /play and /read in the command palette anytime.'
                  : 'Try clearing the search or status filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pb-6">
              {filteredItems.map((item) => {
                const isLoggedOnDate = loggedIdsForDate.has(item.id);
                const hist = historyById.get(item.id);
                const stMeta = STATUS_META[item.status];
                const isInspected = inspectId === item.id;

                return (
                  <article
                    key={item.id}
                    style={{
                      borderLeftColor: item.color || 'var(--color-amber)',
                      borderLeftWidth: '4px',
                    }}
                    className={`group rounded-xl border bg-surface/80 p-3.5 flex flex-col justify-between gap-3 transition-colors duration-150 cursor-pointer ${
                      isInspected
                        ? 'border-amber ring-1 ring-amber/30 bg-surface'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                    onClick={() => setInspectId(item.id)}
                  >
                    <div className="flex flex-col gap-2">
                      {/* Top Row: Kind + Status Cycle + 1-Click Day Toggle */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="p-1 rounded bg-background/70 border border-[var(--border-subtle)] text-foreground/75 shrink-0">
                            <MediaIcon kind={item.kind} className="w-3.5 h-3.5" />
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const idx = STATUS_CYCLE.indexOf(item.status);
                              const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
                              updateMediaItem(item.id, { status: next });
                            }}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors duration-150 ${stMeta.badgeClass}`}
                            title="Click to cycle status"
                          >
                            {stMeta.label}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const added = toggleMediaForDate(dateStr, item.id);
                            showToast(
                              added
                                ? `Logged "${item.title}" for ${format(currentDate, 'MMM d')}`
                                : `Unlogged "${item.title}" for ${format(currentDate, 'MMM d')}`
                            );
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors duration-150 shrink-0 ${
                            isLoggedOnDate
                              ? 'bg-amber text-background border-amber'
                              : 'bg-background/70 text-foreground/65 border-[var(--border-subtle)] hover:border-amber hover:text-amber'
                          }`}
                          title={
                            isLoggedOnDate
                              ? `Logged on ${format(currentDate, 'MMM d')} — click to undo`
                              : `Log for ${format(currentDate, 'MMM d')}`
                          }
                        >
                          {isLoggedOnDate ? (
                            <>
                              <Check className="w-3 h-3" strokeWidth={2.5} />
                              <span>{isToday ? 'Logged' : format(currentDate, 'MMM d')}</span>
                            </>
                          ) : (
                            <span>Log {isToday ? 'today' : format(currentDate, 'MMM d')}</span>
                          )}
                        </button>
                      </div>

                      {/* Title & Impressions */}
                      <div>
                        <h3 className="text-sm font-bold text-foreground leading-snug line-clamp-2">
                          {item.title}
                        </h3>
                        {item.notes && (
                          <p className="text-[11px] text-foreground/60 line-clamp-2 mt-1 leading-relaxed">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Footer: Rating + Days Logged */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[10px] text-foreground/55 tabular-nums">
                      <div>
                        {item.rating ? (
                          <span className="inline-flex items-center gap-0.5 text-amber font-semibold">
                            <Star className="w-3 h-3 fill-current" />
                            {item.rating}
                          </span>
                        ) : (
                          <span className="text-foreground/35">Unrated</span>
                        )}
                      </div>

                      <span className="shrink-0">
                        {hist ? `${hist.count}d · last ${hist.lastDate?.slice(5)}` : '0d logged'}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Slide-Over Item Inspector Drawer (Title · Status · Rating · Color · Impressions) */}
      {inspectedItem && (
        <aside className="absolute inset-y-0 right-0 w-full sm:w-88 border-l border-[var(--border-subtle)] bg-surface/95 z-30 flex flex-col h-full shrink-0 animate-slot-drawer-right">
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <MediaIcon kind={inspectedItem.kind} className="w-4 h-4 text-amber shrink-0" />
              <span className="text-xs font-bold tracking-wide truncate">
                {inspectedItem.kind === 'GAME' ? 'Game' : 'Book'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setInspectId(null)}
              className="p-1 rounded-md text-foreground/55 hover:text-foreground hover:bg-foreground/10 transition-colors duration-150"
              title="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-auto p-4 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase tracking-wider font-semibold text-foreground/50">
                Title
              </label>
              <input
                type="text"
                value={inspectedItem.title}
                onChange={(e) => updateMediaItem(inspectedItem.id, { title: e.target.value })}
                onBlur={() => {
                  const trimmed = inspectedItem.title.trim();
                  if (!trimmed) {
                    updateMediaItem(inspectedItem.id, { title: 'Untitled' });
                  } else if (trimmed !== inspectedItem.title) {
                    updateMediaItem(inspectedItem.id, { title: trimmed });
                  }
                }}
                maxLength={90}
                className="w-full bg-background/80 border border-[var(--border-subtle)] rounded-md px-2.5 py-1.5 text-xs font-semibold text-foreground focus:outline-none focus:border-amber"
              />
            </div>

            {/* Status Pills */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase tracking-wider font-semibold text-foreground/50">
                Status
              </label>
              <div className="grid grid-cols-4 gap-1">
                {(['ACTIVE', 'BACKLOG', 'DONE', 'PAUSED'] as MediaStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateMediaItem(inspectedItem.id, { status: st })}
                    className={`py-1 rounded-md text-[10px] font-semibold border transition-colors duration-150 ${
                      inspectedItem.status === st
                        ? STATUS_META[st].badgeClass
                        : 'bg-background/50 text-foreground/55 border-[var(--border-subtle)] hover:text-foreground'
                    }`}
                  >
                    {STATUS_META[st].shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Rating + Color */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] uppercase tracking-wider font-semibold text-foreground/50">
                  Rating
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const filled = (inspectedItem.rating ?? 0) >= n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          updateMediaItem(inspectedItem.id, {
                            rating: inspectedItem.rating === n ? undefined : n,
                          })
                        }
                        className={`p-1 rounded transition-colors duration-150 ${
                          filled ? 'text-amber' : 'text-foreground/25 hover:text-foreground/60'
                        }`}
                        title={`${n} / 5`}
                      >
                        <Star className={`w-3.5 h-3.5 ${filled ? 'fill-current' : ''}`} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 items-end">
                <label className="text-[10px] uppercase tracking-wider font-semibold text-foreground/50">
                  Color
                </label>
                <div className="flex items-center gap-1">
                  {LEGACY_COLORS.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => updateMediaItem(inspectedItem.id, { color: c.value })}
                      className={`w-4 h-4 rounded-full transition-transform ${
                        inspectedItem.color === c.value
                          ? 'ring-2 ring-foreground scale-110'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.value }}
                      title={c.name}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Impressions */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase tracking-wider font-semibold text-foreground/50">
                Impressions
              </label>
              <textarea
                rows={4}
                value={inspectedItem.notes || ''}
                onChange={(e) =>
                  updateMediaItem(inspectedItem.id, { notes: e.target.value || undefined })
                }
                placeholder="Your thoughts, favorite moments, impressions..."
                className="w-full bg-background/80 border border-[var(--border-subtle)] rounded-md px-2.5 py-2 text-xs text-foreground placeholder-foreground/35 resize-none focus:outline-none focus:border-amber"
              />
            </div>

            {/* Logged Dates */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-semibold text-foreground/55">
                <span>Logged Days ({historyById.get(inspectedItem.id)?.count ?? 0})</span>
                <button
                  type="button"
                  onClick={() => toggleMediaForDate(dateStr, inspectedItem.id)}
                  className="text-amber hover:underline normal-case tracking-normal"
                >
                  {loggedIdsForDate.has(inspectedItem.id)
                    ? `Unlog ${format(currentDate, 'MMM d')}`
                    : `Log ${format(currentDate, 'MMM d')}`}
                </button>
              </div>

              {(historyById.get(inspectedItem.id)?.dates ?? []).length === 0 ? (
                <p className="text-[11px] text-foreground/45">No days logged yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {(historyById.get(inspectedItem.id)?.dates ?? []).map((entryDate) => (
                    <span
                      key={entryDate}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-background/55 px-2 py-0.5 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const [y, m, d] = entryDate.split('-').map(Number);
                          setCurrentDate(new Date(y, m - 1, d));
                        }}
                        className="font-medium text-foreground/85 hover:text-amber tabular-nums"
                      >
                        {entryDate}
                      </button>
                      <button
                        type="button"
                        onClick={() => unlogMediaForDate(entryDate, inspectedItem.id)}
                        className="text-foreground/35 hover:text-red"
                        title="Remove entry"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => {
                removeMediaItem(inspectedItem.id);
                setInspectId(null);
              }}
              className="inline-flex items-center gap-1.5 text-[11px] text-red/80 hover:text-red font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
            <button
              type="button"
              onClick={() => setInspectId(null)}
              className="text-[11px] text-foreground/60 hover:text-foreground font-medium"
            >
              Done
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}

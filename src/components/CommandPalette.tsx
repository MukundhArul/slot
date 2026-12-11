import { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Terminal, ArrowRight, Sparkles } from 'lucide-react';
import { AppMode, Theme, useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';

type QuickAction = {
  id: string;
  label: string;
  hint: string;
  commandText?: string;
  run: () => string;
};

export default function CommandPalette() {
  const {
    cliOpen,
    setCliOpen,
    currentDate,
    blocks,
    routines,
    addBlock,
    addRoutine,
    addInboxItem,
    updateBlock,
    removeBlock,
    clearDay,
    setAppMode,
    setViewMode,
    setTheme,
    setActiveTagFilter,
    setTimerState,
    timerMode,
    timerDuration,
    navigatePrevious,
    navigateNext,
    jumpToToday,
    scratchpads,
    updateScratchpad,
    scratchpadOpen,
    setScratchpadOpen,
    mediaItems,
    addMediaItem,
    logMediaForDate,
  } = useCalendarStore(
    useShallow((s) => ({
      cliOpen: s.cliOpen,
      setCliOpen: s.setCliOpen,
      currentDate: s.currentDate,
      blocks: s.blocks,
      routines: s.routines,
      addBlock: s.addBlock,
      addRoutine: s.addRoutine,
      addInboxItem: s.addInboxItem,
      updateBlock: s.updateBlock,
      removeBlock: s.removeBlock,
      clearDay: s.clearDay,
      setAppMode: s.setAppMode,
      setViewMode: s.setViewMode,
      setTheme: s.setTheme,
      setActiveTagFilter: s.setActiveTagFilter,
      setTimerState: s.setTimerState,
      timerMode: s.timerMode,
      timerDuration: s.timerDuration,
      navigatePrevious: s.navigatePrevious,
      navigateNext: s.navigateNext,
      jumpToToday: s.jumpToToday,
      scratchpads: s.scratchpads,
      updateScratchpad: s.updateScratchpad,
      scratchpadOpen: s.scratchpadOpen,
      setScratchpadOpen: s.setScratchpadOpen,
      mediaItems: s.mediaItems,
      addMediaItem: s.addMediaItem,
      logMediaForDate: s.logMediaForDate,
    }))
  );

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cliOpen) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [cliOpen]);

  const quickActions = useMemo<QuickAction[]>(() => {
    const todayStr = format(currentDate, 'yyyy-MM-dd');
    return [
      {
        id: 'add-template',
        label: 'Schedule a new slot',
        hint: '/add "Deep Work" 14:00 1h #focus',
        commandText: '/add "" 14:00 1h',
        run: () => 'FILL TEMPLATE IN PROMPT ABOVE',
      },
      {
        id: 'inbox-template',
        label: 'Park task in Inbox',
        hint: '/inbox "Write tests" 45m #dev',
        commandText: '/inbox "" 1h',
        run: () => 'FILL TEMPLATE IN PROMPT ABOVE',
      },
      {
        id: 'routine-template',
        label: 'Create daily routine',
        hint: '/routine "Morning Walk" 07:30 30m --daily',
        commandText: '/routine "" 08:00 30m --daily',
        run: () => 'FILL TEMPLATE IN PROMPT ABOVE',
      },
      {
        id: 'timer-25',
        label: 'Start 25m Focus session',
        hint: 'Focus Timer',
        run: () => {
          setTimerState({
            timerMode: 'FOCUS',
            timerDuration: 25,
            timerTimeLeft: 25 * 60,
            timerIsActive: true,
          });
          setAppMode('TIMER');
          setCliOpen(false);
          return 'FOCUS TIMER STARTED (25M)';
        },
      },
      {
        id: 'toggle-notes',
        label: scratchpadOpen ? "Close today's notes" : "Open today's notes",
        hint: `Scratchpad · ${todayStr}`,
        run: () => {
          setScratchpadOpen(!scratchpadOpen);
          setAppMode('PLANNER');
          setCliOpen(false);
          return scratchpadOpen ? 'NOTES CLOSED' : 'NOTES OPENED';
        },
      },
      {
        id: 'jump-today',
        label: 'Jump to Today',
        hint: '/today',
        run: () => {
          jumpToToday();
          setAppMode('PLANNER');
          setCliOpen(false);
          return 'JUMPED TO TODAY';
        },
      },
      {
        id: 'view-day',
        label: 'Switch to Day view',
        hint: '/view day',
        run: () => {
          setViewMode('DAY');
          setAppMode('PLANNER');
          setCliOpen(false);
          return 'DAY VIEW';
        },
      },
      {
        id: 'view-week',
        label: 'Switch to Week view',
        hint: '/view week',
        run: () => {
          setViewMode('WEEK');
          setAppMode('PLANNER');
          setCliOpen(false);
          return 'WEEK VIEW';
        },
      },
      {
        id: 'theme-paper',
        label: 'Theme → Paper (Warm Linen)',
        hint: '/theme paper',
        run: () => {
          setTheme('PAPER');
          setCliOpen(false);
          return 'THEME: PAPER';
        },
      },
      {
        id: 'theme-amber',
        label: 'Theme → Dark Amber (Cozy CRT)',
        hint: '/theme dark_amber',
        run: () => {
          setTheme('DARK_AMBER');
          setCliOpen(false);
          return 'THEME: DARK AMBER';
        },
      },
      {
        id: 'theme-moss',
        label: 'Theme → Moss (Botanical Pine)',
        hint: '/theme moss',
        run: () => {
          setTheme('MOSS');
          setCliOpen(false);
          return 'THEME: MOSS';
        },
      },
      {
        id: 'play-template',
        label: 'Log game played today',
        hint: '/play "Hades II" 90m',
        commandText: '/play ""',
        run: () => 'FILL TEMPLATE IN PROMPT ABOVE',
      },
      {
        id: 'read-template',
        label: 'Log book read today',
        hint: '/read "Dune" p. 142',
        commandText: '/read ""',
        run: () => 'FILL TEMPLATE IN PROMPT ABOVE',
      },
      {
        id: 'mode-shelf',
        label: 'Open Shelf (Games & Books)',
        hint: '/mode shelf',
        run: () => {
          setAppMode('SHELF');
          setCliOpen(false);
          return 'SHELF';
        },
      },
      {
        id: 'mode-stats',
        label: 'Open Telemetry & 90-Day Heatmap',
        hint: '/mode stats',
        run: () => {
          setAppMode('STATS');
          setCliOpen(false);
          return 'TELEMETRY';
        },
      },
    ];
  }, [
    currentDate,
    scratchpadOpen,
    setTimerState,
    setAppMode,
    setCliOpen,
    setScratchpadOpen,
    jumpToToday,
    setViewMode,
    setTheme,
  ]);

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.startsWith('/')) return quickActions.slice(0, 6);
    return quickActions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    );
  }, [query, quickActions]);

  if (!cliOpen) return null;

  const parseDuration = (str: string): number => {
    const cleaned = str.trim().toLowerCase();
    const num = parseFloat(cleaned);
    if (isNaN(num)) return 30;
    if (cleaned.includes('h') || cleaned.includes('hour')) return Math.round(num * 60);
    return Math.round(num);
  };

  const parseValidTime = (rawTime: string): string | null => {
    const [hStr, mStr] = rawTime.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      return null;
    }
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  const findTaskIdByTitle = (dateStr: string, title: string): string | null => {
    const lower = title.toLowerCase();
    const direct = blocks.find(
      (b) => b.date === dateStr && !b.deleted && b.title.toLowerCase() === lower
    );
    if (direct) return direct.id;

    const [year, month, day] = dateStr.split('-').map(Number);
    const dayOfWeek = new Date(year, month - 1, day).getDay();
    const matchingRoutine = routines.find(
      (r) =>
        dateStr >= r.startDate &&
        r.daysOfWeek.includes(dayOfWeek) &&
        r.title.toLowerCase() === lower &&
        !blocks.some((b) => b.id === `routine_${r.id}_${dateStr}` && b.deleted)
    );
    return matchingRoutine ? `routine_${matchingRoutine.id}_${dateStr}` : null;
  };

  const executeSlashCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setHistory((prev) => [trimmed, ...prev.filter((h) => h !== trimmed)].slice(0, 40));
    setHistoryIdx(-1);

    const parts = trimmed.split(/\s+/);
    const mainCommand = parts[0].toLowerCase();

    const ok = (text: string) => setFeedback({ text, ok: true });
    const err = (text: string) => setFeedback({ text, ok: false });

    if (mainCommand === '/help') {
      ok('/add · /inbox · /play · /read · /routine · /note · /done · /timer · /theme');
      return;
    }

    if (mainCommand === '/play' || mainCommand === '/read') {
      const kind = mainCommand === '/play' ? 'GAME' : 'BOOK';
      const match = trimmed.match(/^\/(?:play|read)\s+"([^"]+)"(?:\s+(.*))?$/i);
      const plainArg = trimmed.replace(/^\/(?:play|read)\s+/i, '').trim();
      const title = match ? match[1].trim() : plainArg.replace(/^"|"$/g, '');
      const note = match?.[2]?.trim();

      if (!title || !plainArg || plainArg.toLowerCase() === mainCommand) {
        err(`Format: ${mainCommand} "Title" [session note]`);
        return;
      }

      const dateStr = format(currentDate, 'yyyy-MM-dd');
      const existing = mediaItems.find(
        (m) => m.kind === kind && m.title.toLowerCase() === title.toLowerCase()
      );
      const id = existing
        ? existing.id
        : addMediaItem({
            kind,
            title,
            status: 'ACTIVE',
            color: kind === 'GAME' ? 'var(--color-teal)' : 'var(--color-amber)',
          });

      logMediaForDate(dateStr, id, note || undefined);
      ok(
        `${kind === 'GAME' ? 'Played' : 'Read'} "${existing ? existing.title : title}" on ${dateStr}${note ? ` (${note})` : ''}`
      );
      setQuery('');
      return;
    }

    if (mainCommand === '/inbox') {
      const match = trimmed.match(
        /^\/inbox\s+"([^"]+)"(?:\s+([a-zA-Z0-9.]+))?(?:\s+(.*))?$/i
      );
      if (!match) {
        err('Format: /inbox "Title" [dur] [#tags]');
        return;
      }
      const [, title, durStr = '1h', tagsStr = ''] = match;
      const duration = Math.max(15, parseDuration(durStr));
      const parsedTags = tagsStr
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .filter((t) => t !== '#');

      addInboxItem({
        title,
        duration,
        color: 'var(--color-amber)',
        tags: parsedTags.length > 0 ? parsedTags : undefined,
      });
      ok(`Parked "${title}" in Inbox (${duration}m)`);
      setQuery('');
      return;
    }

    if (mainCommand === '/close' || mainCommand === '/exit') {
      setCliOpen(false);
      return;
    }

    if (mainCommand === '/add') {
      const match = trimmed.match(
        /^\/add\s+"([^"]+)"\s+(\d{1,2}:\d{2})(?:\s+([a-zA-Z0-9.]+))?(?:\s+(.*))?$/i
      );
      if (!match) {
        err('Format: /add "Title" HH:MM [dur] [#tags]');
        return;
      }
      const [, title, rawTime, durStr = '30m', tagsStr = ''] = match;
      const timeStr = parseValidTime(rawTime);
      if (!timeStr) {
        err('Invalid time (use 00:00 – 23:59)');
        return;
      }
      const duration = parseDuration(durStr);
      const dateStr = format(currentDate, 'yyyy-MM-dd');
      const parsedTags = tagsStr
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .filter((t) => t !== '#');

      addBlock({
        title,
        description: '',
        color: 'var(--color-amber)',
        date: dateStr,
        startTime: timeStr,
        duration,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
      });
      ok(`Added "${title}" at ${timeStr} (${duration}m)`);
      setQuery('');
      return;
    }

    if (mainCommand === '/routine') {
      const match = trimmed.match(
        /^\/routine\s+"([^"]+)"\s+(\d{1,2}:\d{2})(?:\s+([a-zA-Z0-9.]+))?(?:\s+(--(?:daily|weekdays)))?(?:\s+(.*))?$/i
      );
      if (!match) {
        err('Format: /routine "Title" HH:MM [dur] [--daily|--weekdays] [#tags]');
        return;
      }
      const title = match[1];
      const timeStr = parseValidTime(match[2]);
      if (!timeStr) {
        err('Invalid time (use 00:00 – 23:59)');
        return;
      }
      const durStr = match[3] && !match[3].startsWith('--') ? match[3] : '30m';
      const flag = match[3]?.startsWith('--') ? match[3] : match[4] || '--daily';
      const tagsStr = match[5] || '';
      const daysOfWeek = flag === '--weekdays' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
      const parsedTags = tagsStr
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`))
        .filter((t) => t !== '#');

      addRoutine({
        title,
        color: 'var(--color-amber)',
        startTime: timeStr,
        duration: parseDuration(durStr),
        daysOfWeek,
        startDate: format(currentDate, 'yyyy-MM-dd'),
        tags: parsedTags.length > 0 ? parsedTags : undefined,
      });
      ok(`Routine "${title}" created (${flag.replace('--', '')})`);
      setQuery('');
      return;
    }

    if (mainCommand === '/note') {
      const args = trimmed.slice(5).trim();
      if (!args) {
        err('Provide text or "open" / "close"');
        return;
      }
      if (args.toLowerCase() === 'open') {
        setScratchpadOpen(true);
        ok('Notes opened');
        return;
      }
      if (args.toLowerCase() === 'close') {
        setScratchpadOpen(false);
        ok('Notes closed');
        return;
      }
      const dateStr = format(currentDate, 'yyyy-MM-dd');
      const prev = scratchpads[dateStr] || '';
      updateScratchpad(dateStr, prev ? `${prev}\n- ${args}` : `- ${args}`);
      ok('Note appended for active date');
      setQuery('');
      return;
    }

    if (mainCommand === '/done' || mainCommand === '/complete') {
      const match = trimmed.match(/^\/(?:complete|done)\s+"([^"]+)"$/i);
      if (!match) {
        err('Format: /done "Title"');
        return;
      }
      const id = findTaskIdByTitle(format(currentDate, 'yyyy-MM-dd'), match[1]);
      if (!id) {
        err(`Task not found: "${match[1]}"`);
        return;
      }
      updateBlock(id, { completed: true });
      ok(`Completed "${match[1]}"`);
      setQuery('');
      return;
    }

    if (mainCommand === '/undone' || mainCommand === '/uncomplete') {
      const match = trimmed.match(/^\/(?:uncomplete|undone)\s+"([^"]+)"$/i);
      if (!match) {
        err('Format: /undone "Title"');
        return;
      }
      const id = findTaskIdByTitle(format(currentDate, 'yyyy-MM-dd'), match[1]);
      if (!id) {
        err(`Task not found: "${match[1]}"`);
        return;
      }
      updateBlock(id, { completed: false });
      ok(`Reactivated "${match[1]}"`);
      setQuery('');
      return;
    }

    if (mainCommand === '/rm' || mainCommand === '/remove') {
      const match = trimmed.match(/^\/(?:remove|rm)\s+"([^"]+)"$/i);
      if (!match) {
        err('Format: /rm "Title"');
        return;
      }
      const id = findTaskIdByTitle(format(currentDate, 'yyyy-MM-dd'), match[1]);
      if (!id) {
        err(`Task not found: "${match[1]}"`);
        return;
      }
      removeBlock(id);
      ok(`Removed "${match[1]}"`);
      setQuery('');
      return;
    }

    if (mainCommand === '/timer') {
      const arg = parts[1]?.toLowerCase();
      if (!arg) {
        err('Use: /timer start|pause|reset|focus|break|25m');
        return;
      }
      if (arg === 'start') {
        setTimerState({ timerIsActive: true });
        ok('Timer running');
      } else if (arg === 'pause' || arg === 'stop') {
        setTimerState({ timerIsActive: false });
        ok('Timer paused');
      } else if (arg === 'reset') {
        setTimerState({
          timerIsActive: false,
          timerTimeLeft: timerMode === 'FOCUS' ? timerDuration * 60 : 5 * 60,
        });
        ok('Timer reset');
      } else if (arg === 'focus') {
        setTimerState({ timerMode: 'FOCUS', timerIsActive: false, timerTimeLeft: timerDuration * 60 });
        ok('Timer set to Focus');
      } else if (arg === 'break') {
        setTimerState({ timerMode: 'BREAK', timerIsActive: false, timerTimeLeft: 5 * 60 });
        ok('Timer set to Break');
      } else if (/^(\d+(?:\.\d+)?)(m|h|min|hour|hours|mins)?$/i.test(arg)) {
        const mins = Math.max(1, parseDuration(arg));
        setTimerState({
          timerDuration: mins,
          timerIsActive: false,
          timerTimeLeft: mins * 60,
          timerMode: 'FOCUS',
        });
        ok(`Timer set to ${mins}m`);
      } else {
        err(`Unknown timer option: ${arg}`);
      }
      setQuery('');
      return;
    }

    if (mainCommand === '/mode') {
      const arg = parts[1]?.toLowerCase();
      const normalized = arg === 'telemetry' ? 'STATS' : arg === 'focus' ? 'TIMER' : arg?.toUpperCase();
      if (
        normalized === 'PLANNER' ||
        normalized === 'TIMER' ||
        normalized === 'SHELF' ||
        normalized === 'STATS'
      ) {
        setAppMode(normalized as AppMode);
        setCliOpen(false);
      } else {
        err('Choose: planner, focus, shelf, telemetry');
      }
      return;
    }

    if (mainCommand === '/theme') {
      const arg = parts[1]?.replace('-', '_').toUpperCase();
      if (arg === 'PAPER' || arg === 'DARK_AMBER' || arg === 'MOSS') {
        setTheme(arg as Theme);
        ok(`Theme switched to ${arg}`);
        setQuery('');
      } else {
        err('Themes: paper, dark_amber, moss');
      }
      return;
    }

    if (mainCommand === '/filter') {
      const arg = parts[1]?.toLowerCase();
      if (!arg || arg === 'clear' || arg === 'none') {
        setActiveTagFilter(null);
        ok('Tag filter cleared');
      } else {
        const tag = arg.startsWith('#') ? arg : `#${arg}`;
        setActiveTagFilter(tag);
        ok(`Filtered by ${tag}`);
      }
      setQuery('');
      return;
    }

    if (mainCommand === '/view') {
      const arg = parts[1]?.toUpperCase();
      if (arg === 'DAY' || arg === 'WEEK') {
        setViewMode(arg);
        setAppMode('PLANNER');
        ok(`View set to ${arg}`);
        setQuery('');
      } else {
        err('Choose: day or week');
      }
      return;
    }

    if (mainCommand === '/today') {
      jumpToToday();
      setAppMode('PLANNER');
      ok('Jumped to today');
      setQuery('');
      return;
    }

    if (mainCommand === '/next') {
      navigateNext();
      ok('Moved forward');
      setQuery('');
      return;
    }

    if (mainCommand === '/prev') {
      navigatePrevious();
      ok('Moved back');
      setQuery('');
      return;
    }

    if (mainCommand === '/clear') {
      const dateStr = format(currentDate, 'yyyy-MM-dd');
      const cleared = clearDay(dateStr);
      ok(`Cleared ${cleared} slots on ${dateStr}`);
      setQuery('');
      return;
    }

    err(`Unknown command: ${mainCommand} (try /help)`);
  };

  const handleActionSelect = (action: QuickAction) => {
    if (action.commandText) {
      setQuery(action.commandText);
      setFeedback({ text: `Syntax: ${action.hint}`, ok: true });
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        const quoteIdx = action.commandText!.indexOf('""');
        if (quoteIdx >= 0) {
          inputRef.current?.setSelectionRange(quoteIdx + 1, quoteIdx + 1);
        }
      });
      return;
    }
    const msg = action.run();
    setFeedback({ text: msg, ok: true });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setCliOpen(false);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = query.trim();
      if (trimmed.startsWith('/')) {
        executeSlashCommand(trimmed);
      } else if (filteredActions[selectedIdx]) {
        handleActionSelect(filteredActions[selectedIdx]);
      } else if (trimmed) {
        // Cozy shortcut: plain text creates a quick 1h task on today at 09:00? Or show hint
        executeSlashCommand(`/add "${trimmed}" 09:00 1h`);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (query.startsWith('/')) {
        const nextIdx = historyIdx - 1;
        if (nextIdx >= 0) {
          setHistoryIdx(nextIdx);
          setQuery(history[nextIdx]);
        } else {
          setHistoryIdx(-1);
        }
      } else if (filteredActions.length > 0) {
        setSelectedIdx((i) => (i + 1) % filteredActions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (query.startsWith('/') || query === '') {
        if (history.length > 0 && query.startsWith('/')) {
          const nextIdx = Math.min(history.length - 1, historyIdx + 1);
          setHistoryIdx(nextIdx);
          setQuery(history[nextIdx]);
          return;
        }
      }
      if (filteredActions.length > 0) {
        setSelectedIdx((i) => (i - 1 + filteredActions.length) % filteredActions.length);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/35 animate-slot-fade"
      onClick={() => setCliOpen(false)}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[var(--border-strong)] bg-surface shadow-lg overflow-hidden animate-slot-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Prompt Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)] bg-background/70">
          <Terminal className="w-4 h-4 text-amber shrink-0" strokeWidth={1.75} />
          <input
            id="slot-cli-input"
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder='Search actions, type a task name, or run /add "Task" 14:00 1h...'
            className="flex-1 bg-transparent text-xs md:text-sm text-foreground placeholder-foreground/40 focus:outline-none font-medium"
            maxLength={140}
          />
          <button
            type="button"
            onClick={() => setCliOpen(false)}
            className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-[var(--border-subtle)] text-foreground/55 hover:text-foreground"
          >
            ESC
          </button>
        </div>

        {/* Suggestions List */}
        {!query.trim().startsWith('/') && filteredActions.length > 0 && (
          <div className="p-2 max-h-64 overflow-y-auto flex flex-col gap-0.5">
            {filteredActions.map((action, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={action.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => handleActionSelect(action)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors duration-100 ${
                    active
                      ? 'bg-surface-raised text-foreground'
                      : 'text-foreground/75 hover:bg-surface-raised/60'
                  }`}
                >
                  <span className="text-xs font-medium flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-amber opacity-80" />
                    {action.label}
                  </span>
                  <span className="text-[11px] text-foreground/45 truncate max-w-[220px] flex items-center gap-1">
                    {action.hint}
                    {active && <ArrowRight className="w-3 h-3 text-amber shrink-0" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Quick-Add fallback hint when plain text doesn't match an action */}
        {!query.trim().startsWith('/') && query.trim().length > 0 && filteredActions.length === 0 && (
          <div className="p-2">
            <button
              type="button"
              onClick={() => executeSlashCommand(`/add "${query.trim()}" 09:00 1h`)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-surface-raised text-left text-xs"
            >
              <span className="font-medium flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber" />
                Quick-add &quot;{query.trim()}&quot;
              </span>
              <span className="text-[11px] text-foreground/50">
                {format(currentDate, 'MMM d')} · 09:00 (1h) ↵
              </span>
            </button>
          </div>
        )}

        {/* Slash Command Syntax Helper */}
        {query.trim().startsWith('/') && (
          <div className="px-4 py-2.5 text-[11px] text-foreground/65 bg-background/40 flex flex-col gap-1">
            <div>
              <span className="text-amber font-semibold">SHELL:</span>{' '}
              <code>/add &quot;Title&quot; HH:MM [dur] [#tag]</code> ·{' '}
              <code>/routine</code> · <code>/note</code> · <code>/done</code> ·{' '}
              <code>/timer</code>
            </div>
          </div>
        )}

        {/* Status Feedback */}
        {feedback && (
          <div
            className={`px-4 py-2 border-t border-[var(--border-subtle)] text-[11px] font-semibold animate-slot-fade ${
              feedback.ok ? 'text-green bg-green/8' : 'text-red bg-red/8'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>
    </div>
  );
}

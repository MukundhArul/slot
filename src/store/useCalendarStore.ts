import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { addDays, format } from 'date-fns';
import { slotDesktopStorage } from '@/lib/desktop';

export type Theme = 'PAPER' | 'DARK_AMBER' | 'MOSS';
export type AppMode = 'PLANNER' | 'TIMER' | 'SHELF' | 'STATS';

export type MediaKind = 'GAME' | 'BOOK';
export type MediaStatus = 'ACTIVE' | 'BACKLOG' | 'DONE' | 'PAUSED';

export type MediaItem = {
  id: string;
  kind: MediaKind;
  title: string;
  creator?: string;
  status: MediaStatus;
  color: string;
  progress?: string;
  rating?: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
};

export type DailyMediaEntry = {
  mediaId: string;
  note?: string;
};

export type UndoSnapshot = {
  label: string;
  blocks: TimeBlock[];
  routines: Routine[];
  inbox: InboxItem[];
  createdAt: number;
};

export type InboxItem = {
  id: string;
  title: string;
  duration: number; // in mins
  color: string;
  tags?: string[];
};

export type TimeBlock = {
  id: string;
  title: string;
  description: string;
  color: string;
  date: string; // ISO date string YYYY-MM-DD
  startTime: string; // HH:mm format
  duration: number; // in minutes
  completed?: boolean;
  tags?: string[];
  isRoutine?: boolean;
  routineId?: string;
  deleted?: boolean;
};

export type Routine = {
  id: string;
  title: string;
  color: string;
  startTime: string; // HH:mm
  duration: number; // in mins
  daysOfWeek: number[]; // 0=Sun, 1=Mon, etc.
  startDate: string; // YYYY-MM-DD
  tags?: string[];
};

interface CalendarState {
  blocks: TimeBlock[];
  routines: Routine[];
  inbox: InboxItem[];
  inboxOpen: boolean;
  currentDate: Date;
  viewMode: 'DAY' | 'WEEK';
  appMode: AppMode;
  selectedBlockId: string | null;
  theme: Theme;
  sidebarOpen: boolean;
  mobileMenuOpen: boolean;
  activeTagFilter: string | null;
  scratchpads: Record<string, string>;
  scratchpadOpen: boolean;
  mediaItems: MediaItem[];
  dailyMediaLogs: Record<string, DailyMediaEntry[]>;
  focusMinutesLogged: number;
  soundEnabled: boolean;
  remindersEnabled: boolean;
  activeFocusBlockId: string | null;

  // Focus timer state (runs globally even outside Timer view)
  timerTimeLeft: number;
  timerIsActive: boolean;
  timerMode: 'FOCUS' | 'BREAK';
  timerDuration: number; // minutes

  cliOpen: boolean;
  miniMode: boolean;
  lastCreatedId: string | null;
  lastCompletedId: string | null;
  lastDroppedId: string | null;
  undoSnapshot: UndoSnapshot | null;

  addBlock: (block: Omit<TimeBlock, 'id'>) => string;
  importBlocks: (blocks: Omit<TimeBlock, 'id'>[], sourceLabel?: string) => number;
  updateBlock: (id: string, updates: Partial<TimeBlock>) => void;
  removeBlock: (id: string) => void;
  clearDay: (dateStr: string) => number;

  addInboxItem: (item: Omit<InboxItem, 'id'>) => string;
  updateInboxItem: (id: string, updates: Partial<InboxItem>) => void;
  removeInboxItem: (id: string) => void;
  setInboxOpen: (open: boolean) => void;
  scheduleInboxItem: (inboxId: string, date: string, startTime: string) => string | null;

  addRoutine: (routine: Omit<Routine, 'id'>) => string;
  removeRoutine: (id: string) => void;
  undoLastAction: () => boolean;
  dismissUndo: () => void;

  setCurrentDate: (date: Date) => void;
  setViewMode: (mode: 'DAY' | 'WEEK') => void;
  setAppMode: (mode: AppMode) => void;
  setSelectedBlockId: (id: string | null) => void;
  setTheme: (theme: Theme) => void;
  setSidebarOpen: (open: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setActiveTagFilter: (tag: string | null) => void;
  updateScratchpad: (date: string, content: string) => void;
  setScratchpadOpen: (open: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setRemindersEnabled: (enabled: boolean) => void;
  setActiveFocusBlockId: (id: string | null) => void;
  setTimerState: (
    updates: Partial<{
      timerTimeLeft: number;
      timerIsActive: boolean;
      timerMode: 'FOCUS' | 'BREAK';
      timerDuration: number;
    }>
  ) => void;
  tickTimer: () => { completedMode: 'FOCUS' | 'BREAK' | null };

  navigatePrevious: () => void;
  navigateNext: () => void;
  jumpToToday: () => void;

  duplicateDay: (sourceDate: string, targetDate: string) => number;
  addMediaItem: (
    item: Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => string;
  updateMediaItem: (id: string, updates: Partial<MediaItem>) => void;
  removeMediaItem: (id: string) => void;
  logMediaForDate: (dateStr: string, mediaId: string, note?: string) => void;
  unlogMediaForDate: (dateStr: string, mediaId: string) => void;
  toggleMediaForDate: (dateStr: string, mediaId: string) => boolean;
  updateDailyMediaNote: (dateStr: string, mediaId: string, note: string) => void;
  setCliOpen: (open: boolean) => void;
  setMiniMode: (enabled: boolean) => void;
  setLastDroppedId: (id: string | null) => void;
  importBackup: (
    data: Partial<
      Pick<
        CalendarState,
        | 'blocks'
        | 'routines'
        | 'inbox'
        | 'scratchpads'
        | 'mediaItems'
        | 'dailyMediaLogs'
        | 'focusMinutesLogged'
        | 'theme'
      >
    >
  ) => void;
}

const generateId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 11);

export const useCalendarStore = create<CalendarState>()(
  persist(
    (set, get) => ({
      blocks: [],
      routines: [],
      inbox: [],
      inboxOpen: true,
      currentDate: new Date(),
      viewMode: 'WEEK',
      appMode: 'PLANNER',
      selectedBlockId: null,
      theme: 'PAPER',
      sidebarOpen: true,
      mobileMenuOpen: false,
      activeTagFilter: null,
      scratchpads: {},
      scratchpadOpen: false,
      mediaItems: [],
      dailyMediaLogs: {},
      focusMinutesLogged: 0,
      soundEnabled: true,
      remindersEnabled: true,
      activeFocusBlockId: null,

      timerTimeLeft: 25 * 60,
      timerIsActive: false,
      timerMode: 'FOCUS',
      timerDuration: 25,

      cliOpen: false,
      miniMode: false,
      lastCreatedId: null,
      lastCompletedId: null,
      lastDroppedId: null,
      undoSnapshot: null,

      addBlock: (block) => {
        const newId = generateId();
        set((state) => ({
          blocks: [...state.blocks, { ...block, id: newId }],
          lastCreatedId: newId,
        }));
        return newId;
      },

      importBlocks: (incoming, sourceLabel) => {
        if (incoming.length === 0) return 0;
        const state = get();
        const existingKeys = new Set(
          state.blocks
            .filter((b) => !b.deleted)
            .map((b) => `${b.date}|${b.startTime}|${b.title.toLowerCase()}`)
        );
        const fresh = incoming
          .filter((b) => !existingKeys.has(`${b.date}|${b.startTime}|${b.title.toLowerCase()}`))
          .map((b) => ({ ...b, id: generateId() }));
        if (fresh.length === 0) return 0;

        set({
          blocks: [...state.blocks, ...fresh],
          undoSnapshot: {
            label: sourceLabel
              ? `Imported ${fresh.length} from ${sourceLabel}`
              : `Imported ${fresh.length} event${fresh.length === 1 ? '' : 's'}`,
            blocks: state.blocks,
            routines: state.routines,
            inbox: state.inbox,
            createdAt: Date.now(),
          },
        });
        return fresh.length;
      },

      updateBlock: (id, updates) =>
        set((state) => {
          const completedTrigger =
            updates.completed === true
              ? id
              : updates.completed === false && state.lastCompletedId === id
                ? null
                : state.lastCompletedId;
          const existing = state.blocks.find((b) => b.id === id);
          if (existing) {
            return {
              blocks: state.blocks.map((b) => (b.id === id ? { ...b, ...updates } : b)),
              lastCompletedId: completedTrigger,
            };
          }
          if (id.startsWith('routine_')) {
            const [, routineId, dateStr] = id.split('_');
            const routine = state.routines.find((r) => r.id === routineId);
            if (routine) {
              const newBlock: TimeBlock = {
                id,
                title: routine.title,
                description: '',
                color: routine.color,
                date: dateStr,
                startTime: routine.startTime,
                duration: routine.duration,
                tags: routine.tags,
                isRoutine: true,
                routineId: routine.id,
                ...updates,
              };
              return {
                blocks: [...state.blocks, newBlock],
                lastCompletedId: completedTrigger,
              };
            }
          }
          return state;
        }),

      removeBlock: (id) =>
        set((state) => {
          const snapshot = (label: string): UndoSnapshot => ({
            label,
            blocks: state.blocks,
            routines: state.routines,
            inbox: state.inbox,
            createdAt: Date.now(),
          });
          const existing = state.blocks.find((b) => b.id === id);
          if (existing) {
            if (existing.isRoutine) {
              return {
                blocks: state.blocks.map((b) => (b.id === id ? { ...b, deleted: true } : b)),
                undoSnapshot: snapshot(`Removed "${existing.title}"`),
              };
            }
            return {
              blocks: state.blocks.filter((b) => b.id !== id),
              undoSnapshot: snapshot(`Removed "${existing.title}"`),
            };
          }
          if (id.startsWith('routine_')) {
            const [, routineId, dateStr] = id.split('_');
            const routine = state.routines.find((r) => r.id === routineId);
            if (routine) {
              const deletedBlock: TimeBlock = {
                id,
                title: routine.title,
                description: '',
                color: routine.color,
                date: dateStr,
                startTime: routine.startTime,
                duration: routine.duration,
                tags: routine.tags,
                isRoutine: true,
                routineId: routine.id,
                deleted: true,
              };
              return {
                blocks: [...state.blocks, deletedBlock],
                undoSnapshot: snapshot(`Skipped "${routine.title}"`),
              };
            }
          }
          return state;
        }),

      clearDay: (dateStr) => {
        const state = get();
        const dayBlocks = state.blocks.filter((b) => b.date === dateStr && !b.deleted);
        if (dayBlocks.length === 0) return 0;

        const nextBlocks = state.blocks.flatMap((b) => {
          if (b.date !== dateStr || b.deleted) return [b];
          if (b.isRoutine) return [{ ...b, deleted: true }];
          return [];
        });

        set({
          blocks: nextBlocks,
          undoSnapshot: {
            label: `Cleared ${dayBlocks.length} slot${dayBlocks.length === 1 ? '' : 's'}`,
            blocks: state.blocks,
            routines: state.routines,
            inbox: state.inbox,
            createdAt: Date.now(),
          },
        });
        return dayBlocks.length;
      },

      addInboxItem: (item) => {
        const newId = generateId();
        set((state) => ({
          inbox: [{ ...item, id: newId }, ...state.inbox],
        }));
        return newId;
      },

      updateInboxItem: (id, updates) =>
        set((state) => ({
          inbox: state.inbox.map((item) => (item.id === id ? { ...item, ...updates } : item)),
        })),

      removeInboxItem: (id) =>
        set((state) => {
          const target = state.inbox.find((item) => item.id === id);
          if (!target) return state;
          return {
            inbox: state.inbox.filter((item) => item.id !== id),
            undoSnapshot: {
              label: `Removed "${target.title}"`,
              blocks: state.blocks,
              routines: state.routines,
              inbox: state.inbox,
              createdAt: Date.now(),
            },
          };
        }),

      setInboxOpen: (open) => set({ inboxOpen: open }),

      scheduleInboxItem: (inboxId, date, startTime) => {
        const state = get();
        const item = state.inbox.find((i) => i.id === inboxId);
        if (!item) return null;
        const newId = generateId();
        const newBlock: TimeBlock = {
          id: newId,
          title: item.title,
          description: '',
          color: item.color || 'var(--color-amber)',
          date,
          startTime,
          duration: item.duration,
          tags: item.tags,
        };
        set({
          inbox: state.inbox.filter((i) => i.id !== inboxId),
          blocks: [...state.blocks, newBlock],
          lastCreatedId: newId,
        });
        return newId;
      },

      addRoutine: (routine) => {
        const newId = generateId();
        set((state) => ({
          routines: [...state.routines, { ...routine, id: newId }],
        }));
        return newId;
      },

      removeRoutine: (id) =>
        set((state) => {
          const routine = state.routines.find((r) => r.id === id);
          return {
            routines: state.routines.filter((r) => r.id !== id),
            blocks: state.blocks.filter((b) => b.routineId !== id),
            undoSnapshot: routine
              ? {
                  label: `Deleted "${routine.title}" series`,
                  blocks: state.blocks,
                  routines: state.routines,
                  inbox: state.inbox,
                  createdAt: Date.now(),
                }
              : state.undoSnapshot,
          };
        }),

      undoLastAction: () => {
        const snap = get().undoSnapshot;
        if (!snap) return false;
        set({
          blocks: snap.blocks,
          routines: snap.routines,
          inbox: snap.inbox ?? get().inbox,
          undoSnapshot: null,
          selectedBlockId: null,
        });
        return true;
      },

      dismissUndo: () => set({ undoSnapshot: null }),

      setCurrentDate: (date) => set({ currentDate: date }),
      setViewMode: (mode) => set({ viewMode: mode }),
      setAppMode: (mode) => set({ appMode: mode }),
      setSelectedBlockId: (id) => set({ selectedBlockId: id }),
      setTheme: (theme) => set({ theme }),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
      setActiveTagFilter: (tag) => set({ activeTagFilter: tag }),
      updateScratchpad: (date, content) =>
        set((state) => ({
          scratchpads: { ...state.scratchpads, [date]: content },
        })),
      setScratchpadOpen: (open) => set({ scratchpadOpen: open }),
      setSoundEnabled: (enabled) => set({ soundEnabled: enabled }),
      setRemindersEnabled: (enabled) => set({ remindersEnabled: enabled }),
      setActiveFocusBlockId: (id) => set({ activeFocusBlockId: id }),

      setTimerState: (updates) => set((state) => ({ ...state, ...updates })),

      tickTimer: () => {
        const state = get();
        if (!state.timerIsActive) return { completedMode: null };
        if (state.timerTimeLeft <= 1) {
          const finished = state.timerMode;
          const nextMode = finished === 'FOCUS' ? 'BREAK' : 'FOCUS';
          set({
            timerIsActive: false,
            timerMode: nextMode,
            timerTimeLeft: nextMode === 'FOCUS' ? state.timerDuration * 60 : 5 * 60,
            focusMinutesLogged:
              finished === 'FOCUS'
                ? state.focusMinutesLogged + state.timerDuration
                : state.focusMinutesLogged,
          });
          return { completedMode: finished };
        }
        set({ timerTimeLeft: state.timerTimeLeft - 1 });
        return { completedMode: null };
      },

      navigatePrevious: () =>
        set((state) => ({
          currentDate: addDays(state.currentDate, state.viewMode === 'DAY' ? -1 : -7),
        })),
      navigateNext: () =>
        set((state) => ({
          currentDate: addDays(state.currentDate, state.viewMode === 'DAY' ? 1 : 7),
        })),
      jumpToToday: () => set({ currentDate: new Date() }),

      duplicateDay: (sourceDate: string, targetDate: string) => {
        const state = get();
        const sourceBlocks = state.blocks.filter((b) => b.date === sourceDate && !b.deleted);
        if (sourceBlocks.length === 0) return 0;

        const duplicatedBlocks = sourceBlocks.map((b) => ({
          ...b,
          id: generateId(),
          date: targetDate,
          completed: false,
          isRoutine: false,
          routineId: undefined,
        }));

        set({ blocks: [...state.blocks, ...duplicatedBlocks] });
        return duplicatedBlocks.length;
      },

      setCliOpen: (open) => set({ cliOpen: open }),
      setMiniMode: (enabled) => set({ miniMode: enabled }),
      setLastDroppedId: (id) => set({ lastDroppedId: id }),

      addMediaItem: (item) => {
        const newId = generateId();
        const now = Date.now();
        set((state) => ({
          mediaItems: [
            {
              ...item,
              id: newId,
              createdAt: now,
              updatedAt: now,
            },
            ...state.mediaItems,
          ],
        }));
        return newId;
      },

      updateMediaItem: (id, updates) =>
        set((state) => ({
          mediaItems: state.mediaItems.map((m) =>
            m.id === id ? { ...m, ...updates, updatedAt: Date.now() } : m
          ),
        })),

      removeMediaItem: (id) =>
        set((state) => {
          const nextLogs: Record<string, DailyMediaEntry[]> = {};
          for (const [dateKey, entries] of Object.entries(state.dailyMediaLogs)) {
            const filtered = entries.filter((e) => e.mediaId !== id);
            if (filtered.length > 0) {
              nextLogs[dateKey] = filtered;
            }
          }
          return {
            mediaItems: state.mediaItems.filter((m) => m.id !== id),
            dailyMediaLogs: nextLogs,
          };
        }),

      logMediaForDate: (dateStr, mediaId, note) =>
        set((state) => {
          const existingEntries = state.dailyMediaLogs[dateStr] || [];
          const hasEntry = existingEntries.some((e) => e.mediaId === mediaId);
          const nextEntries = hasEntry
            ? note !== undefined
              ? existingEntries.map((e) => (e.mediaId === mediaId ? { ...e, note } : e))
              : existingEntries
            : [...existingEntries, note ? { mediaId, note } : { mediaId }];

          const targetItem = state.mediaItems.find((m) => m.id === mediaId);
          const shouldPromote =
            targetItem && (targetItem.status === 'BACKLOG' || targetItem.status === 'PAUSED');

          return {
            dailyMediaLogs: {
              ...state.dailyMediaLogs,
              [dateStr]: nextEntries,
            },
            mediaItems: shouldPromote
              ? state.mediaItems.map((m) =>
                  m.id === mediaId ? { ...m, status: 'ACTIVE', updatedAt: Date.now() } : m
                )
              : state.mediaItems.map((m) =>
                  m.id === mediaId ? { ...m, updatedAt: Date.now() } : m
                ),
          };
        }),

      unlogMediaForDate: (dateStr, mediaId) =>
        set((state) => {
          const existingEntries = state.dailyMediaLogs[dateStr] || [];
          const filtered = existingEntries.filter((e) => e.mediaId !== mediaId);
          const nextLogs = { ...state.dailyMediaLogs };
          if (filtered.length === 0) {
            delete nextLogs[dateStr];
          } else {
            nextLogs[dateStr] = filtered;
          }
          return { dailyMediaLogs: nextLogs };
        }),

      toggleMediaForDate: (dateStr, mediaId) => {
        const existing = get().dailyMediaLogs[dateStr] || [];
        const isLogged = existing.some((e) => e.mediaId === mediaId);
        if (isLogged) {
          get().unlogMediaForDate(dateStr, mediaId);
          return false;
        }
        get().logMediaForDate(dateStr, mediaId);
        return true;
      },

      updateDailyMediaNote: (dateStr, mediaId, note) =>
        set((state) => {
          const entries = state.dailyMediaLogs[dateStr] || [];
          if (!entries.some((e) => e.mediaId === mediaId)) return state;
          const cleaned = note.trim();
          return {
            dailyMediaLogs: {
              ...state.dailyMediaLogs,
              [dateStr]: entries.map((e) =>
                e.mediaId === mediaId ? (cleaned ? { mediaId, note: cleaned } : { mediaId }) : e
              ),
            },
          };
        }),

      importBackup: (data) =>
        set((state) => ({
          blocks: Array.isArray(data.blocks) ? data.blocks : state.blocks,
          routines: Array.isArray(data.routines) ? data.routines : state.routines,
          inbox: Array.isArray(data.inbox) ? data.inbox : state.inbox,
          scratchpads:
            data.scratchpads && typeof data.scratchpads === 'object'
              ? data.scratchpads
              : state.scratchpads,
          mediaItems: Array.isArray(data.mediaItems) ? data.mediaItems : state.mediaItems,
          dailyMediaLogs:
            data.dailyMediaLogs &&
            typeof data.dailyMediaLogs === 'object' &&
            !Array.isArray(data.dailyMediaLogs)
              ? data.dailyMediaLogs
              : state.dailyMediaLogs,
          focusMinutesLogged:
            typeof data.focusMinutesLogged === 'number'
              ? data.focusMinutesLogged
              : state.focusMinutesLogged,
          theme: data.theme ?? state.theme,
          selectedBlockId: null,
          activeTagFilter: null,
        })),
    }),
    {
      name: 'slot-storage',
      storage: createJSONStorage(() => slotDesktopStorage),
      partialize: (state) => ({
        blocks: state.blocks,
        routines: state.routines,
        inbox: state.inbox,
        inboxOpen: state.inboxOpen,
        theme: state.theme,
        sidebarOpen: state.sidebarOpen,
        scratchpads: state.scratchpads,
        scratchpadOpen: state.scratchpadOpen,
        mediaItems: state.mediaItems,
        dailyMediaLogs: state.dailyMediaLogs,
        focusMinutesLogged: state.focusMinutesLogged,
        soundEnabled: state.soundEnabled,
        remindersEnabled: state.remindersEnabled,
        timerDuration: state.timerDuration,
        timerMode: state.timerMode,
        appMode: state.appMode,
        viewMode: state.viewMode,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          if ((state.theme as string) === 'E_INK') {
            state.theme = 'MOSS';
          }
          if (!Array.isArray(state.mediaItems)) {
            state.mediaItems = [];
          }
          if (!state.dailyMediaLogs || typeof state.dailyMediaLogs !== 'object') {
            state.dailyMediaLogs = {};
          }
          if (!['PLANNER', 'TIMER', 'SHELF', 'STATS'].includes(state.appMode)) {
            state.appMode = 'PLANNER';
          }
          state.timerIsActive = false;
          state.timerTimeLeft =
            state.timerMode === 'FOCUS' ? state.timerDuration * 60 : 5 * 60;
        }
      },
    }
  )
);

export function createBackupPayload(): string {
  const s = useCalendarStore.getState();
  return JSON.stringify(
    {
      version: 1,
      exportedAt: format(new Date(), "yyyy-MM-dd'T'HH:mm:ss"),
      theme: s.theme,
      blocks: s.blocks,
      routines: s.routines,
      inbox: s.inbox,
      scratchpads: s.scratchpads,
      mediaItems: s.mediaItems,
      dailyMediaLogs: s.dailyMediaLogs,
      focusMinutesLogged: s.focusMinutesLogged,
    },
    null,
    2
  );
}

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { addDays, format } from 'date-fns';
import { slotDesktopStorage } from '@/lib/desktop';

export type Theme = 'PAPER' | 'DARK_AMBER' | 'MOSS';
export type AppMode = 'PLANNER' | 'TIMER' | 'STATS';

export type UndoSnapshot = {
  label: string;
  blocks: TimeBlock[];
  routines: Routine[];
  createdAt: number;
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
  updateBlock: (id: string, updates: Partial<TimeBlock>) => void;
  removeBlock: (id: string) => void;
  clearDay: (dateStr: string) => number;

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
  setCliOpen: (open: boolean) => void;
  setMiniMode: (enabled: boolean) => void;
  setLastDroppedId: (id: string | null) => void;
  importBackup: (
    data: Partial<
      Pick<
        CalendarState,
        'blocks' | 'routines' | 'scratchpads' | 'focusMinutesLogged' | 'theme'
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
            createdAt: Date.now(),
          },
        });
        return dayBlocks.length;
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

      importBackup: (data) =>
        set((state) => ({
          blocks: Array.isArray(data.blocks) ? data.blocks : state.blocks,
          routines: Array.isArray(data.routines) ? data.routines : state.routines,
          scratchpads:
            data.scratchpads && typeof data.scratchpads === 'object'
              ? data.scratchpads
              : state.scratchpads,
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
        theme: state.theme,
        sidebarOpen: state.sidebarOpen,
        scratchpads: state.scratchpads,
        scratchpadOpen: state.scratchpadOpen,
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
      scratchpads: s.scratchpads,
      focusMinutesLogged: s.focusMinutesLogged,
    },
    null,
    2
  );
}

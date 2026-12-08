import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format, subDays } from 'date-fns';
import { Download, Upload, Flame, CheckCircle2, Clock, Bell, Power, CalendarPlus } from 'lucide-react';
import { createBackupPayload, useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';
import { parseIcsToBlocks } from '@/lib/ics';
import {
  getAutostartEnabled,
  getStorageFilePath,
  isTauriRuntime,
  setAutostartEnabled,
} from '@/lib/desktop';

export default function StatsDashboard() {
  const {
    blocks,
    focusMinutesLogged,
    remindersEnabled,
    setRemindersEnabled,
    importBackup,
    importBlocks,
  } = useCalendarStore(
    useShallow((s) => ({
      blocks: s.blocks,
      focusMinutesLogged: s.focusMinutesLogged,
      remindersEnabled: s.remindersEnabled,
      setRemindersEnabled: s.setRemindersEnabled,
      importBackup: s.importBackup,
      importBlocks: s.importBlocks,
    }))
  );

  const [diskPath, setDiskPath] = useState<string | null>(null);
  const [autostart, setAutostart] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);
  const desktop = isTauriRuntime();

  useEffect(() => {
    void getStorageFilePath().then(setDiskPath);
    if (desktop) {
      void getAutostartEnabled().then(setAutostart);
    }
  }, [desktop]);

  const { totalTasks, completedTasks, completionRate, completedByDay, streakDays } =
    useMemo(() => {
      let total = 0;
      let completed = 0;
      const byDay = new Map<string, number>();

      for (const b of blocks) {
        if (b.deleted) continue;
        total += 1;
        if (b.completed) {
          completed += 1;
          byDay.set(b.date, (byDay.get(b.date) ?? 0) + 1);
        }
      }

      // Compute consecutive active completion streak ending today or yesterday
      let streak = 0;
      const today = new Date();
      let cursor = byDay.has(format(today, 'yyyy-MM-dd')) ? today : subDays(today, 1);
      while (byDay.has(format(cursor, 'yyyy-MM-dd'))) {
        streak += 1;
        cursor = subDays(cursor, 1);
      }

      const rate = total === 0 ? 0 : Math.round((completed / total) * 100);
      return {
        totalTasks: total,
        completedTasks: completed,
        completionRate: rate,
        completedByDay: byDay,
        streakDays: streak,
      };
    }, [blocks]);

  const heatmapDays = useMemo(() => {
    const today = new Date();
    const start = subDays(today, 89);
    return Array.from({ length: 90 }, (_, i) => addDays(start, i));
  }, []);

  const focusHours = Math.floor(focusMinutesLogged / 60);
  const focusMins = focusMinutesLogged % 60;

  const handleExport = () => {
    const payload = createBackupPayload();
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slot-backup-${format(new Date(), 'yyyy-MM-dd')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Backup saved locally.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      importBackup(parsed);
      setStatusMsg('Backup restored.');
    } catch {
      setStatusMsg('Could not parse backup JSON.');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportIcs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseIcsToBlocks(text);
      const count = importBlocks(parsed, file.name);
      setStatusMsg(
        count > 0
          ? `Imported ${count} event${count === 1 ? '' : 's'}.`
          : 'No new events found in .ics file.'
      );
    } catch {
      setStatusMsg('Could not parse .ics file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex-1 overflow-auto bg-background p-4 md:p-8">
      <div className="max-w-4xl mx-auto flex flex-col gap-5">
        {/* Header & Backup Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-foreground">Telemetry</h2>
            <p className="text-[11px] text-foreground/55">
              100% local metrics · {diskPath ?? 'Browser storage preview'}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {statusMsg && (
              <span className="text-green font-medium animate-slot-fade mr-1">
                {statusMsg}
              </span>
            )}
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-surface px-3 py-1.5 font-medium hover:border-[var(--border-strong)] transition-colors duration-150"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => icsInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-surface px-3 py-1.5 font-medium hover:border-amber hover:text-amber transition-colors duration-150"
              title="Import offline .ics calendar events"
            >
              <CalendarPlus className="w-3.5 h-3.5" /> Import .ics
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber/40 bg-amber/12 text-amber px-3 py-1.5 font-medium hover:bg-amber/20 transition-colors duration-150"
            >
              <Upload className="w-3.5 h-3.5" /> Import JSON
            </button>
            <input
              ref={icsInputRef}
              type="file"
              accept=".ics,.ical,text/calendar"
              className="hidden"
              onChange={(e) => void handleImportIcs(e)}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleImportFile(e)}
            />
          </div>
        </div>

        {/* 3 Cozy Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-surface/80 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-foreground/60 font-medium">
              <span>Completion</span>
              <CheckCircle2 className="w-4 h-4 text-green" />
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-bold tabular-nums">{completionRate}%</span>
              <span className="text-xs text-foreground/55 tabular-nums">
                {completedTasks}/{totalTasks} slots
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-background overflow-hidden">
              <div
                className="h-full bg-green origin-left transition-transform duration-300"
                style={{ transform: `scaleX(${completionRate / 100})` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-surface/80 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-foreground/60 font-medium">
              <span>Deep Focus</span>
              <Clock className="w-4 h-4 text-amber" />
            </div>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-3xl font-bold text-amber">{focusHours}h</span>
              <span className="text-3xl font-bold text-amber">
                {focusMins.toString().padStart(2, '0')}m
              </span>
            </div>
            <div className="text-[11px] text-foreground/55">Logged across focus sessions</div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-surface/80 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-foreground/60 font-medium">
              <span>Active Streak</span>
              <Flame className="w-4 h-4 text-red" />
            </div>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-3xl font-bold text-red">{streakDays}</span>
              <span className="text-xs text-foreground/55 font-medium">
                {streakDays === 1 ? 'day' : 'days'}
              </span>
            </div>
            <div className="text-[11px] text-foreground/55">Consecutive days with done slots</div>
          </div>
        </div>

        {/* 90-Day Heatmap */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-surface/80 p-5 flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground/65">
              90-Day Rhythm
            </h3>
            <span className="text-[11px] text-foreground/50">0 · 1 · 2 · 3+ completed</span>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="grid grid-rows-7 grid-flow-col gap-1.5 w-max">
              {heatmapDays.map((day) => {
                const dayStr = format(day, 'yyyy-MM-dd');
                const count = completedByDay.get(dayStr) ?? 0;

                let cellStyle = 'bg-background border-[var(--border-subtle)]';
                if (count === 1) cellStyle = 'bg-amber/30 border-amber/40';
                if (count === 2) cellStyle = 'bg-amber/60 border-amber/70';
                if (count >= 3) cellStyle = 'bg-amber border-amber';

                return (
                  <div
                    key={dayStr}
                    className={`w-3.5 h-3.5 rounded-[3px] border transition-colors duration-150 ${cellStyle}`}
                    title={`${format(day, 'MMM d, yyyy')}: ${count} completed`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Desktop Preferences */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-surface/80 p-5 flex flex-col gap-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground/65">
            Desktop Preferences
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={() => setRemindersEnabled(!remindersEnabled)}
              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-background/50 px-3.5 py-2.5 text-left hover:border-[var(--border-strong)] transition-colors duration-150"
            >
              <span className="flex items-center gap-2.5">
                <Bell className={`w-4 h-4 ${remindersEnabled ? 'text-amber' : 'text-foreground/45'}`} />
                <span>
                  <span className="block font-semibold">Slot Start Reminders</span>
                  <span className="block text-[10px] text-foreground/55">
                    Notify when a scheduled block begins
                  </span>
                </span>
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  remindersEnabled
                    ? 'bg-amber/18 text-amber border border-amber/40'
                    : 'bg-surface text-foreground/50 border border-[var(--border-subtle)]'
                }`}
              >
                {remindersEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              disabled={!desktop}
              onClick={() => {
                const next = !autostart;
                setAutostart(next);
                void setAutostartEnabled(next).then(setAutostart);
              }}
              className={`flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-background/50 px-3.5 py-2.5 text-left transition-colors duration-150 ${
                desktop ? 'hover:border-[var(--border-strong)]' : 'opacity-60 cursor-not-allowed'
              }`}
              title={desktop ? 'Start silently in system tray at login' : 'Available in desktop app'}
            >
              <span className="flex items-center gap-2.5">
                <Power className={`w-4 h-4 ${autostart ? 'text-green' : 'text-foreground/45'}`} />
                <span>
                  <span className="block font-semibold">Launch at Startup</span>
                  <span className="block text-[10px] text-foreground/55">
                    {desktop ? 'Start quietly in tray (Ctrl+Shift+Space)' : 'Desktop app only'}
                  </span>
                </span>
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  autostart
                    ? 'bg-green/18 text-green border border-green/40'
                    : 'bg-surface text-foreground/50 border border-[var(--border-subtle)]'
                }`}
              >
                {autostart ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

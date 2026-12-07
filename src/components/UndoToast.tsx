import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useCalendarStore } from '@/store/useCalendarStore';
import { useShallow } from 'zustand/react/shallow';

export default function UndoToast() {
  const { undoSnapshot, undoLastAction, dismissUndo } = useCalendarStore(
    useShallow((s) => ({
      undoSnapshot: s.undoSnapshot,
      undoLastAction: s.undoLastAction,
      dismissUndo: s.dismissUndo,
    }))
  );

  useEffect(() => {
    if (!undoSnapshot) return;
    const timer = setTimeout(() => {
      dismissUndo();
    }, 4500);
    return () => clearTimeout(timer);
  }, [undoSnapshot, dismissUndo]);

  if (!undoSnapshot) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-lg border border-[var(--border-strong)] bg-surface px-3.5 py-2 text-xs shadow-md animate-slot-modal">
      <span className="text-foreground/85 font-medium">{undoSnapshot.label}</span>
      <button
        type="button"
        onClick={() => undoLastAction()}
        className="inline-flex items-center gap-1 rounded-md bg-color-amber/18 text-color-amber px-2 py-0.5 font-semibold hover:bg-color-amber/28 transition-colors duration-150"
      >
        <RotateCcw className="w-3 h-3" /> Undo
      </button>
      <button
        type="button"
        onClick={dismissUndo}
        className="p-0.5 rounded text-foreground/45 hover:text-foreground transition-colors duration-150"
        title="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

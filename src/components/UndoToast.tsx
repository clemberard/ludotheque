import { useEffect, useState } from 'react';
import { useData } from '../store/useData';

const DURATION_MS = 8000;

/** Bandeau « Jeu supprimé · Annuler », affiché quelques secondes après une suppression. */
export function UndoToast() {
  const undo = useData((s) => s.undo);
  const undoLast = useData((s) => s.undoLast);
  const dismiss = useData((s) => s.dismissUndo);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!undo) return;
    setError(undefined);
    const timer = setTimeout(() => {
      // Ne ferme que le bandeau qui a lancé ce minuteur.
      if (useData.getState().undo?.id === undo.id) dismiss();
    }, DURATION_MS);
    return () => clearTimeout(timer);
  }, [undo, dismiss]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(undefined), DURATION_MS);
    return () => clearTimeout(timer);
  }, [error]);

  if (!undo && !error) return null;

  const run = async () => {
    try {
      await undoLast();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mobile-nav-h)+0.75rem)] z-20 flex justify-center px-4 md:bottom-6 md:pl-64">
      <div
        role="status"
        className="pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-stone-900 px-4 py-2.5 text-sm text-white shadow-lg dark:bg-stone-200 dark:text-stone-900"
      >
        <span className="min-w-0 flex-1">{error ?? undo?.label}</span>
        {undo && !error && (
          <button type="button" onClick={() => void run()} className="shrink-0 font-semibold text-indigo-300 hover:text-indigo-200 dark:text-indigo-700">
            Annuler
          </button>
        )}
        <button
          type="button"
          onClick={() => (error ? setError(undefined) : dismiss())}
          aria-label="Fermer"
          className="shrink-0 rounded px-1 text-stone-400 hover:text-white dark:hover:text-stone-900"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

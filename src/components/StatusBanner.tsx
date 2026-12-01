import { useData } from '../store/useData';
import { applyUpdate, usePwa } from '../lib/pwa';

/** Bandeau d'état global : lecture seule (données invalides) ou erreur de chargement. */
export function StatusBanner() {
  const status = useData((s) => s.status);
  const error = useData((s) => s.error);
  const validation = useData((s) => s.validation);
  const init = useData((s) => s.init);

  if (status === 'readonly' && validation) {
    return (
      <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 md:px-8">
        <p className="font-semibold">Lecture seule : le fichier {validation.file} contient des erreurs.</p>
        <p className="mt-0.5">Aucune modification ne sera enregistrée tant qu’il n’est pas corrigé.</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 font-mono text-xs">
          {validation.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      </div>
    );
  }

  if (status === 'readonly') {
    return (
      <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 md:px-8">
        {error ?? 'Lecture seule.'}
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div role="alert" className="flex items-center justify-between gap-4 border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 md:px-8">
        <p>{error ?? 'Erreur de chargement.'}</p>
        <button onClick={() => void init()} className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white">
          Réessayer
        </button>
      </div>
    );
  }

  return null;
}

/** Nouvelle version de l'appli prête : on recharge quand l'utilisateur le décide (pas en pleine saisie). */
export function UpdateBanner() {
  const { waiting } = usePwa();
  if (!waiting) return null;
  return (
    <div role="status" className="flex items-center justify-between gap-4 border-b border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-900 md:px-8">
      <p>Une nouvelle version de l’appli est disponible.</p>
      <button onClick={applyUpdate} className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700 dark:hover:bg-indigo-500">
        Mettre à jour
      </button>
    </div>
  );
}

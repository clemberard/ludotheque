import { useData } from '../store/useData';

/** false en lecture seule (données invalides, token sans écriture) ou pendant le chargement. */
export function useCanEdit(): boolean {
  return useData((s) => s.status === 'ready');
}

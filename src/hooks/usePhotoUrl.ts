import { useEffect, useState } from 'react';
import { useData } from '../store/useData';

/**
 * URL affichable d'une photo du repo de données (privé : récupérée via l'API
 * puis convertie en blob:). Le store met ces URL en cache.
 */
export function usePhotoUrl(path: string | undefined): { url?: string; failed: boolean } {
  const store = useData((s) => s.store);
  const [state, setState] = useState<{ path?: string; url?: string; failed: boolean }>({ failed: false });

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    store.getPhotoUrl(path).then(
      (url) => !cancelled && setState({ path, url, failed: false }),
      () => !cancelled && setState({ path, failed: true }),
    );
    return () => {
      cancelled = true;
    };
  }, [store, path]);

  if (!path || state.path !== path) return { failed: false };
  return { url: state.url, failed: state.failed };
}

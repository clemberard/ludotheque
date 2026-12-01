import { useSyncExternalStore } from 'react';

/**
 * Service worker et installation de l'appli.
 * - `updateReady` : une nouvelle version est téléchargée et attend d'être activée.
 * - `installPrompt` : invite d'installation (Chrome/Edge/Android ; iOS n'en a pas).
 */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  waiting?: ServiceWorker;
  installPrompt?: BeforeInstallPromptEvent;
}

let state: PwaState = {};
const listeners = new Set<() => void>();
const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export function registerServiceWorker(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    set({ installPrompt: e as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => set({ installPrompt: undefined }));

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      const watch = (sw: ServiceWorker | null) => {
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          // Installée alors qu'une version tourne déjà : c'est une mise à jour.
          if (sw.state === 'installed' && navigator.serviceWorker.controller) set({ waiting: sw });
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) set({ waiting: reg.waiting });
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      // Vérifie les mises à jour au retour sur l'appli.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    } catch {
      // Pas de service worker (navigation privée, etc.) : l'appli marche quand même.
    }
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
}

/** Active la nouvelle version (la page se recharge). */
export function applyUpdate(): void {
  state.waiting?.postMessage('skip-waiting');
}

export async function promptInstall(): Promise<void> {
  const prompt = state.installPrompt;
  if (!prompt) return;
  await prompt.prompt();
  await prompt.userChoice.catch(() => undefined);
  set({ installPrompt: undefined });
}

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

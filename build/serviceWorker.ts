import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/**
 * Service worker minimal, généré au build (pas de dépendance) :
 * - met en cache l'appli (JS, CSS, icônes) à l'installation ;
 * - la page s'ouvre hors ligne (index.html en secours) ;
 * - ne touche jamais aux requêtes vers GitHub (les données ont leur propre
 *   cache et leur file d'attente hors ligne, dans IndexedDB).
 * Une nouvelle version attend que l'utilisateur la valide (message `skip-waiting`).
 */
export function swSource(version: string, files: string[]): string {
  return `// Généré au build — ne pas modifier.
const CACHE = 'ludotheque-${version}';
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ludotheque-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  if (req.mode === 'navigate') {
    // Réseau d'abord (index.html à jour), cache si hors ligne.
    event.respondWith(fetch(req).catch(() => caches.match('./')));
    return;
  }
  // Fichiers versionnés : cache d'abord.
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit ?? fetch(req)));
});
`;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...listFiles(path));
    else out.push(path);
  }
  return out;
}

export function serviceWorker(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'ludotheque-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(c) {
      config = c;
    },
    generateBundle(_, bundle) {
      const hash = createHash('sha256');
      const files = new Set<string>();
      for (const [name, item] of Object.entries(bundle)) {
        if (name.endsWith('.map')) continue;
        files.add(name);
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      if (config.publicDir) {
        for (const path of listFiles(config.publicDir)) {
          const name = relative(config.publicDir, path).split('\\').join('/');
          files.add(name);
          hash.update(name);
          hash.update(readFileSync(path));
        }
      }
      // Chemins relatifs au service worker (servi à la racine de `base`).
      const list = ['./', ...[...files].sort().map((f) => `./${f}`)];
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource(hash.digest('hex').slice(0, 12), list) });
    },
  };
}

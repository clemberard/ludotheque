import { beforeEach, describe, expect, it } from 'vitest';
import { GithubStore, DATA_PATHS } from './githubStore';
import { FakeGithub } from './fakeGithub';
import { GithubApi, GithubError, verifyConnection } from './api';
import { parseRepo } from './config';
import { MemoryKV } from '../../lib/kv';
import { DataValidationError } from '../validate';
import { serialize } from '../ops';
import type { Game, Player } from '../schema';
import type { StoreEvent } from '../DataStore';

const T = '2026-12-01T10:00:00.000Z';
const config = { owner: 'moi', repo: 'ludotheque-data', branch: 'main', token: 'github_pat_test' };

const game = (id: string, name: string): Game => ({ id, name, kind: 'base', status: 'owned', createdAt: T, updatedAt: T });
const player = (id: string, name: string): Player => ({ id, name });

let gh: FakeGithub;
let kv: MemoryKV;
const makeStore = (extra: Partial<typeof config & { canWrite: boolean }> = {}) =>
  new GithubStore({ ...config, ...extra }, { kv, fetchFn: gh.fetch });

/** Initialise le repo avec des fichiers valides. */
function seed(games: Game[] = [], players: Player[] = []) {
  gh.setText(DATA_PATHS.games, serialize(games));
  gh.setText(DATA_PATHS.plays, serialize([]));
  gh.setText(DATA_PATHS.players, serialize(players));
  gh.setText(DATA_PATHS.meta, serialize({ schemaVersion: 1 }));
}

beforeEach(() => {
  gh = new FakeGithub();
  kv = new MemoryKV();
});

describe('GithubStore — lecture', () => {
  it('crée les 4 fichiers au premier lancement sur un repo vide', async () => {
    const data = await makeStore().load();
    expect(data.games).toEqual([]);
    expect(gh.getText(DATA_PATHS.games)).toBe('[]\n');
    expect(gh.getJson(DATA_PATHS.meta)).toEqual({ schemaVersion: 1 });
    expect(gh.commits).toContain('Initialisation de games.json');
    expect(gh.commits).toHaveLength(4);
  });

  it('deux chargements simultanés ne créent les fichiers qu’une fois', async () => {
    const store = makeStore();
    const [a, b] = await Promise.all([store.load(), store.load()]);
    expect(a).toEqual(b);
    expect(gh.commits).toHaveLength(4);
  });

  it('ne recrée rien si les fichiers existent', async () => {
    seed([game('g1', 'Azul')]);
    const data = await makeStore().load();
    expect(data.games.map((g) => g.name)).toEqual(['Azul']);
    expect(gh.commits).toHaveLength(0);
  });

  it('envoie toutes les requêtes en cache: no-store et avec le token', async () => {
    seed();
    await makeStore().load();
    expect(gh.requests.length).toBeGreaterThan(0);
    expect(gh.requests.every((r) => r.cache === 'no-store')).toBe(true);
  });

  it('lit les fichiers > 1 Mo (contenu non inline) en brut', async () => {
    seed([game('g1', 'Pandémie')]);
    gh.largeFiles.add(DATA_PATHS.games);
    const data = await makeStore().load();
    expect(data.games[0]!.name).toBe('Pandémie');
  });

  it('signale un repo inaccessible au lieu de créer les fichiers', async () => {
    gh.repoExists = false;
    await expect(makeStore().load()).rejects.toMatchObject({ kind: 'not-found' });
    expect(gh.commits).toHaveLength(0);
  });

  it('refuse un fichier invalide et ne l’écrase jamais', async () => {
    seed();
    gh.setText(DATA_PATHS.games, '[{ "id": "g1", "name": "Azul" }');
    await expect(makeStore().load()).rejects.toBeInstanceOf(DataValidationError);
    expect(gh.commits).toHaveLength(0);
    expect(gh.getText(DATA_PATHS.games)).toBe('[{ "id": "g1", "name": "Azul" }');
  });

  it('traduit un 401 en erreur « token invalide »', async () => {
    gh.forceStatus = 401;
    const err = await makeStore().load().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GithubError);
    expect((err as GithubError).kind).toBe('auth');
    expect((err as Error).message).toMatch(/Token GitHub invalide ou expiré/);
  });
});

describe('GithubStore — écriture', () => {
  it('écrit en UTF-8 (accents et symboles préservés)', async () => {
    seed();
    const store = makeStore();
    await store.load();
    await store.apply([{ kind: 'upsert', collection: 'games', value: game('g1', 'Pandémie — Édition 10ᵉ € 🎲') }], 'Jeu ajouté : Pandémie');
    await store.retry();
    expect(gh.getJson<Game[]>(DATA_PATHS.games)[0]!.name).toBe('Pandémie — Édition 10ᵉ € 🎲');
    expect(gh.commits).toEqual(['Jeu ajouté : Pandémie']);
  });

  it('n’écrit que les fichiers touchés', async () => {
    seed();
    const store = makeStore();
    await store.load();
    await store.apply([{ kind: 'upsert', collection: 'players', value: player('p1', 'Julie') }], 'Joueur ajouté');
    await store.retry();
    const puts = gh.requests.filter((r) => r.method === 'PUT');
    expect(puts).toHaveLength(1);
    expect(puts[0]!.url).toContain('players.json');
  });

  it('résout un conflit en rejouant les ops sur la version distante', async () => {
    seed([game('g1', 'Azul')]);
    const store = makeStore();
    await store.load();
    // Un autre appareil ajoute un jeu entre-temps.
    gh.setText(DATA_PATHS.games, serialize([game('g1', 'Azul'), game('g2', 'Codenames')]));
    const events: StoreEvent[] = [];
    store.subscribe((e) => events.push(e));

    await store.apply([{ kind: 'upsert', collection: 'games', value: game('g3', 'Brass') }], 'Jeu ajouté : Brass');
    await store.retry();

    expect(gh.getJson<Game[]>(DATA_PATHS.games).map((g) => g.name)).toEqual(['Azul', 'Brass', 'Codenames']);
    // L'UI est prévenue de la modification venue d'ailleurs.
    const dataEvent = events.find((e) => e.type === 'data');
    expect(dataEvent && dataEvent.type === 'data' && dataEvent.data.games).toHaveLength(3);
    expect(store.getStatus()).toMatchObject({ state: 'idle', pending: 0 });
  });

  it('une suppression ailleurs + une modification ici : la modification gagne sans rien perdre d’autre', async () => {
    seed([game('g1', 'Azul'), game('g2', 'Codenames')]);
    const store = makeStore();
    await store.load();
    gh.setText(DATA_PATHS.games, serialize([game('g1', 'Azul')])); // g2 supprimé ailleurs
    await store.apply([{ kind: 'upsert', collection: 'games', value: { ...game('g1', 'Azul'), notes: 'Super' } }], 'Jeu modifié');
    await store.retry();
    expect(gh.getJson<Game[]>(DATA_PATHS.games)).toEqual([{ ...game('g1', 'Azul'), notes: 'Super' }]);
  });

  it('hors ligne : garde les modifications en file, les affiche, puis les envoie au retour', async () => {
    seed();
    const store = makeStore();
    await store.load();
    gh.offline = true;
    await store.apply([{ kind: 'upsert', collection: 'games', value: game('g1', 'Azul') }], 'Jeu ajouté : Azul');
    await store.retry();
    expect(store.getStatus()).toMatchObject({ state: 'offline', pending: 1 });

    // Rechargement de l'app hors ligne : cache + file d'attente.
    const reopened = makeStore();
    expect((await reopened.peekCache())?.games.map((g) => g.name)).toEqual(['Azul']);
    const offlineData = await reopened.load();
    expect(offlineData.games.map((g) => g.name)).toEqual(['Azul']);

    gh.offline = false;
    await reopened.retry();
    expect(reopened.getStatus()).toMatchObject({ state: 'idle', pending: 0 });
    expect(gh.getJson<Game[]>(DATA_PATHS.games).map((g) => g.name)).toEqual(['Azul']);
    expect(gh.commits).toEqual(['Jeu ajouté : Azul']);
  });

  it('rejouer une entrée déjà envoyée ne crée pas de commit vide', async () => {
    seed();
    const store = makeStore();
    await store.load();
    const op = { kind: 'upsert', collection: 'games', value: game('g1', 'Azul') } as const;
    await store.apply([op], 'Jeu ajouté');
    await store.apply([op], 'Jeu ajouté (rejeu)');
    await store.retry();
    expect(gh.commits).toEqual(['Jeu ajouté']);
  });

  it('erreur de permission : statut « error », modification gardée en file', async () => {
    seed();
    const store = makeStore();
    await store.load();
    gh.canPush = false;
    await store.apply([{ kind: 'upsert', collection: 'games', value: game('g1', 'Azul') }], 'Jeu ajouté');
    await store.retry();
    expect(store.getStatus()).toMatchObject({ state: 'error', pending: 1 });
    expect(store.getStatus().error).toMatch(/permission/);
  });

  it('fichier cassé à la main pendant la synchro : bloque les écritures', async () => {
    seed([game('g1', 'Azul')]);
    const store = makeStore();
    await store.load();
    gh.setText(DATA_PATHS.games, '{ cassé');
    const events: StoreEvent[] = [];
    store.subscribe((e) => events.push(e));
    await store.apply([{ kind: 'upsert', collection: 'games', value: game('g2', 'Brass') }], 'Jeu ajouté');
    await store.retry();
    expect(events.some((e) => e.type === 'invalid')).toBe(true);
    expect(gh.getText(DATA_PATHS.games)).toBe('{ cassé');
    await expect(store.apply([], 'x')).rejects.toThrow(/invalides/);
  });

  it('abandonner les modifications en attente recharge l’état distant', async () => {
    seed([game('g1', 'Azul')]);
    const store = makeStore();
    await store.load();
    gh.offline = true;
    await store.apply([{ kind: 'delete', collection: 'games', id: 'g1' }], 'Jeu supprimé');
    await store.retry();
    gh.offline = false;
    const data = await store.discardPending();
    expect(data.games.map((g) => g.name)).toEqual(['Azul']);
    expect(store.getStatus().pending).toBe(0);
  });

  it('token en lecture seule : refuse d’écrire et ne crée pas les fichiers', async () => {
    const store = makeStore({ canWrite: false });
    await store.load();
    expect(gh.commits).toHaveLength(0);
    await expect(store.apply([], 'x')).rejects.toThrow(/lecture/);
  });
});

describe('GithubStore — photos', () => {
  it('envoie la photo en binaire et la relit', async () => {
    seed();
    const store = makeStore();
    await store.load();
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    await store.uploadPhoto('photos/plays/pl1-1.webp', new Blob([bytes], { type: 'image/webp' }));
    await store.retry();
    expect([...gh.files.get('photos/plays/pl1-1.webp')!.bytes]).toEqual([...bytes]);

    const fresh = makeStore();
    await fresh.load();
    const url = await fresh.getPhotoUrl('photos/plays/pl1-1.webp');
    expect(url).toMatch(/^blob:/);
  });

  it('remplace une photo existante (sha récupéré automatiquement)', async () => {
    seed();
    gh.files.set('photos/games/g1.webp', { sha: 'old', bytes: new Uint8Array([1]) });
    const store = makeStore();
    await store.load();
    await store.uploadPhoto('photos/games/g1.webp', new Blob([new Uint8Array([9, 9])]));
    await store.retry();
    expect([...gh.files.get('photos/games/g1.webp')!.bytes]).toEqual([9, 9]);
  });
});

describe('verifyConnection', () => {
  it('renvoie le login et le droit d’écriture', async () => {
    seed();
    expect(await verifyConnection(config, gh.fetch)).toEqual({ login: 'tester', canWrite: true, isPrivate: true });
  });

  it('explique une branche introuvable', async () => {
    await expect(verifyConnection({ ...config, branch: 'master' }, gh.fetch)).rejects.toThrow(/Branche « master » introuvable/);
  });

  it('détecte la limite d’appels', async () => {
    const api = new GithubApi(config, async () => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }));
    await expect(api.getUser()).rejects.toMatchObject({ kind: 'rate-limit' });
  });
});

describe('parseRepo', () => {
  it('accepte owner/repo et les URL collées', () => {
    expect(parseRepo('moi/ludotheque-data')).toEqual({ owner: 'moi', repo: 'ludotheque-data' });
    expect(parseRepo('https://github.com/moi/ludotheque-data/')).toEqual({ owner: 'moi', repo: 'ludotheque-data' });
    expect(parseRepo('git@github.com:moi/ludotheque-data.git')).toEqual({ owner: 'moi', repo: 'ludotheque-data' });
    expect(parseRepo('ludotheque-data')).toBeUndefined();
  });
});

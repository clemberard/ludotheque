import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { GameThumb } from '../components/GameThumb';
import { PageHeader } from '../components/PageHeader';
import { PlusIcon, ShuffleIcon } from '../components/Icons';
import { Alert } from '../components/ui';
import {
  activeFilterCount,
  defaultFilters,
  filterGames,
  filtersFromParams,
  filtersToParams,
  isLent,
  playSummaries,
  type GamePlaySummary,
  type LibraryFilters,
  type SortKey,
  type StatusFilter,
} from '../collection/library';
import { formatDuration, formatPlayers, plural } from '../lib/format';
import { formatDateShort } from '../lib/dates';
import { useCanEdit } from '../hooks/useCanEdit';

type View = 'grid' | 'list';
const VIEW_KEY = 'ludotheque:libraryView';

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: 'owned', label: 'Collection' },
  { value: 'wishlist', label: 'Envies' },
  { value: 'sold', label: 'Vendus' },
  { value: 'given', label: 'Donnés' },
  { value: 'all', label: 'Tous' },
];

const sortOptions: { value: SortKey; label: string }[] = [
  { value: 'name', label: 'Nom' },
  { value: 'lastPlayed', label: 'Dernière partie' },
  { value: 'playCount', label: 'Nombre de parties' },
  { value: 'purchaseDate', label: 'Date d’achat' },
  { value: 'added', label: 'Ajout récent' },
];

const durationOptions = [15, 30, 45, 60, 90, 120];

function subtitle(summary: GamePlaySummary | undefined): string {
  const count = summary?.playCount ?? 0;
  const parts = [count === 0 ? 'Jamais joué' : plural(count, 'partie')];
  if (summary?.lastPlayed) parts.push(`dernière le ${formatDateShort(summary.lastPlayed)}`);
  return parts.join(' · ');
}

const chip = (active: boolean) =>
  `rounded-full border px-3 py-1.5 text-sm font-medium transition ${
    active ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-stone-300 bg-card text-stone-700 hover:bg-stone-50'
  }`;

export function LibraryPage() {
  const games = useData((s) => s.data.games);
  const plays = useData((s) => s.data.plays);
  const status = useData((s) => s.status);
  const canEdit = useCanEdit();
  // Message laissé par l'écran précédent (ex. « 12 jeux ajoutés. »).
  const flash = (useLocation().state as { flash?: string } | null)?.flash;

  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const update = (patch: Partial<LibraryFilters>) => setParams(filtersToParams({ ...filters, ...patch }), { replace: true });

  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'));
  const changeView = (v: View) => {
    setView(v);
    localStorage.setItem(VIEW_KEY, v);
  };
  const [showFilters, setShowFilters] = useState(() => activeFilterCount(filters) > 0);

  const summaries = useMemo(() => playSummaries(plays), [plays]);
  const visible = useMemo(() => filterGames(games, summaries, filters), [games, summaries, filters]);
  const filterCount = activeFilterCount(filters);
  const ownedCount = games.filter((g) => g.kind === 'base' && g.status === 'owned').length;

  return (
    <>
      <PageHeader
        title="Ludothèque"
        subtitle={status === 'loading' && games.length === 0 ? 'Chargement…' : plural(ownedCount, 'jeu', 'jeux') + ' dans la collection'}
        actions={
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/hasard"
              title="On joue à quoi ?"
              aria-label="On joue à quoi ?"
              className="inline-flex items-center rounded-lg border border-stone-300 bg-card p-2 text-stone-600 shadow-xs hover:bg-stone-50"
            >
              <ShuffleIcon className="size-5" />
            </Link>
            {canEdit && (
              <>
                <Link
                  to="/jeux/lot"
                  className="inline-flex items-center rounded-lg border border-stone-300 bg-card px-3 py-2 text-sm font-medium shadow-xs hover:bg-stone-50"
                >
                  Plusieurs
                </Link>
                <Link
                  to="/jeux/nouveau"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 dark:hover:bg-indigo-500"
                >
                  <PlusIcon className="size-4" />
                  <span>Ajouter</span>
                </Link>
              </>
            )}
          </div>
        }
      />

      {flash && (
        <div className="mb-3">
          <Alert tone="success">{flash}</Alert>
        </div>
      )}

      {/* Recherche + tri + bascule filtres */}
      <div className="mb-3 flex flex-wrap gap-2">
        <input
          type="search"
          value={filters.q}
          onChange={(e) => update({ q: e.target.value })}
          placeholder="Rechercher un jeu, un éditeur, un tag…"
          aria-label="Rechercher"
          className="min-w-0 flex-1 basis-60 rounded-lg border border-stone-300 bg-card px-3 py-2 text-base shadow-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:text-sm"
        />
        <select
          value={filters.sort}
          onChange={(e) => update({ sort: e.target.value as SortKey })}
          aria-label="Trier par"
          className="rounded-lg border border-stone-300 bg-card px-2 py-2 text-sm"
        >
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>
              Tri : {o.label}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setShowFilters((v) => !v)} className={chip(filterCount > 0)} aria-expanded={showFilters}>
          Filtres{filterCount > 0 && ` (${filterCount})`}
        </button>
        <div className="flex overflow-hidden rounded-lg border border-stone-300 bg-card text-sm" role="group" aria-label="Affichage">
          {(['grid', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => changeView(v)}
              aria-pressed={view === v}
              className={`px-3 py-1.5 ${view === v ? 'bg-stone-100 font-medium' : 'text-stone-500'}`}
            >
              {v === 'grid' ? 'Grille' : 'Liste'}
            </button>
          ))}
        </div>
      </div>

      {showFilters && (
        <div className="mb-4 space-y-3 rounded-2xl border border-stone-200 bg-card p-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Statut">
            {statusOptions.map((o) => (
              <button key={o.value} type="button" className={chip(filters.status === o.value)} onClick={() => update({ status: o.value })}>
                {o.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 text-sm">
            <label className="flex items-center gap-2">
              Jouable à
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                value={filters.players ?? ''}
                onChange={(e) => update({ players: Number(e.target.value) || undefined })}
                className="w-16 rounded-lg border border-stone-300 px-2 py-1.5 text-base sm:text-sm"
              />
              joueurs
            </label>
            <label className="flex items-center gap-2">
              Durée max
              <select
                value={filters.maxDuration ?? ''}
                onChange={(e) => update({ maxDuration: Number(e.target.value) || undefined })}
                className="rounded-lg border border-stone-300 bg-card px-2 py-1.5"
              >
                <option value="">—</option>
                {durationOptions.map((d) => (
                  <option key={d} value={d}>
                    {formatDuration(d)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={filters.neverPlayed} onChange={(e) => update({ neverPlayed: e.target.checked })} className="size-4 accent-indigo-600" />
              Jamais joué
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={filters.lent} onChange={(e) => update({ lent: e.target.checked })} className="size-4 accent-indigo-600" />
              Prêté
            </label>
            {filterCount > 0 && (
              <button
                type="button"
                className="text-indigo-700 underline-offset-2 hover:underline"
                onClick={() => update({ ...defaultFilters, q: filters.q, sort: filters.sort })}
              >
                Réinitialiser
              </button>
            )}
          </div>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-card p-8 text-center text-sm text-stone-600">
          {games.length === 0 ? (
            <>
              <p>Ta ludothèque est vide.</p>
              {canEdit && (
                <p className="mt-2 space-x-3">
                  <Link to="/jeux/lot" className="font-medium text-indigo-700 hover:underline">
                    Coller une liste de jeux
                  </Link>
                  <Link to="/jeux/nouveau" className="font-medium text-indigo-700 hover:underline">
                    Ajouter un jeu
                  </Link>
                </p>
              )}
            </>
          ) : (
            <p>Aucun jeu ne correspond à ces critères.</p>
          )}
        </div>
      ) : view === 'grid' ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((game) => (
            <li key={game.id}>
              <Link
                to={`/jeux/${game.id}`}
                className="block overflow-hidden rounded-2xl border border-stone-200 bg-card shadow-xs transition hover:shadow-md"
              >
                <div className="relative">
                  <GameThumb game={game} className="aspect-[4/3] w-full text-3xl" />
                  {isLent(game) && (
                    <span className="absolute top-2 left-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Prêté</span>
                  )}
                </div>
                <div className="p-3">
                  <p className="truncate font-medium">{game.name}</p>
                  <p className="mt-0.5 truncate text-xs text-stone-500">{subtitle(summaries.get(game.id))}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-card">
          {visible.map((game) => (
            <li key={game.id}>
              <Link to={`/jeux/${game.id}`} className="flex items-center gap-3 p-3 hover:bg-stone-50">
                <GameThumb game={game} className="size-12 shrink-0 rounded-xl text-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {game.name}
                    {isLent(game) && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Prêté</span>}
                  </p>
                  <p className="truncate text-xs text-stone-500">
                    {subtitle(summaries.get(game.id))} · {formatPlayers(game)}
                    {game.playTimeMin ? ` · ${formatDuration(game.playTimeMin)}` : ''}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { GameThumb } from '../components/GameThumb';
import { PageHeader } from '../components/PageHeader';
import { FilterIcon, GamepadIcon, GridIcon, ListIcon, PlusIcon, SearchIcon, ShuffleIcon, StackIcon } from '../components/Icons';
import { Alert, Segmented, buttonClass, chipClass } from '../components/ui';
import { StarRating } from '../components/StarRating';
import { hasVideoGames, isVideo, mediumOptions, platformsOf } from '../collection/medium';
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
  { value: 'rating', label: 'Mieux notés' },
  { value: 'priority', label: 'Priorité d’envie' },
];

const durationOptions = [15, 30, 45, 60, 90, 120];

function subtitle(summary: GamePlaySummary | undefined): string {
  const count = summary?.playCount ?? 0;
  const parts = [count === 0 ? 'Jamais joué' : plural(count, 'partie')];
  if (summary?.lastPlayed) parts.push(`dernière le ${formatDateShort(summary.lastPlayed)}`);
  return parts.join(' · ');
}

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
  const showMedium = hasVideoGames(games);
  const videoCount = games.filter((g) => g.kind === 'base' && g.status === 'owned' && isVideo(g)).length;
  const platforms = useMemo(() => platformsOf(games.filter(isVideo)), [games]);

  return (
    <>
      <PageHeader
        title="Ludothèque"
        subtitle={status === 'loading' && games.length === 0 ? 'Chargement…' : plural(ownedCount, 'jeu', 'jeux') + ' dans la collection' + (videoCount ? `, dont ${plural(videoCount, 'jeu vidéo', 'jeux vidéo')}` : '')}
        actions={
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/hasard"
              title="On joue à quoi ?"
              aria-label="On joue à quoi ?"
              className={buttonClass('secondary', 'size-11 rounded-full! px-0! text-violet-600 md:size-10')}
            >
              <ShuffleIcon className="size-5" strokeWidth={2} />
            </Link>
            {canEdit && (
              <>
                <Link
                  to="/jeux/lot"
                  title="Ajouter plusieurs jeux"
                  aria-label="Ajouter plusieurs jeux"
                  className={buttonClass('secondary', 'size-11 rounded-full! px-0! md:size-10')}
                >
                  <StackIcon className="size-5" strokeWidth={2} />
                </Link>
                <Link to="/jeux/nouveau" className={buttonClass('primary', 'rounded-full! pl-3.5')}>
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

      {/* Jeux de société / jeux vidéo : visible dès qu'il y a un jeu vidéo */}
      {showMedium && (
        <div className="mb-3 space-y-3">
          <Segmented label="Support" value={filters.medium} onChange={(medium) => update({ medium, platform: undefined })} options={mediumOptions} />
          {filters.medium === 'video' && platforms.length > 1 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Plateforme">
              <button type="button" className={chipClass(!filters.platform)} onClick={() => update({ platform: undefined })}>
                Toutes
              </button>
              {platforms.map((p) => (
                <button key={p} type="button" className={chipClass(filters.platform === p)} onClick={() => update({ platform: p })}>
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recherche + tri + bascule filtres */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative block min-w-0 flex-1 basis-full sm:basis-60">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            value={filters.q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder={showMedium ? 'Rechercher un jeu, une console…' : 'Rechercher un jeu, un éditeur, un tag…'}
            aria-label="Rechercher"
            className="input w-full rounded-2xl py-3 pl-11 shadow-card md:text-sm"
          />
        </label>
        <select
          value={filters.sort}
          onChange={(e) => update({ sort: e.target.value as SortKey })}
          aria-label="Trier par"
          className="input min-h-10 min-w-0 flex-1 rounded-full py-2 pr-8 pl-3.5 text-sm font-medium sm:flex-none"
        >
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>
              Tri : {o.label}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setShowFilters((v) => !v)} className={`${chipClass(filterCount > 0)} min-h-10 gap-1.5`} aria-expanded={showFilters}>
          <FilterIcon className="size-4" strokeWidth={2.2} />
          Filtres
          {filterCount > 0 && <span className="rounded-full bg-white/25 px-1.5 text-xs">{filterCount}</span>}
        </button>
        <div className="flex rounded-full bg-stone-900/5 p-1 dark:bg-white/5" role="group" aria-label="Affichage">
          {(['grid', 'list'] as const).map((v) => {
            const Icon = v === 'grid' ? GridIcon : ListIcon;
            return (
              <button
                key={v}
                type="button"
                onClick={() => changeView(v)}
                aria-pressed={view === v}
                aria-label={v === 'grid' ? 'Grille' : 'Liste'}
                title={v === 'grid' ? 'Grille' : 'Liste'}
                className={`press flex size-8 items-center justify-center rounded-full ${view === v ? 'bg-card text-indigo-700 shadow-card' : 'text-stone-500'}`}
              >
                <Icon className="size-[18px]" strokeWidth={2} />
              </button>
            );
          })}
        </div>
      </div>

      {showFilters && (
        <div className="card mb-4 animate-rise space-y-4 p-4">
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Statut">
            {statusOptions.map((o) => (
              <button key={o.value} type="button" className={chipClass(filters.status === o.value)} onClick={() => update({ status: o.value })}>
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
                className="w-16 input px-2.5 py-2 md:text-sm"
              />
              joueurs
            </label>
            <label className="flex items-center gap-2">
              Durée max
              <select
                value={filters.maxDuration ?? ''}
                onChange={(e) => update({ maxDuration: Number(e.target.value) || undefined })}
                className="input px-2.5 py-2 md:text-sm"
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
                onClick={() => update({ ...defaultFilters, q: filters.q, sort: filters.sort, medium: filters.medium, platform: filters.platform })}
              >
                Réinitialiser
              </button>
            )}
          </div>
        </div>
      )}

      {filters.status === 'wishlist' && visible.length > 0 && (
        <Link to="/envies" className={buttonClass('secondary', 'mb-4 w-full sm:w-auto')}>
          🎁 Partager ma liste d’envies
        </Link>
      )}

      {visible.length === 0 ? (
        <div className="empty-state">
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
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {visible.map((game, i) => {
            const count = summaries.get(game.id)?.playCount ?? 0;
            return (
              <li key={game.id} className="animate-pop" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                <Link
                  to={`/jeux/${game.id}`}
                  className="card press group block overflow-hidden p-1.5 hover:shadow-lift"
                >
                  <div className="relative overflow-hidden rounded-[1.1rem]">
                    <GameThumb game={game} className="aspect-square w-full font-display text-4xl transition duration-300 group-hover:scale-105" />
                    <div className="absolute inset-x-1.5 top-1.5 flex items-start justify-between gap-1">
                      {isLent(game) ? (
                        <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-bold text-amber-950 shadow-sm">Prêté</span>
                      ) : (
                        <span />
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold shadow-sm backdrop-blur-md ${
                          count === 0 ? 'bg-black/35 text-white/90' : 'bg-white/85 text-stone-900 dark:bg-black/50 dark:text-white'
                        }`}
                      >
                        {count === 0 ? 'Neuf' : `${count}×`}
                      </span>
                    </div>
                    {isVideo(game) && (
                      <span className="absolute bottom-1.5 left-1.5 inline-flex max-w-[calc(100%-0.75rem)] items-center gap-1 rounded-full bg-stone-950/70 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm backdrop-blur-md">
                        <GamepadIcon className="size-3.5 shrink-0" strokeWidth={2.2} />
                        <span className="truncate">{game.platform ?? 'Jeu vidéo'}</span>
                      </span>
                    )}
                  </div>
                  <div className="px-1.5 pt-2 pb-1">
                    <p className="truncate leading-tight font-semibold">{game.name}</p>
                    <p className="mt-0.5 truncate text-xs text-stone-500">{subtitle(summaries.get(game.id))}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="card divide-y divide-stone-100 overflow-hidden">
          {visible.map((game) => (
            <li key={game.id}>
              <Link to={`/jeux/${game.id}`} className="flex items-center gap-3 px-3.5 py-3 transition active:bg-stone-50 md:hover:bg-stone-50">
                <GameThumb game={game} className="size-13 shrink-0 rounded-2xl text-sm shadow-sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {game.name}
                    {isLent(game) && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Prêté</span>}
                  </p>
                  {game.rating && (
                    <div className="leading-none">
                      <StarRating value={game.rating} size="sm" />
                    </div>
                  )}
                  <p className="truncate text-xs text-stone-500">
                    {isVideo(game) && (
                      <span className="mr-1 inline-flex items-center gap-0.5 font-semibold text-stone-700 dark:text-stone-300">
                        <GamepadIcon className="size-3.5" strokeWidth={2.2} />
                        {game.platform ?? 'Jeu vidéo'} ·
                      </span>
                    )}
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

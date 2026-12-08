import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Field, Section, Segmented, SelectField } from '../components/ui';
import { Heatmap } from '../components/charts/Heatmap';
import { MonthCalendar } from '../components/charts/MonthCalendar';
import { playsByDay } from '../stats/history';
import { formatDate, formatDateShort, parseISODate, todayISO } from '../lib/dates';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { PlayRow } from '../components/PlayRow';
import { PlusIcon, ReplayIcon, SearchIcon } from '../components/Icons';
import { formatDuration, plural } from '../lib/format';
import { eveningPath, groupEvenings, type Evening } from '../plays/evenings';
import { compareText, distinctValues } from '../lib/text';
import { downloadText } from '../lib/download';
import { csvFileName, playsCsv } from '../data/csv';
import { baseGameId } from '../stats/common';
import { activeFilterCount, emptyPlayFilters, filterPlays, hasFilters, playFiltersFromParams, playFiltersToParams, type PlayFilters } from '../plays/filter';
import { useCanEdit } from '../hooks/useCanEdit';
import type { Game, Play, Player } from '../data/schema';

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const monthLabel = (date: string) => {
  const s = monthFormat.format(parseISODate(date.slice(0, 7) + '-01'));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const eveningMinutes = (e: Evening) => e.plays.reduce((n, p) => n + (p.durationMin ?? 0), 0);

const modeOptions: { value: Play['mode']; label: string }[] = [
  { value: 'competitive', label: 'Compétitif' },
  { value: 'coop', label: 'Coopératif' },
  { value: 'teams', label: 'Équipes' },
];

function FilterPanel({
  filters,
  update,
  clear,
  options,
  onExport,
  exportCount,
}: {
  filters: PlayFilters;
  update: (patch: Partial<PlayFilters>) => void;
  clear: () => void;
  options: { games: Game[]; players: Player[]; locations: string[] };
  onExport: () => void;
  exportCount: number;
}) {
  const count = activeFilterCount(filters);
  return (
    <details open={count > 0} className="card group mb-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <span>
          Filtres{count > 0 && <span className="btn-brand ml-1.5 rounded-full px-1.5 py-0.5 text-xs shadow-none!">{count}</span>}
        </span>
        <span className="text-stone-400 transition group-open:rotate-180" aria-hidden="true">▾</span>
      </summary>
      <div className="grid gap-3 border-t border-stone-100 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField label="Joueur" value={filters.player ?? ''} onChange={(e) => update({ player: e.target.value || undefined })}>
          <option value="">Tous</option>
          {options.players.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </SelectField>
        <SelectField label="Jeu" value={filters.game ?? ''} onChange={(e) => update({ game: e.target.value || undefined })}>
          <option value="">Tous</option>
          {options.games.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </SelectField>
        <SelectField label="Mode" value={filters.mode ?? ''} onChange={(e) => update({ mode: (e.target.value || undefined) as Play['mode'] | undefined })}>
          <option value="">Tous</option>
          {modeOptions.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </SelectField>
        <SelectField label="Lieu" value={filters.location ?? ''} onChange={(e) => update({ location: e.target.value || undefined })}>
          <option value="">Tous</option>
          {options.locations.map((l) => (
            <option key={l} value={l}>{l}</option>
          ))}
        </SelectField>
        <Field label="Du" type="date" value={filters.from ?? ''} max={filters.to} onChange={(e) => update({ from: e.target.value || undefined })} />
        <Field label="Au" type="date" value={filters.to ?? ''} min={filters.from} onChange={(e) => update({ to: e.target.value || undefined })} />
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-3">
          <Button onClick={onExport} disabled={exportCount === 0}>
            Exporter {plural(exportCount, 'partie')} en CSV
          </Button>
          {(count > 0 || filters.q) && (
            <Button variant="ghost" onClick={clear}>
              Effacer les filtres
            </Button>
          )}
        </div>
      </div>
    </details>
  );
}

export function PlaysPage() {
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const players = useData((s) => s.data.players);
  const canEdit = useCanEdit();

  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  // Filtres et vue calendrier gardés dans l'URL (le retour arrière les conserve).
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => playFiltersFromParams(params), [params]);
  const update = (patch: Partial<PlayFilters>) => setParams((prev) => playFiltersToParams({ ...filters, ...patch }, prev), { replace: true });
  const filtered = useMemo(() => filterPlays(plays, filters, games, players), [plays, filters, games, players]);
  const filtering = hasFilters(filters);

  /** Parties les plus récentes d'abord, groupées par mois. */
  const months = useMemo(() => {
    const groups: { month: string; plays: Play[] }[] = [];
    for (const p of [...filtered].reverse()) {
      const month = p.date.slice(0, 7);
      const last = groups.at(-1);
      if (last?.month === month) last.plays.push(p);
      else groups.push({ month, plays: [p] });
    }
    return groups;
  }, [filtered]);

  // Choix proposés : seulement ce qui apparaît dans les parties.
  const options = useMemo(() => {
    const gameIds = new Set(plays.map((p) => baseGameId(p, gamesById)));
    const playerIds = new Set(plays.flatMap((p) => p.participants.map((x) => x.playerId)));
    return {
      games: games.filter((g) => gameIds.has(g.id)).sort((a, b) => compareText(a.name, b.name)),
      players: players.filter((p) => playerIds.has(p.id)).sort((a, b) => compareText(a.name, b.name)),
      locations: distinctValues(plays.map((p) => p.location)),
    };
  }, [plays, games, players, gamesById]);

  const row = (play: Play) => (
    <li key={play.id} className="flex items-center">
      <Link to={`/parties/${play.id}`} className="block min-w-0 flex-1 transition active:bg-stone-50 md:hover:bg-stone-50">
        <PlayRow play={play} game={gamesById.get(play.gameId)} players={playersById} expansions={gamesById} />
      </Link>
      {canEdit && gamesById.has(play.gameId) && (
        <Link
          to={`/parties/nouvelle?depuis=${play.id}`}
          title="Rejouer (mêmes joueurs, aujourd’hui)"
          aria-label={`Rejouer à ${gamesById.get(play.gameId)!.name} avec les mêmes joueurs`}
          className="press mr-2.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
        >
          <ReplayIcon className="size-5" />
        </Link>
      )}
    </li>
  );

  const exportCsv = () => downloadText(csvFileName('parties'), playsCsv(filtered, games, players), 'text/csv;charset=utf-8');

  const view = params.get('vue') === 'calendrier' ? 'calendar' : 'list';
  const today = todayISO();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string>();
  const byDay = useMemo(() => playsByDay(plays), [plays]);
  const dayCounts = useMemo(() => new Map([...byDay].map(([d, l]) => [d, l.length])), [byDay]);
  const selectDay = (day: string) => {
    setSelectedDay(day);
    setMonth(day.slice(0, 7));
  };
  const viewToggle = (
    <div className="mb-4">
      <Segmented
        label="Affichage"
        value={view}
        onChange={(v) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              if (v === 'calendar') next.set('vue', 'calendrier');
              else next.delete('vue');
              return next;
            },
            { replace: true },
          )
        }
        options={[
          { value: 'list', label: 'Liste' },
          { value: 'calendar', label: 'Calendrier' },
        ]}
      />
    </div>
  );

  if (view === 'calendar') {
    const dayPlays = selectedDay ? (byDay.get(selectedDay) ?? []) : [];
    return (
      <>
        <PageHeader title="Parties" subtitle={plural(plays.length, 'partie')} />
        {viewToggle}
        <Section title="12 derniers mois">
          <Heatmap counts={dayCounts} end={today} selected={selectedDay} onSelect={selectDay} />
        </Section>
        <Section title="Mois">
          <MonthCalendar
            month={month}
            onMonthChange={setMonth}
            byDay={byDay}
            gamesById={gamesById}
            today={today}
            selected={selectedDay}
            onSelect={setSelectedDay}
          />
        </Section>
        {selectedDay && (
          <Section title={formatDate(selectedDay)}>
            {dayPlays.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone-500">
                Aucune partie ce jour-là.
                {canEdit && selectedDay <= today && (
                  <Link to={`/parties/nouvelle?date=${selectedDay}`} className="font-medium text-indigo-700 hover:underline">
                    Ajouter une partie à cette date
                  </Link>
                )}
              </div>
            ) : (
              <ul className="-mx-3 -my-3 divide-y divide-stone-100">
                {dayPlays.map((play) => (
                  <li key={play.id} className="flex items-center">
                    <Link to={`/parties/${play.id}`} className="block min-w-0 flex-1 hover:bg-stone-50">
                      <PlayRow play={play} game={gamesById.get(play.gameId)} players={playersById} expansions={gamesById} />
                    </Link>
                    {canEdit && gamesById.has(play.gameId) && (
                      <Link
                        to={`/parties/nouvelle?depuis=${play.id}`}
                        title="Rejouer (mêmes joueurs, aujourd’hui)"
                        aria-label={`Rejouer à ${gamesById.get(play.gameId)!.name} avec les mêmes joueurs`}
                        className="press mr-2.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                      >
                        <ReplayIcon className="size-5" />
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Parties"
        subtitle={filtering ? `${plural(filtered.length, 'partie')} sur ${plays.length}` : plural(plays.length, 'partie')}
        actions={
          canEdit && (
            <Link
              to="/parties/nouvelle"
              className="hidden items-center gap-1.5 rounded-lg btn-brand press px-3 py-2 text-sm font-semibold md:inline-flex"
            >
              <PlusIcon className="size-4" /> Nouvelle partie
            </Link>
          )
        }
      />
      {viewToggle}
      <label className="relative mb-3 block">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-400" />
        <input
          type="search"
          value={filters.q}
          onChange={(e) => update({ q: e.target.value })}
          placeholder="Rechercher un jeu, un joueur, un lieu…"
          aria-label="Rechercher une partie"
          className="input block w-full rounded-2xl py-3 pl-11 shadow-card md:text-sm"
        />
      </label>
      {plays.length > 0 && (
        <FilterPanel
          filters={filters}
          update={update}
          clear={() => setParams((prev) => playFiltersToParams(emptyPlayFilters, prev), { replace: true })}
          options={options}
          onExport={exportCsv}
          exportCount={filtered.length}
        />
      )}

      {plays.length === 0 ? (
        <div className="empty-state">
          <p>Aucune partie enregistrée.</p>
          {canEdit && (
            <Link to="/parties/nouvelle" className="mt-2 inline-block font-medium text-indigo-700 hover:underline">
              Enregistrer une partie
            </Link>
          )}
        </div>
      ) : months.length === 0 ? (
        <p className="text-sm text-stone-500">Aucune partie ne correspond.</p>
      ) : (
        <div className="space-y-6">
          {months.map(({ month, plays: list }) => (
            <section key={month}>
              <h2 className="mb-2.5 flex items-baseline gap-2 px-1 text-lg font-bold">
                {monthLabel(month)}
                <span className="rounded-full bg-stone-900/5 px-2 py-0.5 font-sans text-xs font-semibold text-stone-500 dark:bg-white/10">{list.length}</span>
              </h2>
              <ul className="card divide-y divide-stone-100 overflow-hidden">
                {groupEvenings(list).map((evening) =>
                  evening.plays.length > 1 ? (
                    // Plusieurs parties le même jour au même lieu : une soirée
                    <li key={`${evening.date}|${evening.location ?? ''}`} className="border-l-4 border-violet-400">
                      <Link
                        to={eveningPath(evening)}
                        className="flex items-center justify-between gap-3 bg-violet-50/70 px-3.5 py-2 text-sm transition active:bg-violet-100 md:hover:bg-violet-100 dark:bg-violet-500/10"
                      >
                        <span className="min-w-0 truncate font-semibold text-violet-900 dark:text-violet-200">
                          🌙 Soirée du {formatDateShort(evening.date)}
                          {evening.location ? ` · ${evening.location}` : ''}
                        </span>
                        <span className="shrink-0 text-xs font-medium text-violet-700 dark:text-violet-300">
                          {plural(evening.plays.length, 'partie')}
                          {eveningMinutes(evening) ? ` · ${formatDuration(eveningMinutes(evening))}` : ''} →
                        </span>
                      </Link>
                      <ul className="divide-y divide-stone-100">{evening.plays.map(row)}</ul>
                    </li>
                  ) : (
                    row(evening.plays[0]!)
                  ),
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

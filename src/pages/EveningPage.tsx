import { useMemo } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PageHeader } from '../components/PageHeader';
import { PlayRow } from '../components/PlayRow';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { GameThumb } from '../components/GameThumb';
import { Section } from '../components/ui';
import { StatTile } from '../components/charts/StatTile';
import { ClockIcon, DiceIcon, TrophyIcon } from '../components/Icons';
import { eveningOf, eveningSummary } from '../plays/evenings';
import { formatDate } from '../lib/dates';
import { formatDuration, plural } from '../lib/format';

/** Bilan d'une soirée : les parties d'un même jour au même lieu. */
export function EveningPage() {
  const { date = '' } = useParams();
  const [params] = useSearchParams();
  const location = params.get('lieu') ?? undefined;
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const players = useData((s) => s.data.players);
  const status = useData((s) => s.status);

  const evening = useMemo(() => eveningOf(plays, date, location), [plays, date, location]);
  const summary = useMemo(() => (evening ? eveningSummary(evening, games, players) : undefined), [evening, games, players]);
  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  if (!evening || !summary) {
    return status === 'loading' ? <p className="text-sm text-stone-500">Chargement…</p> : <Navigate to="/parties" replace />;
  }

  const champions = summary.champions.map((p) => p.name).join(' et ');
  const topWins = summary.wins[0]?.wins ?? 0;

  return (
    <>
      <Link to="/parties" className="press mb-4 inline-flex items-center gap-1 rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-stone-600 shadow-card ring-1 ring-stone-900/5 dark:ring-white/10">
        ← Parties
      </Link>
      <PageHeader title={`Soirée du ${formatDate(evening.date)}`} subtitle={[evening.location, plural(summary.players.length, 'joueur')].filter(Boolean).join(' · ')} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatTile tone="indigo" icon={<DiceIcon />} label="Parties" value={evening.plays.length} detail={plural(summary.games.length, 'jeu', 'jeux')} />
        <StatTile
          tone="emerald"
          icon={<ClockIcon />}
          label="Temps de jeu"
          value={summary.minutes ? formatDuration(summary.minutes) : '—'}
          detail={summary.withoutDuration ? `${plural(summary.withoutDuration, 'partie')} sans durée` : undefined}
        />
        <StatTile
          tone="amber"
          icon={<TrophyIcon />}
          label="Roi de la soirée"
          value={champions || '—'}
          detail={champions ? plural(topWins, 'victoire') : 'aucune victoire individuelle'}
        />
      </div>

      <div className="grid gap-x-4 lg:grid-cols-2">
        <Section title="Victoires" description="Compétitif et équipes.">
          <ul className="divide-y divide-stone-100">
            {summary.wins.map(({ player, wins }) => (
              <li key={player.id}>
                <Link to={`/joueurs/${player.id}`} className="flex items-center gap-3 py-2 text-sm hover:text-indigo-700">
                  <PlayerAvatar player={player} className="size-7 text-xs" />
                  <span className="min-w-0 flex-1 truncate font-medium">{player.name}</span>
                  <span className="shrink-0 tabular-nums">
                    {wins > 0 && wins === topWins && '🏆 '}
                    {plural(wins, 'victoire')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {summary.coop.played > 0 && (
            <p className="mt-3 text-sm text-stone-600">
              🤝 En coopératif : {plural(summary.coop.wins, 'victoire')} sur {plural(summary.coop.played, 'partie')}.
            </p>
          )}
        </Section>

        <Section title="Au programme">
          <ul className="divide-y divide-stone-100">
            {summary.games.map(({ game, count }) => (
              <li key={game.id}>
                <Link to={`/jeux/${game.id}`} className="flex items-center gap-3 py-2 text-sm hover:text-indigo-700">
                  <GameThumb game={game} className="size-9 shrink-0 rounded-xl text-xs" />
                  <span className="min-w-0 flex-1 truncate font-medium">{game.name}</span>
                  <span className="shrink-0 text-stone-500 tabular-nums">{count > 1 ? `${count}×` : '1×'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title="Les parties, dans l’ordre">
        <ol className="-mx-3 -my-3 divide-y divide-stone-100">
          {evening.plays.map((p, i) => (
            <li key={p.id} className="flex items-center">
              <span className="w-8 shrink-0 pl-3 text-sm font-bold text-stone-400 tabular-nums">{i + 1}</span>
              <Link to={`/parties/${p.id}`} className="block min-w-0 flex-1 hover:bg-stone-50">
                <PlayRow play={p} game={gamesById.get(p.gameId)} players={playersById} expansions={gamesById} />
              </Link>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

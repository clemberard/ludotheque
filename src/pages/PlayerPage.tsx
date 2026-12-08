import { useMemo } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useData } from '../store/useData';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PlayRow } from '../components/PlayRow';
import { Section, SelectField } from '../components/ui';
import { StatTile } from '../components/charts/StatTile';
import { BarList } from '../components/charts/BarList';
import { playerStats } from '../stats/players';
import { percent } from '../stats/common';
import { headToHead, opponents } from '../stats/records';
import type { Game, Play, Player } from '../data/schema';
import { formatDate } from '../lib/dates';
import { plural } from '../lib/format';

function HeadToHeadSection({ player, plays, games, players }: { player: Player; plays: Play[]; games: Game[]; players: Player[] }) {
  const [params, setParams] = useSearchParams();
  const others = useMemo(() => opponents(player.id, plays, players), [player.id, plays, players]);
  const requested = params.get('contre');
  const other = others.find((o) => o.player.id === requested)?.player ?? others[0]?.player;
  const h = useMemo(() => (other ? headToHead(player.id, other.id, plays, games) : undefined), [player.id, other, plays, games]);

  if (!other || !h) return null;

  const decided = h.aWins + h.bWins;
  return (
    <Section title="Face-à-face" description="Les parties jouées ensemble. Le coopératif est compté à part.">
      <SelectField
        label="Contre"
        value={other.id}
        onChange={(e) => setParams({ contre: e.target.value }, { replace: true })}
        className="mb-4 max-w-xs"
      >
        {others.map((o) => (
          <option key={o.player.id} value={o.player.id}>
            {o.player.name} ({plural(o.count, 'partie')})
          </option>
        ))}
      </SelectField>

      {h.versusPlayed > 0 ? (
        <>
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 font-medium">
              <PlayerAvatar player={player} className="size-7 text-xs" />
              {player.name}
            </span>
            <span className="text-2xl font-semibold tabular-nums">
              {h.aWins} – {h.bWins}
            </span>
            <span className="flex items-center gap-2 font-medium">
              {other.name}
              <PlayerAvatar player={other} className="size-7 text-xs" />
            </span>
          </div>
          {decided > 0 && (
            <div className="mb-3 flex h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
              <div className="bg-indigo-600" style={{ width: `${(h.aWins / decided) * 100}%` }} />
              <div className="flex-1 bg-amber-500" />
            </div>
          )}
          <p className="text-sm text-stone-600">
            {plural(h.versusPlayed, 'partie')} compétitive{h.versusPlayed > 1 ? 's' : ''} ou en équipes
            {h.others > 0 ? `, dont ${h.others} sans vainqueur entre les deux (autre gagnant ou même équipe)` : ''}.
            {h.aBetterScore + h.bBetterScore > 0 &&
              ` Meilleur score : ${player.name} ${h.aBetterScore} fois, ${other.name} ${h.bBetterScore} fois.`}
          </p>
          {h.byGame.length > 1 && (
            <ul className="mt-3 divide-y divide-stone-100 text-sm">
              {h.byGame.map((g) => (
                <li key={g.game.id}>
                  <Link to={`/jeux/${g.game.id}`} className="flex items-center justify-between gap-3 py-1.5 hover:text-indigo-700">
                    <span className="min-w-0 truncate">{g.game.name}</span>
                    <span className="shrink-0 tabular-nums">
                      <strong>{g.aWins}</strong> – <strong>{g.bWins}</strong>
                      <span className="text-stone-500"> · {plural(g.played, 'partie')}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="text-sm text-stone-500">Aucune partie compétitive ensemble.</p>
      )}
      {h.coopPlayed > 0 && (
        <p className="mt-3 text-sm text-stone-600">
          Ensemble en coopératif : {plural(h.coopWins, 'victoire')} sur {plural(h.coopPlayed, 'partie')} ({percent(h.coopRate)}).
        </p>
      )}
      {h.lastPlayed && <p className="mt-1 text-xs text-stone-500">Dernière partie ensemble le {formatDate(h.lastPlayed)}.</p>}
      <Link to={`/duel?a=${player.id}&b=${other.id}`} className="mt-3 inline-block text-sm font-medium text-indigo-700 hover:underline">
        Ouvrir le duel complet (séries, saison, jeux fétiches) →
      </Link>
    </Section>
  );
}

export function PlayerPage() {
  const { id } = useParams();
  const players = useData((s) => s.data.players);
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const status = useData((s) => s.status);

  const player = players.find((p) => p.id === id);
  const stats = useMemo(() => (id ? playerStats(id, plays, games) : undefined), [id, plays, games]);
  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const recent = useMemo(() => plays.filter((p) => p.participants.some((x) => x.playerId === id)).reverse().slice(0, 10), [plays, id]);

  if (!player || !stats) {
    return status === 'loading' ? <p className="text-sm text-stone-500">Chargement…</p> : <Navigate to="/joueurs" replace />;
  }

  return (
    <>
      <Link to="/joueurs" className="press mb-4 inline-flex max-w-full items-center gap-1 truncate rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-stone-600 shadow-card ring-1 ring-stone-900/5 dark:ring-white/10">
        ← Joueurs
      </Link>
      <header className="mb-5 flex items-center gap-4">
        <PlayerAvatar player={player} className="size-16 text-2xl" />
        <div>
          <h1 className="font-display text-[2rem] leading-[1.1] font-bold md:text-4xl">
            {player.name}
            {player.isMe && <span className="text-base font-normal text-stone-400"> (moi)</span>}
          </h1>
          <p className="text-sm text-stone-500">
            {player.archived ? 'Archivé · ' : ''}
            {stats.lastPlayed ? `Dernière partie le ${formatDate(stats.lastPlayed)}` : 'Aucune partie'}
          </p>
        </div>
      </header>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Parties" value={stats.plays} />
        <StatTile label="Victoires" value={stats.wins} detail={`sur ${plural(stats.versusPlayed, 'partie')} compétitive${stats.versusPlayed > 1 ? 's' : ''} ou en équipes`} />
        <StatTile label="Taux de victoire" value={percent(stats.winRate)} detail="hors coopératif" />
        <StatTile
          label="Coopératif"
          value={stats.coopPlayed ? percent(stats.coopRate) : '—'}
          detail={stats.coopPlayed ? `${stats.coopWins} réussite(s) sur ${stats.coopPlayed}` : 'aucune partie coop'}
        />
      </div>

      <div className="grid gap-x-4 lg:grid-cols-2">
        <Section title="Jeux préférés">
          {stats.favorites.length ? (
            <BarList
              unit="parties"
              items={stats.favorites.map((f) => ({
                key: f.game.id,
                label: f.game.name,
                value: f.count,
                display: `${f.count} · ${plural(f.wins, 'victoire')}`,
                to: `/jeux/${f.game.id}`,
              }))}
            />
          ) : (
            <p className="text-sm text-stone-500">Aucune partie.</p>
          )}
        </Section>

        <Section title="Meilleurs scores">
          {stats.bestScores.length ? (
            <ul className="divide-y divide-stone-100">
              {stats.bestScores.map((b) => (
                <li key={b.game.id}>
                  <Link to={`/parties/${b.playId}`} className="flex items-center justify-between gap-3 py-2 text-sm hover:text-indigo-700">
                    <span className="min-w-0 truncate font-medium">{b.game.name}</span>
                    <span className="shrink-0 text-right">
                      <span className="font-semibold tabular-nums">{b.score}</span>
                      <span className="block text-xs text-stone-500">{formatDate(b.date)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-stone-500">Aucun score enregistré.</p>
          )}
        </Section>
      </div>

      <HeadToHeadSection player={player} plays={plays} games={games} players={players} />

      <Section title="Dernières parties">
        {recent.length ? (
          <ul className="-mx-3 -my-3 divide-y divide-stone-100">
            {recent.map((p) => (
              <li key={p.id}>
                <Link to={`/parties/${p.id}`} className="block hover:bg-stone-50">
                  <PlayRow play={p} game={gamesById.get(p.gameId)} players={playersById} expansions={gamesById} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-500">Aucune partie.</p>
        )}
      </Section>
    </>
  );
}

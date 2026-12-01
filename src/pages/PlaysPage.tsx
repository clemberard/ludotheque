import { useMemo } from 'react';
import { useData } from '../store/useData';
import { GameThumb } from '../components/GameThumb';
import { PageHeader } from '../components/PageHeader';
import { formatDate } from '../lib/dates';
import type { Play, Player } from '../data/schema';

const modeLabel: Record<Play['mode'], string> = { competitive: 'Compétitif', coop: 'Coopératif', teams: 'Équipes' };

function resultLabel(play: Play, players: Map<string, Player>): string {
  if (play.mode === 'coop') return play.coopResult === 'win' ? 'Victoire collective' : play.coopResult === 'loss' ? 'Défaite collective' : '';
  if (play.mode === 'teams') return play.winningTeam ? `Équipe ${play.winningTeam} gagnante` : '';
  const winners = play.participants.filter((p) => p.winner).map((p) => players.get(p.playerId)?.name ?? '?');
  return winners.length ? `🏆 ${winners.join(', ')}` : '';
}

export function PlaysPage() {
  const plays = useData((s) => s.data.plays);
  const games = useData((s) => s.data.games);
  const players = useData((s) => s.data.players);

  const gamesById = useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
  const playersById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const recent = useMemo(() => [...plays].reverse(), [plays]);

  return (
    <>
      <PageHeader title="Parties" subtitle={`${plays.length} parties · calendrier en phase 5`} />
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {recent.map((play) => {
          const game = gamesById.get(play.gameId);
          return (
            <li key={play.id} className="flex items-center gap-3 p-3">
              <GameThumb game={game ?? { name: '?' }} className="size-12 shrink-0 rounded-xl text-sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{game?.name ?? 'Jeu supprimé'}</p>
                <p className="truncate text-xs text-stone-500">
                  {formatDate(play.date)} · {modeLabel[play.mode]} · {play.participants.length} joueurs
                  {play.location && ` · ${play.location}`}
                </p>
              </div>
              <p className="hidden shrink-0 text-sm text-stone-600 sm:block">{resultLabel(play, playersById)}</p>
            </li>
          );
        })}
      </ul>
    </>
  );
}

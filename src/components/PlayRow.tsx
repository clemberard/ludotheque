import type { Game, Play, Player } from '../data/schema';
import { GameThumb } from './GameThumb';
import { formatDate } from '../lib/dates';
import { plural } from '../lib/format';

export const modeLabel: Record<Play['mode'], string> = { competitive: 'Compétitif', coop: 'Coopératif', teams: 'Équipes' };

export function resultLabel(play: Play, players: Map<string, Player>): string {
  if (play.mode === 'coop') return play.coopResult === 'win' ? 'Victoire collective' : play.coopResult === 'loss' ? 'Défaite collective' : '';
  if (play.mode === 'teams') return play.winningTeam ? `Équipe ${play.winningTeam} gagnante` : '';
  const winners = play.participants.filter((p) => p.winner).map((p) => players.get(p.playerId)?.name ?? '?');
  return winners.length ? `🏆 ${winners.join(', ')}` : '';
}

interface Props {
  play: Play;
  game?: Game;
  players: Map<string, Player>;
  /** Masquer la vignette et le nom du jeu (ex. sur la fiche du jeu). */
  hideGame?: boolean;
  expansions?: Map<string, Game>;
}

export function PlayRow({ play, game, players, hideGame = false, expansions }: Props) {
  const result = resultLabel(play, players);
  const names = play.participants.map((p) => players.get(p.playerId)?.name ?? '?').join(', ');
  const exts = (play.expansionIds ?? []).map((id) => expansions?.get(id)?.name).filter(Boolean);

  return (
    <div className="flex items-center gap-3 p-3">
      {!hideGame && <GameThumb game={game ?? { name: '?' }} className="size-12 shrink-0 rounded-xl text-sm" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{hideGame ? formatDate(play.date) : (game?.name ?? 'Jeu supprimé')}</p>
        <p className="truncate text-xs text-stone-500">
          {!hideGame && `${formatDate(play.date)} · `}
          {modeLabel[play.mode]} · {hideGame ? names : plural(play.participants.length, 'joueur')}
          {play.location && ` · ${play.location}`}
          {exts.length > 0 && ` · + ${exts.join(', ')}`}
        </p>
      </div>
      {result && <p className="hidden shrink-0 text-sm text-stone-600 sm:block">{result}</p>}
    </div>
  );
}

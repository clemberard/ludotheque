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

/** Résultat court pour la pastille (le nom du ou des gagnants). */
function resultBadge(play: Play, players: Map<string, Player>): { text: string; tone: string } | undefined {
  if (play.mode === 'coop') {
    if (play.coopResult === 'win') return { text: 'Gagné', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200' };
    if (play.coopResult === 'loss') return { text: 'Perdu', tone: 'bg-red-50 text-red-700 ring-red-200' };
    return undefined;
  }
  if (play.mode === 'teams') return play.winningTeam ? { text: `🏆 ${play.winningTeam}`, tone: 'bg-amber-50 text-amber-900 ring-amber-200' } : undefined;
  const winners = play.participants.filter((p) => p.winner).map((p) => players.get(p.playerId)?.name ?? '?');
  if (!winners.length) return undefined;
  return { text: `🏆 ${winners.length > 2 ? `${winners.length} gagnants` : winners.join(', ')}`, tone: 'bg-amber-50 text-amber-900 ring-amber-200' };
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
  const badge = resultBadge(play, players);
  const names = play.participants.map((p) => players.get(p.playerId)?.name ?? '?').join(', ');
  const exts = (play.expansionIds ?? []).map((id) => expansions?.get(id)?.name).filter(Boolean);

  return (
    <div className="flex items-center gap-3 px-3.5 py-3">
      {!hideGame && <GameThumb game={game ?? { name: '?' }} className="size-13 shrink-0 rounded-2xl text-sm shadow-sm" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{hideGame ? formatDate(play.date) : (game?.name ?? 'Jeu supprimé')}</p>
        <p className="truncate text-xs text-stone-500">
          {!hideGame && `${formatDate(play.date)} · `}
          {modeLabel[play.mode]} · {hideGame ? names : plural(play.participants.length, 'joueur')}
          {play.location && ` · ${play.location}`}
          {exts.length > 0 && ` · + ${exts.join(', ')}`}
        </p>
        {badge && (
          <span className={`mt-1.5 inline-flex max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${badge.tone}`}>
            {badge.text}
          </span>
        )}
      </div>
    </div>
  );
}

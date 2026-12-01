import type { Player } from '../data/schema';

export function PlayerAvatar({ player, className = 'size-7 text-xs' }: { player: Pick<Player, 'name' | 'color'>; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className}`}
      style={{ background: player.color ?? '#78716c' }}
    >
      {player.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

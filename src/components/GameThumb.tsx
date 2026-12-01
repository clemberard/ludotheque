import type { Game } from '../data/schema';
import { initials, thumbColors } from '../lib/thumb';

interface Props {
  game: Pick<Game, 'name' | 'imageUrl'>;
  className?: string;
}

/** Image du jeu, ou vignette générée (initiales sur une couleur dérivée du nom). */
export function GameThumb({ game, className = '' }: Props) {
  if (game.imageUrl) {
    return <img src={game.imageUrl} alt="" loading="lazy" className={`object-cover ${className}`} />;
  }
  return (
    <div
      aria-hidden="true"
      style={thumbColors(game.name)}
      className={`flex items-center justify-center font-semibold tracking-wide select-none ${className}`}
    >
      {initials(game.name)}
    </div>
  );
}

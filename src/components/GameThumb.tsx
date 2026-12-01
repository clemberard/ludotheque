import { useState } from 'react';
import type { Game } from '../data/schema';
import { initials, thumbColors } from '../lib/thumb';
import { usePhotoUrl } from '../hooks/usePhotoUrl';

interface Props {
  game: Pick<Game, 'name' | 'imageUrl' | 'photoPath'>;
  className?: string;
}

/**
 * Image du jeu : photo perso (repo de données), sinon URL collée, sinon
 * vignette générée (initiales sur une couleur dérivée du nom).
 */
export function GameThumb({ game, className = '' }: Props) {
  const photo = usePhotoUrl(game.photoPath);
  const [brokenUrl, setBrokenUrl] = useState<string>();

  const src = photo.url ?? (game.imageUrl && game.imageUrl !== brokenUrl ? game.imageUrl : undefined);

  if (src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => src === game.imageUrl && setBrokenUrl(src)}
        className={`bg-stone-100 object-cover ${className}`}
      />
    );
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

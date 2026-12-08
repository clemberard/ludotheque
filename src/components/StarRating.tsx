const STARS = [1, 2, 3, 4, 5];

const Star = ({ filled, className = '' }: { filled: boolean; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path
      d="M12 3.2l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.6l6-.9L12 3.2Z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
  </svg>
);

export const ratingLabels = ['', 'Bof', 'Pas mal', 'Bien', 'Très bien', 'On adore'];

/** Note sur 5 : lecture seule sans `onChange`. Toucher l'étoile déjà choisie retire la note. */
export function StarRating({
  value,
  onChange,
  size = 'md',
  showLabel = false,
}: {
  value: number | undefined;
  onChange?: (rating: number | undefined) => void;
  size?: 'sm' | 'md';
  showLabel?: boolean;
}) {
  const v = value ?? 0;
  const icon = size === 'sm' ? 'size-3.5' : 'size-7';
  const label = showLabel && <span className="ml-2 text-sm font-medium text-stone-500">{v ? ratingLabels[v] : 'Pas encore noté'}</span>;

  if (!onChange) {
    return (
      <span className="inline-flex items-center text-amber-500" role="img" aria-label={v ? `${v} sur 5` : 'Pas de note'}>
        {STARS.map((n) => (
          <Star key={n} filled={n <= v} className={`${icon} ${n > v ? 'text-stone-300 dark:text-stone-600' : ''}`} />
        ))}
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center">
      <span role="radiogroup" aria-label="Note" className="-mx-1 inline-flex text-amber-500">
        {STARS.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={v === n}
            aria-label={`${n} sur 5 : ${ratingLabels[n]}`}
            title={ratingLabels[n]}
            onClick={() => onChange(v === n ? undefined : n)}
            className={`press flex min-h-10 min-w-10 items-center justify-center rounded-full ${n > v ? 'text-stone-300 hover:text-amber-300 dark:text-stone-600' : ''}`}
          >
            <Star filled={n <= v} className={icon} />
          </button>
        ))}
      </span>
      {label}
    </span>
  );
}

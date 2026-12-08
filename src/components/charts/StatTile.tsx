import type { ReactNode } from 'react';

type Tone = 'indigo' | 'amber' | 'emerald' | 'rose';

const tones: Record<Tone, string> = {
  indigo: 'from-indigo-500/15 text-indigo-600',
  amber: 'from-amber-400/20 text-amber-600',
  emerald: 'from-emerald-400/20 text-emerald-600',
  rose: 'from-rose-400/20 text-rose-600',
};

/** Chiffre clé : pas besoin d'un graphique pour une seule valeur. */
export function StatTile({
  label,
  value,
  detail,
  icon,
  tone = 'indigo',
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className={`card relative animate-rise overflow-hidden bg-linear-to-br to-transparent to-60% p-4 ${tones[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{label}</p>
        {icon && <span className="opacity-80 [&>svg]:size-5">{icon}</span>}
      </div>
      <p className="mt-2 font-display text-[1.75rem] leading-none font-bold text-stone-900 tabular-nums">{value}</p>
      {detail && <p className="mt-1.5 text-xs text-stone-500">{detail}</p>}
    </div>
  );
}

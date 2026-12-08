import { useEffect, useState } from 'react';
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

export function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="card mb-4 animate-rise p-5">
      <h2 className="text-lg leading-tight font-semibold">{title}</h2>
      {description && <div className="mt-1 text-sm text-stone-500">{description}</div>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/**
 * Section repliable. `defaultOpen` ne sert qu'au premier affichage ;
 * `forceOpen` la rouvre (ex. une erreur dans un champ caché).
 */
export function CollapsibleSection({
  title,
  summary,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  title: string;
  /** Résumé affiché à côté du titre quand la section est fermée. */
  summary?: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="card group mb-4">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="font-display text-lg leading-tight font-semibold">{title}</span>
        {!open && summary && <span className="min-w-0 flex-1 truncate text-sm text-stone-500">· {summary}</span>}
        <span className="ml-auto flex size-8 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500 transition group-open:rotate-90">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </span>
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
  primary: 'btn-brand',
  secondary: 'bg-card text-stone-800 shadow-card ring-1 ring-stone-900/8 hover:bg-stone-50 disabled:text-stone-400 dark:ring-white/10',
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 dark:hover:bg-red-500 disabled:bg-red-300',
  ghost: 'text-stone-600 hover:bg-stone-100 disabled:text-stone-400',
};

/** Classes d'un bouton, pour styler aussi un `<Link>` comme un bouton. */
export const buttonClass = (variant: Variant = 'secondary', className = '') =>
  `press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed md:min-h-10 ${variants[variant]} ${className}`;

export function Button({ variant = 'secondary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={buttonClass(variant, className)} {...props} />;
}

/** Puce cliquable (filtres, tags). */
export const chipClass = (active: boolean) =>
  `press inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 py-1.5 text-sm font-medium ${
    active
      ? 'btn-brand shadow-none!'
      : 'bg-card text-stone-700 ring-1 ring-stone-900/10 hover:bg-stone-50 dark:ring-white/10'
  }`;

const controlClass = (error?: string) =>
  `input mt-1.5 block w-full md:text-sm ${error ? 'border-red-400! focus:shadow-[0_0_0_4px_rgb(239_68_68/0.15)]!' : ''}`;

function FieldFooter({ hint, error }: { hint?: ReactNode; error?: string }) {
  if (error) return <span className="mt-1.5 block text-xs font-medium text-red-700">{error}</span>;
  if (hint) return <span className="mt-1.5 block text-xs text-stone-500">{hint}</span>;
  return null;
}

interface FieldExtras {
  label: string;
  hint?: ReactNode;
  error?: string;
}

const labelClass = 'text-sm font-semibold text-stone-700';

export function Field({ label, hint, error, className = '', ...props }: ComponentProps<'input'> & FieldExtras) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClass}>{label}</span>
      <input className={controlClass(error)} aria-invalid={!!error} {...props} />
      <FieldFooter hint={hint} error={error} />
    </label>
  );
}

export function SelectField({
  label,
  hint,
  error,
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & FieldExtras) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClass}>{label}</span>
      <select className={controlClass(error)} aria-invalid={!!error} {...props}>
        {children}
      </select>
      <FieldFooter hint={hint} error={error} />
    </label>
  );
}

export function TextAreaField({ label, hint, error, className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldExtras) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClass}>{label}</span>
      <textarea className={controlClass(error)} rows={3} aria-invalid={!!error} {...props} />
      <FieldFooter hint={hint} error={error} />
    </label>
  );
}

/** Choix exclusif sous forme de boutons (plus rapide au doigt qu'un select). */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex w-full gap-1 rounded-2xl bg-stone-900/5 p-1 sm:inline-flex sm:w-auto dark:bg-white/5"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`press min-h-10 min-w-0 flex-1 rounded-xl px-2 py-1.5 text-sm leading-tight font-semibold text-balance sm:flex-none sm:px-3.5 sm:whitespace-nowrap ${
            value === o.value ? 'bg-card text-stone-900 shadow-card' : 'text-stone-500 hover:text-stone-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Alert({ tone, children }: { tone: 'error' | 'warning' | 'success' | 'info'; children: ReactNode }) {
  const tones = {
    error: 'bg-red-50 text-red-900 ring-red-200',
    warning: 'bg-amber-50 text-amber-900 ring-amber-200',
    success: 'bg-emerald-50 text-emerald-900 ring-emerald-200',
    info: 'bg-indigo-50 text-indigo-900 ring-indigo-200',
  };
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`animate-rise rounded-2xl px-4 py-3 text-sm ring-1 ${tones[tone]}`}>
      {children}
    </div>
  );
}

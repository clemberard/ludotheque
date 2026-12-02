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
    <section className="mb-4 rounded-2xl border border-stone-200 bg-card p-5">
      <h2 className="font-semibold">{title}</h2>
      {description && <div className="mt-1 text-sm text-stone-600">{description}</div>}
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
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="group mb-4 rounded-2xl border border-stone-200 bg-card"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 p-5 [&::-webkit-details-marker]:hidden">
        <span className="font-semibold">{title}</span>
        {!open && summary && <span className="min-w-0 flex-1 truncate text-sm text-stone-500">· {summary}</span>}
        <svg viewBox="0 0 24 24" className="ml-auto size-5 shrink-0 text-stone-400 transition group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
          <path d="m9 6 6 6-6 6" />
        </svg>
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}

type Variant ='primary' | 'secondary' | 'danger' | 'ghost';

const variants: Record<Variant, string> = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 dark:hover:bg-indigo-500 disabled:bg-indigo-300',
  secondary: 'border border-stone-300 bg-card hover:bg-stone-50 disabled:text-stone-400',
  danger: 'bg-red-600 text-white hover:bg-red-700 dark:hover:bg-red-500 disabled:bg-red-300',
  ghost: 'text-stone-600 hover:bg-stone-100 disabled:text-stone-400',
};

export function Button({ variant = 'secondary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

const controlClass = (error?: string) =>
  `mt-1 block w-full rounded-lg border bg-card px-3 py-2 text-base shadow-xs outline-none placeholder:text-stone-400 focus:ring-2 sm:text-sm ${
    error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20' : 'border-stone-300 focus:border-indigo-500 focus:ring-indigo-500/20'
  }`;

function FieldFooter({ hint, error }: { hint?: ReactNode; error?: string }) {
  if (error) return <span className="mt-1 block text-xs text-red-700">{error}</span>;
  if (hint) return <span className="mt-1 block text-xs text-stone-500">{hint}</span>;
  return null;
}

interface FieldExtras {
  label: string;
  hint?: ReactNode;
  error?: string;
}

export function Field({ label, hint, error, className = '', ...props }: ComponentProps<'input'> & FieldExtras) {
  return (
    <label className={`block ${className}`}>
      <span className="text-sm font-medium">{label}</span>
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
      <span className="text-sm font-medium">{label}</span>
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
      <span className="text-sm font-medium">{label}</span>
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
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            value === o.value ? 'bg-card text-stone-900 shadow-sm dark:bg-stone-200' : 'text-stone-600 hover:text-stone-900'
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
    error: 'border-red-200 bg-red-50 text-red-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    info: 'border-indigo-200 bg-indigo-50 text-indigo-900',
  };
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${tones[tone]}`}>
      {children}
    </div>
  );
}

import { useId, useState, type KeyboardEvent } from 'react';
import { normalize } from '../lib/text';

interface Props {
  label: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
}

/** Saisie de tags : Entrée ou virgule pour valider, suggestions à partir des tags existants. */
export function TagInput({ label, value, onChange, suggestions }: Props) {
  const [draft, setDraft] = useState('');
  const listId = useId();

  const add = (raw: string) => {
    const tag = raw.trim().replace(/,$/, '').trim();
    if (tag && !value.some((t) => normalize(t) === normalize(tag))) onChange([...value, tag]);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  const remaining = suggestions.filter((s) => !value.some((t) => normalize(t) === normalize(s)));

  return (
    <div>
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2 py-1.5 shadow-xs focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 py-0.5 pr-1 pl-2.5 text-sm text-indigo-800">
            {tag}
            <button
              type="button"
              onClick={() => onChange(value.filter((t) => t !== tag))}
              aria-label={`Retirer ${tag}`}
              className="flex size-5 items-center justify-center rounded-full hover:bg-indigo-100"
            >
              ×
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => {
            const v = e.target.value;
            // Choix dans la liste de suggestions (datalist) : on valide directement.
            if (remaining.includes(v)) add(v);
            else setDraft(v);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => draft && add(draft)}
          list={listId}
          placeholder={value.length ? '' : 'familial, duo, coopératif…'}
          aria-label={label}
          className="min-w-24 flex-1 bg-transparent px-1 py-0.5 text-base outline-none placeholder:text-stone-400 sm:text-sm"
        />
        <datalist id={listId}>
          {remaining.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
    </div>
  );
}

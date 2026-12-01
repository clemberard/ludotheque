/** Minuscules sans accents, pour les recherches (« pandemie » trouve « Pandémie »). */
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
export const compareText = (a: string, b: string) => collator.compare(a, b);

/** Valeurs distinctes (insensible à la casse/accents), dans l'ordre d'origine, sans vides. */
export function dedupe(values: (string | undefined)[]): string[] {
  const byKey = new Map<string, string>();
  for (const v of values) {
    const trimmed = v?.trim();
    if (trimmed && !byKey.has(normalize(trimmed))) byKey.set(normalize(trimmed), trimmed);
  }
  return [...byKey.values()];
}

/** Valeurs distinctes triées, pour l'autocomplétion. */
export function distinctValues(values: (string | undefined)[]): string[] {
  return dedupe(values).sort(compareText);
}

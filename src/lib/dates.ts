/**
 * Dates « calendrier » au format yyyy-mm-dd, toujours en heure locale.
 * Ne jamais faire `new Date('2026-12-01')` : c'est interprété en UTC et
 * peut décaler d'un jour selon le fuseau.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** Date locale → 'yyyy-mm-dd'. */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Aujourd'hui (heure locale) au format 'yyyy-mm-dd'. */
export function todayISO(): string {
  return toISODate(new Date());
}

/** 'yyyy-mm-dd' → Date locale à minuit. */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) throw new Error(`Date invalide : ${iso}`);
  return new Date(y, m - 1, d);
}

/** Ajoute n jours à une date 'yyyy-mm-dd'. */
export function addDays(iso: string, n: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Horodatage pour createdAt / updatedAt. */
export function nowISO(): string {
  return new Date().toISOString();
}

const longFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const shortFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

/** '2026-12-01' → '1 décembre 2026'. */
export function formatDate(iso: string): string {
  return longFormat.format(parseISODate(iso));
}

/** '2026-12-01' → '1 déc.'. */
export function formatDateShort(iso: string): string {
  return shortFormat.format(parseISODate(iso));
}

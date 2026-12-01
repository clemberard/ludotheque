import type { Play } from '../data/schema';
import { addDays, parseISODate, toISODate } from '../lib/dates';

/** Lundi de la semaine (ISO) d'une date 'yyyy-mm-dd'. */
export function weekStart(iso: string): string {
  const day = parseISODate(iso).getDay(); // 0 = dimanche
  return addDays(iso, -((day + 6) % 7));
}

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** Nombre de parties et minutes jouées par mois, mois vides compris, de `from` à `to` ('yyyy-mm'). */
export function playsByMonth(plays: Play[], from: string, to: string): { month: string; count: number; minutes: number }[] {
  const counts = new Map<string, { count: number; minutes: number }>();
  for (const p of plays) {
    const m = p.date.slice(0, 7);
    const c = counts.get(m) ?? { count: 0, minutes: 0 };
    c.count++;
    c.minutes += p.durationMin ?? 0;
    counts.set(m, c);
  }
  const result = [];
  for (let m = from; m <= to; m = nextMonth(m)) result.push({ month: m, ...(counts.get(m) ?? { count: 0, minutes: 0 }) });
  return result;
}

export interface Streak {
  weeks: number;
  /** Lundi de la première semaine. */
  from?: string;
  /** Lundi de la dernière semaine. */
  to?: string;
}

/** Plus longue série de semaines consécutives avec au moins une partie. */
export function longestWeekStreak(plays: Play[]): Streak {
  const weeks = [...new Set(plays.map((p) => weekStart(p.date)))].sort();
  let best: Streak = { weeks: 0 };
  let start = 0;
  for (let i = 0; i < weeks.length; i++) {
    if (i > 0 && addDays(weeks[i - 1]!, 7) !== weeks[i]) start = i;
    const length = i - start + 1;
    if (length > best.weeks) best = { weeks: length, from: weeks[start], to: weeks[i] };
  }
  return best;
}

/** Série en cours : semaines consécutives jusqu'à cette semaine (ou la précédente, si on n'a pas encore joué cette semaine). */
export function currentWeekStreak(plays: Play[], today: string): number {
  const weeks = new Set(plays.map((p) => weekStart(p.date)));
  let week = weekStart(today);
  if (!weeks.has(week)) week = addDays(week, -7);
  let n = 0;
  while (weeks.has(week)) {
    n++;
    week = addDays(week, -7);
  }
  return n;
}

export function totalPlayTime(plays: Play[]): { minutes: number; withoutDuration: number } {
  let minutes = 0;
  let withoutDuration = 0;
  for (const p of plays) {
    if (p.durationMin) minutes += p.durationMin;
    else withoutDuration++;
  }
  return { minutes, withoutDuration };
}

/** Parties par jour. */
export function playsByDay(plays: Play[]): Map<string, Play[]> {
  const map = new Map<string, Play[]>();
  for (const p of plays) map.set(p.date, [...(map.get(p.date) ?? []), p]);
  return map;
}

/**
 * Grille de la heatmap : `weeks` colonnes (lundi → dimanche), la dernière
 * contenant `end`. Les jours après `end` valent null.
 */
export function heatmapGrid(end: string, weeks = 53): (string | null)[][] {
  const lastMonday = weekStart(end);
  const firstMonday = addDays(lastMonday, -7 * (weeks - 1));
  const grid: (string | null)[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: (string | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(firstMonday, w * 7 + d);
      col.push(day > end ? null : day);
    }
    grid.push(col);
  }
  return grid;
}

/** Grille d'un mois (semaines lundi → dimanche), null hors du mois. */
export function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const start = weekStart(first);
  const weeks: (string | null)[][] = [];
  for (let day = start; day.slice(0, 7) <= month; ) {
    const week: (string | null)[] = [];
    for (let d = 0; d < 7; d++) {
      week.push(day.slice(0, 7) === month ? day : null);
      day = addDays(day, 1);
    }
    weeks.push(week);
    if (day.slice(0, 7) > month) break;
  }
  return weeks;
}

export function shiftMonth(month: string, delta: number): string {
  const d = parseISODate(`${month}-01`);
  d.setMonth(d.getMonth() + delta);
  return toISODate(d).slice(0, 7);
}

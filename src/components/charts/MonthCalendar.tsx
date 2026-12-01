import type { Game, Play } from '../../data/schema';
import { monthGrid, shiftMonth } from '../../stats/history';
import { parseISODate } from '../../lib/dates';
import { plural } from '../../lib/format';

const monthLong = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

interface Props {
  month: string; // yyyy-mm
  onMonthChange: (month: string) => void;
  byDay: Map<string, Play[]>;
  gamesById: Map<string, Game>;
  today: string;
  selected?: string;
  onSelect: (day: string) => void;
}

/** Vue mois : les noms des jeux joués chaque jour (un point sur mobile). */
export function MonthCalendar({ month, onMonthChange, byDay, gamesById, today, selected, onSelect }: Props) {
  const weeks = monthGrid(month);
  const label = monthLong.format(parseISODate(`${month}-01`));
  const monthCount = [...byDay].filter(([d]) => d.startsWith(month)).reduce((n, [, list]) => n + list.length, 0);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => onMonthChange(shiftMonth(month, -1))} aria-label="Mois précédent" className="rounded-lg px-3 py-1.5 text-lg hover:bg-stone-100">
          ‹
        </button>
        <p className="font-semibold capitalize">
          {label} <span className="text-sm font-normal text-stone-500">· {plural(monthCount, 'partie')}</span>
        </p>
        <button
          type="button"
          onClick={() => onMonthChange(shiftMonth(month, 1))}
          disabled={month >= today.slice(0, 7)}
          aria-label="Mois suivant"
          className="rounded-lg px-3 py-1.5 text-lg hover:bg-stone-100 disabled:opacity-30"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-stone-500">
        {WEEKDAYS.map((d, i) => (
          <div key={i}>{d}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((day, i) => {
          if (!day) return <div key={`e${i}`} />;
          const list = byDay.get(day) ?? [];
          const names = list.map((p) => gamesById.get(p.gameId)?.name ?? '?');
          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelect(day)}
              aria-label={`${Number(day.slice(8))} : ${list.length ? names.join(', ') : 'aucune partie'}`}
              aria-pressed={day === selected}
              className={`flex min-h-14 flex-col items-stretch rounded-lg border p-1 text-left transition sm:min-h-20 ${
                day === selected ? 'border-stone-900' : 'border-stone-200'
              } ${list.length ? 'bg-indigo-50 hover:bg-indigo-100' : 'bg-white hover:bg-stone-50'}`}
            >
              <span className={`text-xs tabular-nums ${day === today ? 'font-bold text-indigo-700' : 'text-stone-600'}`}>{Number(day.slice(8))}</span>
              {list.length > 0 && (
                <>
                  <span className="mt-auto flex gap-0.5 sm:hidden" aria-hidden="true">
                    {list.slice(0, 3).map((p) => (
                      <span key={p.id} className="size-1.5 rounded-full bg-indigo-600" />
                    ))}
                  </span>
                  <span className="hidden space-y-0.5 sm:block">
                    {names.slice(0, 2).map((n, k) => (
                      <span key={k} className="block truncate rounded bg-indigo-600 px-1 text-[10px] leading-4 text-white">
                        {n}
                      </span>
                    ))}
                    {names.length > 2 && <span className="block text-[10px] text-stone-500">+{names.length - 2}</span>}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

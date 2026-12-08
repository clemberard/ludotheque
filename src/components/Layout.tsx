import { NavLink, Outlet, useLocation } from 'react-router-dom';
import type { ComponentType, SVGProps } from 'react';
import { ChartIcon, DiceIcon, LibraryIcon, MenuIcon, PlusIcon, SettingsIcon, ShuffleIcon, UsersIcon } from './Icons';
import { StatusBanner, UpdateBanner } from './StatusBanner';
import { SyncBadge } from './SyncBadge';
import { UndoToast } from './UndoToast';
import { useData } from '../store/useData';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
  /** Préfixe d'URL qui active aussi cet onglet (ex. fiches jeu sous /jeux). */
  also?: string;
}

const desktopNav: NavItem[] = [
  { to: '/', label: 'Ludothèque', icon: LibraryIcon, end: true, also: '/jeux' },
  { to: '/parties', label: 'Parties', icon: DiceIcon, end: true },
  { to: '/stats', label: 'Stats', icon: ChartIcon },
  { to: '/hasard', label: 'On joue à quoi ?', icon: ShuffleIcon },
  { to: '/joueurs', label: 'Joueurs', icon: UsersIcon },
  { to: '/parametres', label: 'Paramètres', icon: SettingsIcon },
];

const mobileNav: NavItem[] = [
  { to: '/', label: 'Ludothèque', icon: LibraryIcon, end: true, also: '/jeux' },
  { to: '/parties', label: 'Parties', icon: DiceIcon, end: true },
  { to: '/parties/nouvelle', label: 'Nouvelle', icon: PlusIcon },
  { to: '/stats', label: 'Stats', icon: ChartIcon },
  { to: '/plus', label: 'Plus', icon: MenuIcon },
];

export function Layout() {
  const kind = useData((s) => s.store.kind);
  const { pathname } = useLocation();
  const active = (isActive: boolean, also?: string) => isActive || (!!also && pathname.startsWith(also));

  return (
    <div className="min-h-dvh overflow-x-clip md:flex">
      {/* Barre latérale (desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-stone-200 bg-card px-3 py-5 md:flex">
        <div className="mb-6 flex items-center gap-2 px-3">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-8" />
          <span className="text-lg font-semibold tracking-tight">Ma Ludothèque</span>
        </div>
        <NavLink
          to="/parties/nouvelle"
          className="mb-4 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 font-medium text-white shadow-sm transition hover:bg-indigo-700 dark:hover:bg-indigo-500"
        >
          <PlusIcon className="size-5" />
          Nouvelle partie
        </NavLink>
        <nav className="flex flex-col gap-1">
          {desktopNav.map(({ to, label, icon: Icon, end, also }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active(isActive, also) ? 'bg-indigo-50 text-indigo-700' : 'text-stone-600 hover:bg-stone-100'
                }`
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto px-1">
          {kind === 'demo' ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Mode démo : les données restent dans ce navigateur.
            </p>
          ) : (
            <SyncBadge />
          )}
        </div>
      </aside>

      {/* Bande sous la barre d'état iOS : le contenu ne défile plus sous l'heure et la batterie. */}
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-page md:hidden" />

      <div className="flex min-w-0 flex-1 flex-col pt-[env(safe-area-inset-top)] md:pt-0">
        <UpdateBanner />
        <StatusBanner />
        {/* Pastille de synchro (mobile) : dans le flux, au-dessus du contenu, pour ne rien recouvrir. */}
        <div className="flex justify-end px-4 pt-2 empty:hidden md:hidden">
          <SyncBadge compact />
        </div>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-[calc(var(--mobile-nav-h)+1.5rem)] md:px-8 md:pt-8 md:pb-10">
          <Outlet />
        </main>
      </div>

      <UndoToast />

      {/* Barre d'onglets (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">
          {mobileNav.map(({ to, label, icon: Icon, end, also }) => {
            const primary = to === '/parties/nouvelle';
            return (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  aria-label={primary ? 'Nouvelle partie' : undefined}
                  className={({ isActive }) =>
                    `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                      active(isActive, also) ? 'text-indigo-700' : 'text-stone-500'
                    }`
                  }
                >
                  {primary ? (
                    <span className="-mt-5 flex size-12 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg ring-4 ring-card">
                      <Icon className="size-6" />
                    </span>
                  ) : (
                    <Icon className="size-6" />
                  )}
                  <span>{label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

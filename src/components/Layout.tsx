import { NavLink, Outlet, useLocation } from 'react-router-dom';
import type { ComponentType, SVGProps } from 'react';
import { ChartIcon, DiceIcon, GiftIcon, LibraryIcon, MenuIcon, PlusIcon, SettingsIcon, ShuffleIcon, SwordsIcon, UsersIcon } from './Icons';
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
  { to: '/parties', label: 'Parties', icon: DiceIcon, end: true, also: '/soirees' },
  { to: '/stats', label: 'Stats', icon: ChartIcon },
  { to: '/hasard', label: 'On joue à quoi ?', icon: ShuffleIcon },
  { to: '/joueurs', label: 'Joueurs', icon: UsersIcon },
  { to: '/duel', label: 'Duel', icon: SwordsIcon },
  { to: '/envies', label: 'Liste d’envies', icon: GiftIcon },
  { to: '/parametres', label: 'Paramètres', icon: SettingsIcon },
];

const mobileNav: NavItem[] = [
  { to: '/', label: 'Ludothèque', icon: LibraryIcon, end: true, also: '/jeux' },
  { to: '/parties', label: 'Parties', icon: DiceIcon, end: true, also: '/soirees' },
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
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col px-4 py-6 md:flex">
        <div className="mb-7 flex items-center gap-2.5 px-2">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-9 drop-shadow-sm" />
          <span className="font-display text-xl font-bold tracking-tight">Ma Ludothèque</span>
        </div>
        <NavLink
          to="/parties/nouvelle"
          className="btn-brand press mb-5 flex items-center justify-center gap-2 rounded-2xl px-4 py-3 font-semibold"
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
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  active(isActive, also)
                    ? 'bg-card text-indigo-700 shadow-card'
                    : 'text-stone-500 hover:bg-stone-900/5 hover:text-stone-900 dark:hover:bg-white/5'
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
            <p className="rounded-2xl bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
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

      {/* Barre d'onglets flottante (mobile) */}
      <nav className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-10 md:hidden">
        <ul className="grid grid-cols-5 items-end rounded-[1.75rem] bg-card/85 px-1 py-1.5 shadow-lift ring-1 ring-stone-900/5 backdrop-blur-xl backdrop-saturate-150 dark:ring-white/10">
          {mobileNav.map(({ to, label, icon: Icon, end, also }) => {
            const primary = to === '/parties/nouvelle';
            return (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  aria-label={primary ? 'Nouvelle partie' : undefined}
                  className={({ isActive }) =>
                    `press group flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
                      active(isActive, also) && !primary ? 'text-indigo-700' : 'text-stone-500'
                    }`
                  }
                >
                  {({ isActive }) =>
                    primary ? (
                      <span className="btn-brand -mt-7 flex size-14 items-center justify-center rounded-2xl ring-4 ring-page">
                        <Icon className="size-7" strokeWidth={2.2} />
                      </span>
                    ) : (
                      <>
                        <span
                          className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                            active(isActive, also) ? 'bg-indigo-100/80' : ''
                          }`}
                        >
                          <Icon className="size-6" strokeWidth={active(isActive, also) ? 2.2 : 1.8} />
                        </span>
                        <span>{label}</span>
                      </>
                    )
                  }
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

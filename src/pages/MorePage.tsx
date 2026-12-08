import { Link } from 'react-router-dom';
import { ChevronRightIcon, GiftIcon, SettingsIcon, ShuffleIcon, SwordsIcon, UsersIcon } from '../components/Icons';
import { PageHeader } from '../components/PageHeader';

const links = [
  { to: '/hasard', label: 'On joue à quoi ?', hint: 'Tirer un jeu au sort', icon: ShuffleIcon, tone: 'from-violet-500 to-indigo-500' },
  { to: '/joueurs', label: 'Joueurs', hint: 'Fiches et palmarès', icon: UsersIcon, tone: 'from-emerald-400 to-teal-500' },
  { to: '/duel', label: 'Duel', hint: 'Le classement à deux', icon: SwordsIcon, tone: 'from-rose-400 to-orange-400' },
  { to: '/envies', label: 'Liste d’envies', hint: 'À partager avec la famille', icon: GiftIcon, tone: 'from-pink-400 to-fuchsia-500' },
  { to: '/parametres', label: 'Paramètres', hint: 'Connexion, thème, sauvegarde', icon: SettingsIcon, tone: 'from-stone-400 to-stone-500' },
];

/** Menu « Plus » de la barre d'onglets mobile. */
export function MorePage() {
  return (
    <>
      <PageHeader title="Plus" />
      <ul className="card divide-y divide-stone-100 overflow-hidden">
        {links.map(({ to, label, hint, icon: Icon, tone }) => (
          <li key={to}>
            <Link to={to} className="flex items-center gap-3.5 px-4 py-3.5 transition active:bg-stone-50">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br text-white shadow-sm ${tone}`}>
                <Icon className="size-5" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{label}</span>
                <span className="block truncate text-xs text-stone-500">{hint}</span>
              </span>
              <ChevronRightIcon className="size-5 text-stone-300" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

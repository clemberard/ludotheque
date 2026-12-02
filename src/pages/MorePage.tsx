import { Link } from 'react-router-dom';
import { ChevronRightIcon, SettingsIcon, ShuffleIcon, UsersIcon } from '../components/Icons';
import { PageHeader } from '../components/PageHeader';

const links = [
  { to: '/hasard', label: 'On joue à quoi ?', icon: ShuffleIcon },
  { to: '/joueurs', label: 'Joueurs', icon: UsersIcon },
  { to: '/parametres', label: 'Paramètres', icon: SettingsIcon },
];

/** Menu « Plus » de la barre d'onglets mobile. */
export function MorePage() {
  return (
    <>
      <PageHeader title="Plus" />
      <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-card">
        {links.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to} className="flex items-center gap-3 px-4 py-3.5 active:bg-stone-50">
              <Icon className="size-5 text-stone-500" />
              <span className="flex-1 font-medium">{label}</span>
              <ChevronRightIcon className="size-5 text-stone-400" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

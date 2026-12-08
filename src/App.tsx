import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useData } from './store/useData';
import { LibraryPage } from './pages/LibraryPage';
import { GamePage } from './pages/GamePage';
import { GameFormPage } from './pages/GameFormPage';
import { BulkGamesPage } from './pages/BulkGamesPage';
import { RandomPage } from './pages/RandomPage';
import { PlaysPage } from './pages/PlaysPage';
import { PlayFormPage } from './pages/PlayFormPage';
import { PlayPage } from './pages/PlayPage';
// Chargée à la demande : Recharts est lourd, inutile pour saisir une partie.
const StatsPage = lazy(() => import('./pages/StatsPage').then((m) => ({ default: m.StatsPage })));
const YearReviewPage = lazy(() => import('./pages/YearReviewPage').then((m) => ({ default: m.YearReviewPage })));
import { PlayersPage } from './pages/PlayersPage';
import { PlayerPage } from './pages/PlayerPage';
import { SettingsPage } from './pages/SettingsPage';
import { MorePage } from './pages/MorePage';
import { WishlistPage } from './pages/WishlistPage';
import { EveningPage } from './pages/EveningPage';
import { DuelPage } from './pages/DuelPage';

export default function App() {
  const init = useData((s) => s.init);
  useEffect(() => {
    void init();
  }, [init]);

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<LibraryPage />} />
        <Route path="jeux/nouveau" element={<GameFormPage key="new" />} />
        <Route path="jeux/lot" element={<BulkGamesPage />} />
        <Route path="hasard" element={<RandomPage />} />
        <Route path="jeux/:id" element={<GamePage />} />
        <Route path="jeux/:id/modifier" element={<GameFormPage key="edit" />} />
        <Route path="parties" element={<PlaysPage />} />
        <Route path="parties/nouvelle" element={<PlayFormPage key="new" />} />
        <Route path="parties/:id" element={<PlayPage />} />
        <Route path="parties/:id/modifier" element={<PlayFormPage key="edit" />} />
        <Route path="soirees/:date" element={<EveningPage />} />
        <Route path="envies" element={<WishlistPage />} />
        <Route path="duel" element={<DuelPage />} />
        <Route
          path="stats"
          element={
            <Suspense fallback={<p className="text-sm text-stone-500">Chargement…</p>}>
              <StatsPage />
            </Suspense>
          }
        />
        <Route
          path="stats/bilan"
          element={
            <Suspense fallback={<p className="text-sm text-stone-500">Chargement…</p>}>
              <YearReviewPage />
            </Suspense>
          }
        />
        <Route path="joueurs" element={<PlayersPage />} />
        <Route path="joueurs/:id" element={<PlayerPage />} />
        <Route path="parametres" element={<SettingsPage />} />
        <Route path="plus" element={<MorePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

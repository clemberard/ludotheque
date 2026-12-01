import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useData } from './store/useData';
import { LibraryPage } from './pages/LibraryPage';
import { GamePage } from './pages/GamePage';
import { GameFormPage } from './pages/GameFormPage';
import { PlaysPage } from './pages/PlaysPage';
import { NewPlayPage } from './pages/NewPlayPage';
import { StatsPage } from './pages/StatsPage';
import { PlayersPage } from './pages/PlayersPage';
import { SettingsPage } from './pages/SettingsPage';
import { MorePage } from './pages/MorePage';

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
        <Route path="jeux/:id" element={<GamePage />} />
        <Route path="jeux/:id/modifier" element={<GameFormPage key="edit" />} />
        <Route path="parties" element={<PlaysPage />} />
        <Route path="parties/nouvelle" element={<NewPlayPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="joueurs" element={<PlayersPage />} />
        <Route path="parametres" element={<SettingsPage />} />
        <Route path="plus" element={<MorePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

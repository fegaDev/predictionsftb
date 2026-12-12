import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { HealthPage } from '../features/health/HealthPage.jsx';
import { MatchDetailPage } from '../features/matches/MatchDetailPage.jsx';
import { MatchesPage } from '../features/matches/MatchesPage.jsx';

function NotFoundPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Página no encontrada</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">La ruta solicitada no existe.</p>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<MatchesPage />} />
          <Route path="partidos/:id" element={<MatchDetailPage />} />
          <Route path="estado" element={<HealthPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

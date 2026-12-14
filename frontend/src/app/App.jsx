import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { HealthPage } from '../features/health/HealthPage.jsx';
import { MatchDetailPage } from '../features/matches/MatchDetailPage.jsx';
import { MatchesPage } from '../features/matches/MatchesPage.jsx';
import { PredictionsPage } from '../features/predictions/PredictionsPage.jsx';

// Recharts es pesado: el panel de rendimiento se carga solo al entrar.
const PerformancePage = lazy(() =>
  import('../features/performance/PerformancePage.jsx').then((module) => ({
    default: module.PerformancePage,
  })),
);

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
          <Route path="predicciones" element={<PredictionsPage />} />
          <Route
            path="rendimiento"
            element={
              <Suspense
                fallback={
                  <p role="status" className="text-slate-600 dark:text-slate-300">
                    Cargando panel de rendimiento…
                  </p>
                }
              >
                <PerformancePage />
              </Suspense>
            }
          />
          <Route path="estado" element={<HealthPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

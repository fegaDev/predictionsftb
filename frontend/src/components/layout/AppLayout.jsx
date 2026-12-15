import { Link, NavLink, Outlet } from 'react-router-dom';
import { TIME_ZONE } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

function navLinkClass({ isActive }) {
  return cn(
    'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
    isActive
      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
  );
}

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <Link to="/" className="flex flex-col">
            <span className="text-lg font-bold">Análisis y predicciones deportivas</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Partidos, predicciones y evaluación del modelo
            </span>
          </Link>

          <nav aria-label="Navegación principal" className="flex gap-1">
            <NavLink to="/" end className={navLinkClass}>
              Partidos
            </NavLink>
            <NavLink to="/predicciones" className={navLinkClass}>
              Predicciones
            </NavLink>
            <NavLink to="/rendimiento" className={navLinkClass}>
              Rendimiento
            </NavLink>
            <NavLink to="/estado" className={navLinkClass}>
              Estado
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 px-4 py-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <p className="mx-auto max-w-5xl">
          Aplicación informativa de simulación. No acepta dinero, no ejecuta apuestas y no promete
          ganancias. Las predicciones son estimaciones con incertidumbre. Los horarios se muestran
          en {TIME_ZONE}. Datos: resultados y calendario de{' '}
          <a
            href="https://www.football-data.org"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-slate-700 dark:hover:text-slate-200"
          >
            football-data.org
          </a>
          .
        </p>
      </footer>
    </div>
  );
}

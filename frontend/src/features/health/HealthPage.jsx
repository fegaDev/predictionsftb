import { useHealth } from '../../hooks/useHealth.js';
import { formatDateTime } from '../../lib/format.js';

function StatusBadge({ ok, children }) {
  const palette = ok
    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
    : 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200';

  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${palette}`}>
      {children}
    </span>
  );
}

function HealthCard({ phase, data, error }) {
  return (
    <section
      aria-labelledby="estado-titulo"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 id="estado-titulo" className="text-lg font-semibold">
        Estado del servicio
      </h2>

      {phase === 'loading' && (
        <p role="status" className="mt-4 text-slate-600 dark:text-slate-300">
          Consultando la API…
        </p>
      )}

      {phase === 'error' && (
        <div role="alert" className="mt-4 space-y-2">
          <StatusBadge ok={false}>Sin conexión</StatusBadge>
          <p className="text-slate-600 dark:text-slate-300">{error}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Comprueba que el backend esté en marcha en el puerto 3001.
          </p>
        </div>
      )}

      {phase === 'success' && data && (
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-slate-500 dark:text-slate-400">API</dt>
            <dd className="mt-1">
              <StatusBadge ok={data.status === 'ok'}>
                {data.status === 'ok' ? 'Operativa' : 'Degradada'}
              </StatusBadge>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500 dark:text-slate-400">Base de datos</dt>
            <dd className="mt-1">
              <StatusBadge ok={data.database?.status === 'ok'}>
                {data.database?.status === 'ok' ? 'Disponible' : 'No disponible'}
              </StatusBadge>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500 dark:text-slate-400">Versión</dt>
            <dd className="mt-1 font-mono text-sm">{data.version}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-500 dark:text-slate-400">Última respuesta</dt>
            <dd className="mt-1 text-sm">{formatDateTime(data.timestamp)}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

export function HealthPage() {
  const { phase, data, error } = useHealth();

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto flex max-w-3xl flex-col gap-6">
        <header>
          <p className="text-sm font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Fase 1 · esqueleto
          </p>
          <h1 className="mt-1 text-3xl font-bold">Análisis y predicciones deportivas</h1>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Aplicación informativa de simulación. No acepta dinero, no ejecuta apuestas y no
            promete ganancias. Las predicciones son estimaciones con incertidumbre.
          </p>
        </header>

        <HealthCard phase={phase} data={data} error={error} />

        <footer className="text-sm text-slate-500 dark:text-slate-400">
          Los horarios se muestran en la zona configurada (por defecto, America/Lima). Los datos
          se almacenan en UTC.
        </footer>
      </main>
    </div>
  );
}

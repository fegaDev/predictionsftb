import { Badge } from '../../components/ui/badge.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { useHealth } from '../../hooks/useHealth.js';
import { formatDateTime } from '../../lib/format.js';

export function HealthPage() {
  const { phase, data, error, reload } = useHealth();

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold">Estado del servicio</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Comprobación de la API y de la base de datos.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>API y base de datos</CardTitle>
        </CardHeader>
        <CardContent>
          {phase === 'loading' && (
            <p role="status" className="text-slate-600 dark:text-slate-300">
              Consultando la API…
            </p>
          )}

          {phase === 'error' && (
            <div role="alert" className="flex flex-col gap-2">
              <Badge variant="danger">Sin conexión</Badge>
              <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Comprueba que el backend esté en marcha en el puerto 3001.
              </p>
              <button
                type="button"
                onClick={reload}
                className="mt-1 self-start rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Reintentar
              </button>
            </div>
          )}

          {phase === 'success' && data && (
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-slate-500 dark:text-slate-400">API</dt>
                <dd className="mt-1">
                  <Badge variant={data.status === 'ok' ? 'success' : 'danger'}>
                    {data.status === 'ok' ? 'Operativa' : 'Degradada'}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-slate-500 dark:text-slate-400">Base de datos</dt>
                <dd className="mt-1">
                  <Badge variant={data.database?.status === 'ok' ? 'success' : 'danger'}>
                    {data.database?.status === 'ok' ? 'Disponible' : 'No disponible'}
                  </Badge>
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
        </CardContent>
      </Card>
    </div>
  );
}

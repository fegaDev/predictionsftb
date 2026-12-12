import { Link, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { PredictionsPanel } from '../predictions/PredictionsPanel.jsx';
import { useMatch } from '../../hooks/useMatch.js';
import { formatDateLong, formatDateTime, formatTime } from '../../lib/format.js';
import { MatchStatusBadge } from './MatchStatusBadge.jsx';

function BackLink() {
  return (
    <Link
      to="/"
      className="text-sm font-medium text-sky-700 hover:underline dark:text-sky-300"
    >
      ← Volver a partidos
    </Link>
  );
}

export function MatchDetailPage() {
  const { id } = useParams();
  const { phase, data, error, status, reload } = useMatch(id);

  if (phase === 'loading') {
    return (
      <div className="flex flex-col gap-6">
        <BackLink />
        <p role="status" className="text-slate-600 dark:text-slate-300">
          Cargando el partido…
        </p>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="flex flex-col gap-6">
        <BackLink />
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <p className="font-medium">
            {status === 404 ? 'Partido no encontrado' : 'No se pudo cargar el partido'}
          </p>
          <p className="mt-1 text-sm">{error}</p>
          {status !== 404 && (
            <button
              type="button"
              onClick={reload}
              className="mt-3 rounded-md border border-current px-3 py-1.5 text-sm font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
            >
              Reintentar
            </button>
          )}
        </div>
      </div>
    );
  }

  const match = data.data;
  const hasScore = match.score.home !== null && match.score.away !== null;

  return (
    <div className="flex flex-col gap-6">
      <BackLink />

      <Card>
        <CardContent className="flex flex-col gap-5 py-6">
          <div className="flex items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
            <span>
              {match.competition.name}
              {match.season ? ` · ${match.season}` : ''}
            </span>
            <MatchStatusBadge status={match.status} />
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="text-right text-lg font-semibold sm:text-xl">{match.homeTeam.name}</div>
            <div className="text-center">
              {hasScore ? (
                <span className="font-mono text-3xl font-bold tabular-nums">
                  {match.score.home} - {match.score.away}
                </span>
              ) : (
                <span className="text-sm text-slate-500 dark:text-slate-400">vs</span>
              )}
            </div>
            <div className="text-lg font-semibold sm:text-xl">{match.awayTeam.name}</div>
          </div>

          <p className="text-center text-sm text-slate-600 dark:text-slate-300">
            {formatDateLong(match.kickoffAt)} · {formatTime(match.kickoffAt)}
          </p>
        </CardContent>
      </Card>

      {match.source === 'synthetic' && (
        <p
          role="note"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          Datos <strong>sintéticos</strong>: este partido es ficticio y solo sirve para desarrollo y
          pruebas.
        </p>
      )}

      <PredictionsPanel matchId={match.id} />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Datos del registro</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-slate-500 dark:text-slate-400">Fuente</dt>
              <dd className="font-mono">{match.source}</dd>
              <dt className="text-slate-500 dark:text-slate-400">Capturado</dt>
              <dd>{formatDateTime(match.capturedAt)}</dd>
              <dt className="text-slate-500 dark:text-slate-400">Actualizado</dt>
              <dd>{formatDateTime(match.updatedAt)}</dd>
              <dt className="text-slate-500 dark:text-slate-400">ID interno</dt>
              <dd className="font-mono">{match.id}</dd>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Estadísticas</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Todavía no hay estadísticas disponibles para este partido. Su ingesta se implementa en
              una fase posterior; no se muestran valores inventados.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

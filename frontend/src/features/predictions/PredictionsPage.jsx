import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/badge.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { useCompetitions } from '../../hooks/useCompetitions.js';
import { useUpcomingPredictions } from '../../hooks/useUpcomingPredictions.js';
import { formatDateTime, formatTime, todayInTimeZone } from '../../lib/format.js';

const OUTCOME_LABELS = { home: 'Local', draw: 'Empate', away: 'Visitante' };

const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm ' +
  'focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400/40 ' +
  'dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

function pct(value) {
  return value === null || value === undefined ? '—' : `${(value * 100).toFixed(1)} %`;
}

function FilterField({ label, htmlFor, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700 dark:text-slate-200">
        {label}
      </label>
      {children}
    </div>
  );
}

function ProbabilityBar({ label, value, tone }) {
  const width = Math.max(0, Math.min(100, value * 100));
  const tones = {
    sky: 'bg-sky-500',
    slate: 'bg-slate-400',
    amber: 'bg-amber-500',
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="font-mono tabular-nums">{pct(value)}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
        <div className={`h-2 rounded-full ${tones[tone] ?? tones.sky}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function bestOutcome(matchResult) {
  return Object.entries(matchResult).reduce(
    (best, [key, value]) => (value > best.value ? { key, value } : best),
    { key: 'home', value: -Infinity },
  ).key;
}

function PredictionCard({ entry }) {
  const { match, prediction } = entry;
  const available = prediction.available;

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle className="truncate">
            {match.homeTeam.name} <span className="text-slate-400">vs</span> {match.awayTeam.name}
          </CardTitle>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {match.competition.name}
            {match.season ? ` · ${match.season}` : ''} · {formatDateTime(match.kickoffAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {available && (
            <Badge variant="info">
              Gana {OUTCOME_LABELS[bestOutcome(prediction.markets.matchResult)]}
            </Badge>
          )}
          <Link
            to={`/partidos/${match.id}`}
            className="text-sm font-medium text-sky-700 hover:underline dark:text-sky-300"
          >
            Detalle
          </Link>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {!available && (
          <div className="rounded-lg border border-dashed border-slate-300 p-3 text-sm dark:border-slate-700">
            <p className="font-medium">Predicción no disponible</p>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              El modelo se abstiene cuando no hay datos mínimos; no se rellenan cifras.
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
              {(prediction.reasons ?? []).map((reason) => (
                <li key={reason.code}>{reason.message}</li>
              ))}
            </ul>
          </div>
        )}

        {available && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  1X2
                </h3>
                <ProbabilityBar label="Local" value={prediction.markets.matchResult.home} tone="sky" />
                <ProbabilityBar label="Empate" value={prediction.markets.matchResult.draw} tone="slate" />
                <ProbabilityBar
                  label="Visitante"
                  value={prediction.markets.matchResult.away}
                  tone="amber"
                />
              </div>

              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-1">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Más de 2.5 goles</dt>
                  <dd className="font-mono tabular-nums">
                    {pct(prediction.markets.overUnder25.over)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Ambos marcan</dt>
                  <dd className="font-mono tabular-nums">
                    {pct(prediction.markets.bothTeamsScore.yes)}
                  </dd>
                </div>
              </dl>

              <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-1">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Goles esperados</dt>
                  <dd className="font-mono tabular-nums">
                    {prediction.expectedGoals.home.toFixed(2)} ·{' '}
                    {prediction.expectedGoals.away.toFixed(2)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Marcador probable</dt>
                  <dd className="font-mono tabular-nums">
                    {prediction.topScores[0].home}-{prediction.topScores[0].away}{' '}
                    <span className="text-slate-500 dark:text-slate-400">
                      {pct(prediction.topScores[0].probability)}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>

            <p className="border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Calculada al momento ({formatDateTime(prediction.dataCutoffAt)}) con{' '}
              {prediction.model.id} v{prediction.model.version} · datos hasta el corte · no es una
              predicción congelada.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function PredictionsPage() {
  const [filters, setFilters] = useState({
    date: todayInTimeZone(),
    competitionId: '',
  });
  const competitions = useCompetitions();
  const { phase, data, error, reload } = useUpcomingPredictions(filters);

  const updateFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold">Predicciones</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Probabilidades prepartido para los próximos partidos programados. El modelo solo pronuncia
          partidos con datos suficientes; si no, se abstiene y lo explica. Son estimaciones con
          incertidumbre, no certezas.
        </p>
      </header>

      <Card>
        <form
          className="grid gap-4 p-4 sm:grid-cols-3"
          onSubmit={(event) => event.preventDefault()}
        >
          <FilterField label="Fecha local (vacío = próximos)" htmlFor="filtro-fecha-pred">
            <input
              id="filtro-fecha-pred"
              type="date"
              value={filters.date}
              onChange={(event) => updateFilter('date', event.target.value)}
              className={inputClass}
            />
          </FilterField>

          <FilterField label="Competición" htmlFor="filtro-competicion-pred">
            <select
              id="filtro-competicion-pred"
              value={filters.competitionId}
              onChange={(event) => updateFilter('competitionId', event.target.value)}
              className={inputClass}
              disabled={competitions.phase !== 'success'}
            >
              <option value="">Todas</option>
              {(competitions.data?.data ?? []).map((competition) => (
                <option key={competition.id} value={competition.id}>
                  {competition.name}
                </option>
              ))}
            </select>
          </FilterField>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => updateFilter('date', '')}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Ver todos los próximos
            </button>
          </div>
        </form>
      </Card>

      {phase === 'loading' && (
        <p role="status" className="text-slate-600 dark:text-slate-300">
          Calculando predicciones…
        </p>
      )}

      {phase === 'error' && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <p className="font-medium">No se pudieron cargar las predicciones</p>
          <p className="mt-1 text-sm">{error}</p>
          <button
            type="button"
            onClick={reload}
            className="mt-3 rounded-md border border-current px-3 py-1.5 text-sm font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
          >
            Reintentar
          </button>
        </div>
      )}

      {phase === 'success' && data.data.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-600 dark:border-slate-700 dark:text-slate-300">
          No hay partidos programados para los filtros seleccionados. Prueba otra fecha o competición.
        </p>
      )}

      {phase === 'success' && data.data.length > 0 && (
        <>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.meta.total} partido(s) programado(s)
            {data.meta.localDate ? ` · ${data.meta.localDate}` : ' · próximos desde ahora'} ·
            calculado {formatDateTime(data.meta.generatedAt)}
          </p>
          <section aria-label="Predicciones de los próximos partidos" className="flex flex-col gap-4">
            {data.data.map((entry) => (
              <PredictionCard key={entry.match.id} entry={entry} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}

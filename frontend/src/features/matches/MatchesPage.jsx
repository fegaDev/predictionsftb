import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/card.jsx';
import { useCompetitions } from '../../hooks/useCompetitions.js';
import { useMatches } from '../../hooks/useMatches.js';
import { formatDateTime, TIME_ZONE, formatTime, todayInTimeZone } from '../../lib/format.js';
import { MatchStatusBadge } from './MatchStatusBadge.jsx';

const STATUS_OPTIONS = [
  { value: '', label: 'Todos los estados' },
  { value: 'scheduled', label: 'Programados' },
  { value: 'live', label: 'En juego' },
  { value: 'finished', label: 'Finalizados' },
  { value: 'postponed', label: 'Aplazados' },
  { value: 'cancelled', label: 'Cancelados' },
];

const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm ' +
  'focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400/40 ' +
  'dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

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

function MatchRow({ match }) {
  const hasScore = match.score.home !== null && match.score.away !== null;

  return (
    <Link
      to={`/partidos/${match.id}`}
      className="block rounded-lg border border-slate-200 bg-white p-3 transition-colors hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600"
    >
      <div className="flex items-center gap-4">
        <div className="w-14 shrink-0 text-center">
          <div className="text-sm font-semibold">{formatTime(match.kickoffAt)}</div>
          <div className="text-[11px] uppercase text-slate-500 dark:text-slate-400">
            {TIME_ZONE.split('/')[1] ?? TIME_ZONE}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">
            {match.homeTeam.name} <span className="text-slate-400">vs</span> {match.awayTeam.name}
          </div>
          <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {match.competition.name}
            {match.season ? ` · ${match.season}` : ''}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
          {hasScore && (
            <span className="font-mono text-lg font-semibold tabular-nums">
              {match.score.home} - {match.score.away}
            </span>
          )}
          <MatchStatusBadge status={match.status} />
        </div>
      </div>
    </Link>
  );
}

export function MatchesPage() {
  const [filters, setFilters] = useState({
    date: todayInTimeZone(),
    competitionId: '',
    status: '',
  });

  const competitions = useCompetitions();
  const { phase, data, error, reload } = useMatches(filters);

  const updateFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  const competitionList = competitions.data?.data ?? [];
  const isSynthetic = competitionList.length > 0 && competitionList.every((c) => c.source === 'synthetic');
  const latestUpdate = competitionList.reduce(
    (latest, competition) =>
      competition.updatedAt && (!latest || competition.updatedAt > latest)
        ? competition.updatedAt
        : latest,
    null,
  );
  const staleDays =
    latestUpdate === null
      ? null
      : Math.floor((Date.now() - new Date(latestUpdate).getTime()) / 86_400_000);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold">Partidos</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Filtra por día local ({TIME_ZONE}), competición y estado.{' '}
          {isSynthetic
            ? 'Los datos de esta demo son sintéticos y están identificados como tales.'
            : 'Los datos proceden del proveedor configurado en el servidor.'}{' '}
          <Link
            to="/predicciones"
            className="font-medium text-sky-700 hover:underline dark:text-sky-300"
          >
            Ver predicciones de los próximos partidos →
          </Link>
        </p>
        {latestUpdate && staleDays !== null && staleDays > 7 && (
          <p
            role="note"
            className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          >
            Última actualización de datos: {formatDateTime(latestUpdate)} (hace {staleDays} días).
            Puede que falte la jornada más reciente: hay que reingerir los datos en el servidor.
          </p>
        )}
      </header>

      <Card>
        <form
          className="grid gap-4 p-4 sm:grid-cols-3"
          onSubmit={(event) => event.preventDefault()}
        >
          <FilterField label="Fecha" htmlFor="filtro-fecha">
            <input
              id="filtro-fecha"
              type="date"
              value={filters.date}
              onChange={(event) => updateFilter('date', event.target.value)}
              className={inputClass}
            />
          </FilterField>

          <FilterField label="Competición" htmlFor="filtro-competicion">
            <select
              id="filtro-competicion"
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

          <FilterField label="Estado" htmlFor="filtro-estado">
            <select
              id="filtro-estado"
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
              className={inputClass}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FilterField>
        </form>
      </Card>

      {phase === 'loading' && (
        <p role="status" className="text-slate-600 dark:text-slate-300">
          Cargando partidos…
        </p>
      )}

      {phase === 'error' && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <p className="font-medium">No se pudieron cargar los partidos</p>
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
          No hay partidos para los filtros seleccionados.
        </p>
      )}

      {phase === 'success' && data.data.length > 0 && (
        <section aria-label="Lista de partidos" className="flex flex-col gap-2">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {data.meta.total} partido(s) · {data.meta.localDate}
          </p>
          <ul className="flex flex-col gap-2">
            {data.data.map((match) => (
              <li key={match.id}>
                <MatchRow match={match} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

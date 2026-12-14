import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '../../components/ui/badge.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { useCompetitions } from '../../hooks/useCompetitions.js';
import { useModelPerformance } from '../../hooks/useModelPerformance.js';
import { useModels } from '../../hooks/useModels.js';
import { usePredictionHistory } from '../../hooks/usePredictionHistory.js';
import { formatDateTime } from '../../lib/format.js';

const MARKET_LABELS = {
  match_result: '1X2',
  double_chance: 'Doble oportunidad',
  over_under_2_5: 'Más/menos 2.5',
  both_teams_score: 'Ambos marcan',
};

const SELECTION_LABELS = {
  home: 'Local',
  draw: 'Empate',
  away: 'Visitante',
  home_or_draw: 'Local o empate',
  home_or_away: 'Local o visitante',
  draw_or_away: 'Empate o visitante',
  over: 'Más de 2.5',
  under: 'Menos de 2.5',
  yes: 'Sí',
  no: 'No',
};

const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm ' +
  'focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400/40 ' +
  'dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

function pct(value) {
  return value === null || value === undefined ? '—' : `${(value * 100).toFixed(1)} %`;
}

function num(value, digits = 3) {
  return value === null || value === undefined ? '—' : value.toFixed(digits);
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

function MetricCard({ label, value, hint }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
}

function CalibrationSection({ bins }) {
  const data = bins.map((bin) => ({
    label: `${Math.round(bin.from * 100)}–${Math.round(bin.to * 100)} %`,
    predicho: bin.predicted,
    observado: bin.observed,
    casos: bin.count,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Calibración</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Probabilidad media predicha frente a la frecuencia observada por tramo. Un modelo
          perfectamente calibrado tendría ambas líneas superpuestas.
        </p>

        <figure aria-labelledby="calibracion-titulo" className="m-0">
          <figcaption id="calibracion-titulo" className="sr-only">
            Gráfico de calibración por tramos de probabilidad
          </figcaption>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }} accessibilityLayer>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.15} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 1]} tickFormatter={(value) => `${Math.round(value * 100)}%`} tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(value, name) => [pct(value), name]}
                  labelFormatter={(label) => `Tramo ${label}`}
                />
                <Legend />
                <Line type="monotone" dataKey="predicho" name="Predicho" stroke="#0ea5e9" strokeWidth={2} dot />
                <Line type="monotone" dataKey="observado" name="Observado" stroke="#10b981" strokeWidth={2} dot />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </figure>

        <details>
          <summary className="cursor-pointer text-sm font-medium">Ver datos de calibración</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Datos de calibración por tramo</caption>
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th scope="col" className="py-1 pr-3 font-medium">Tramo</th>
                  <th scope="col" className="py-1 pr-3 font-medium">Casos</th>
                  <th scope="col" className="py-1 pr-3 font-medium">Predicho</th>
                  <th scope="col" className="py-1 font-medium">Observado</th>
                </tr>
              </thead>
              <tbody>
                {bins.map((bin) => (
                  <tr key={bin.from} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1 pr-3 font-mono">{Math.round(bin.from * 100)}–{Math.round(bin.to * 100)} %</td>
                    <td className="py-1 pr-3 font-mono tabular-nums">{bin.count}</td>
                    <td className="py-1 pr-3 font-mono tabular-nums">{pct(bin.predicted)}</td>
                    <td className="py-1 font-mono tabular-nums">{pct(bin.observed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

function MarketTable({ markets }) {
  const rows = Object.entries(markets);

  if (rows.length === 0) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">Sin mercados evaluados.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Métricas por mercado</caption>
        <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">Mercado</th>
            <th scope="col" className="py-2 pr-3 font-medium">Tipo</th>
            <th scope="col" className="py-2 pr-3 font-medium">Partidos</th>
            <th scope="col" className="py-2 pr-3 font-medium">Brier</th>
            <th scope="col" className="py-2 pr-3 font-medium">Log loss</th>
            <th scope="col" className="py-2 font-medium">Acierto</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, value]) => (
            <tr key={key} className="border-t border-slate-100 dark:border-slate-800">
              <th scope="row" className="py-2 pr-3 text-left font-medium">
                {MARKET_LABELS[key] ?? key}
              </th>
              <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                {value.metric === 'multiclass' ? 'Multiclase' : 'Binaria'}
              </td>
              <td className="py-2 pr-3 font-mono tabular-nums">{value.matches}</td>
              <td className="py-2 pr-3 font-mono tabular-nums">{num(value.brier)}</td>
              <td className="py-2 pr-3 font-mono tabular-nums">{num(value.logLoss)}</td>
              <td className="py-2 font-mono tabular-nums">{pct(value.accuracy)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MarketChart({ markets }) {
  const data = Object.entries(markets).map(([key, value]) => ({
    label: MARKET_LABELS[key] ?? key,
    Brier: value.brier,
    'Log loss': value.logLoss,
  }));

  if (data.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Brier y log loss por mercado</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Valores más bajos son mejores. Las escalas entre mercados no siempre son comparables;
          revisa también el tamaño muestral.
        </p>
        <figure aria-labelledby="mercados-titulo" className="m-0">
          <figcaption id="mercados-titulo" className="sr-only">
            Comparación de Brier y log loss por mercado
          </figcaption>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }} accessibilityLayer>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.15} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(value) => num(value)} />
                <Legend />
                <Bar dataKey="Brier" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Log loss" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      </CardContent>
    </Card>
  );
}

function BaselineComparison({ comparison, markets }) {
  if (!comparison?.markets?.match_result) return null;

  const baseline = comparison.markets.match_result;
  const model = markets.match_result;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>Comparación con la línea base</CardTitle>
        <Badge variant="neutral">mismos partidos</Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Solo 1X2. Si el modelo no mejora de forma sostenida a las frecuencias históricas, no hay
          evidencia de valor predictivo.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Modelo frente a línea base en 1X2</caption>
            <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">Modelo</th>
                <th scope="col" className="py-2 pr-3 font-medium">Partidos</th>
                <th scope="col" className="py-2 pr-3 font-medium">Brier</th>
                <th scope="col" className="py-2 pr-3 font-medium">Log loss</th>
                <th scope="col" className="py-2 font-medium">Acierto</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-slate-100 dark:border-slate-800">
                <th scope="row" className="py-2 pr-3 text-left font-medium">Poisson</th>
                <td className="py-2 pr-3 font-mono tabular-nums">{model?.matches ?? '—'}</td>
                <td className="py-2 pr-3 font-mono tabular-nums">{num(model?.brier)}</td>
                <td className="py-2 pr-3 font-mono tabular-nums">{num(model?.logLoss)}</td>
                <td className="py-2 font-mono tabular-nums">{pct(model?.accuracy)}</td>
              </tr>
              <tr className="border-t border-slate-100 dark:border-slate-800">
                <th scope="row" className="py-2 pr-3 text-left font-medium">Línea base</th>
                <td className="py-2 pr-3 font-mono tabular-nums">{baseline.matches}</td>
                <td className="py-2 pr-3 font-mono tabular-nums">{num(baseline.brier)}</td>
                <td className="py-2 pr-3 font-mono tabular-nums">{num(baseline.logLoss)}</td>
                <td className="py-2 font-mono tabular-nums">{pct(baseline.accuracy)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{comparison.note}</p>
      </CardContent>
    </Card>
  );
}

function CompetitionBreakdown({ byCompetition }) {
  if (!byCompetition || byCompetition.length === 0) return null;

  const chartData = byCompetition
    .filter((entry) => entry.markets.match_result && entry.baselineComparison)
    .map((entry) => ({
      label: entry.competition.name,
      Modelo: entry.markets.match_result.brier,
      'Línea base': entry.baselineComparison.brierBaseline,
    }));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Rendimiento por competición (1X2 frente a la línea base)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Comparación pareada por partido sobre los mismos partidos de cada liga. Δ = Brier de la
            línea base menos Brier del modelo (positivo = el modelo es mejor); |t| &lt; 2 es
            compatible con ruido.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Métricas 1X2 del modelo frente a la línea base por competición</caption>
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Competición</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Partidos</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Cobertura</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Brier modelo</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Brier base</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Δ ± ee</th>
                  <th scope="col" className="py-2 font-medium">t</th>
                </tr>
              </thead>
              <tbody>
                {byCompetition.map((entry) => {
                  const comparison = entry.baselineComparison;
                  return (
                    <tr key={entry.competition.id} className="border-t border-slate-100 dark:border-slate-800">
                      <th scope="row" className="py-2 pr-3 text-left font-medium">
                        {entry.competition.name}
                      </th>
                      <td className="py-2 pr-3 font-mono tabular-nums">{entry.sample.matches}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums">{pct(entry.coverage.ratio)}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums">
                        {num(entry.markets.match_result?.brier)}
                      </td>
                      <td className="py-2 pr-3 font-mono tabular-nums">{num(comparison?.brierBaseline)}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums">
                        {comparison?.delta === null || comparison?.delta === undefined
                          ? '—'
                          : `${comparison.delta >= 0 ? '+' : ''}${comparison.delta.toFixed(4)} ± ${num(comparison.se, 4)}`}
                      </td>
                      <td className="py-2 font-mono tabular-nums">
                        {comparison?.t === null || comparison?.t === undefined
                          ? '—'
                          : comparison.t.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {chartData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Brier 1X2 por liga: modelo frente a línea base</CardTitle>
          </CardHeader>
          <CardContent>
            <figure aria-labelledby="ligas-titulo" className="m-0">
              <figcaption id="ligas-titulo" className="sr-only">
                Brier de 1X2 del modelo y de la línea base en cada competición
              </figcaption>
              <div style={{ height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 8, left: 0 }} accessibilityLayer>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.15} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(value) => num(value)} />
                    <Legend />
                    <Bar dataKey="Modelo" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Línea base" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </figure>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function HistoryTable({ market, competitionId, modelVersionId }) {
  const { phase, data, error, reload } = usePredictionHistory({
    market,
    competitionId,
    modelVersionId,
    limit: 15,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Últimas predicciones evaluadas (backtest)</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {phase === 'loading' && (
          <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
            Cargando historial…
          </p>
        )}

        {phase === 'error' && (
          <div role="alert" className="text-sm">
            <p className="font-medium">No se pudo cargar el historial</p>
            <p className="text-slate-600 dark:text-slate-300">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="mt-2 rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Reintentar
            </button>
          </div>
        )}

        {phase === 'success' && data.data.length === 0 && (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No hay predicciones congeladas para este filtro. Ejecuta <code>npm run backtest</code> y{' '}
            <code>npm run evaluate</code>.
          </p>
        )}

        {phase === 'success' && data.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Historial de predicciones congeladas y evaluadas</caption>
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Partido</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Mercado</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Selección</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Prob.</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Resultado</th>
                  <th scope="col" className="py-2 font-medium">Brier</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((row) => (
                  <tr key={row.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2 pr-3">
                      <Link
                        to={`/partidos/${row.match.id}`}
                        className="font-medium text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {row.match.homeTeam} vs {row.match.awayTeam}
                      </Link>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(row.match.kickoffAt)}
                        {row.competition ? ` · ${row.competition.name}` : ''}
                        {row.match.homeGoals !== null
                          ? ` · ${row.match.homeGoals}-${row.match.awayGoals}`
                          : ''}
                      </div>
                    </td>
                    <td className="py-2 pr-3">{MARKET_LABELS[row.market] ?? row.market}</td>
                    <td className="py-2 pr-3">{SELECTION_LABELS[row.selection] ?? row.selection}</td>
                    <td className="py-2 pr-3 font-mono tabular-nums">{pct(row.probability)}</td>
                    <td className="py-2 pr-3">
                      {row.evaluation ? (
                        <Badge variant={row.evaluation.won ? 'success' : 'neutral'}>
                          {row.evaluation.won ? 'Acierto' : 'Fallo'}
                        </Badge>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">Pendiente</span>
                      )}
                    </td>
                    <td className="py-2 font-mono tabular-nums">
                      {row.evaluation ? num(row.evaluation.brier) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Mostrando {data.data.length} de {data.meta.total} predicciones congeladas.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PerformancePage() {
  const models = useModels();
  const competitions = useCompetitions();
  const [modelVersionId, setModelVersionId] = useState('');
  const [filters, setFilters] = useState({ market: '', from: '', to: '', competitionId: '' });

  useEffect(() => {
    if (modelVersionId || models.phase !== 'success') return;
    const list = models.data.data ?? [];
    const preferred = list.find((model) => model.modelId === 'poisson-1x2') ?? list[0];
    if (preferred) setModelVersionId(String(preferred.id));
  }, [models.phase, models.data, modelVersionId]);

  const performance = useModelPerformance(modelVersionId, filters);
  const selectedModel = (models.data?.data ?? []).find(
    (model) => String(model.id) === String(modelVersionId),
  );

  const updateFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold">Rendimiento del modelo</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Evaluación cronológica sobre predicciones congeladas. Filtra por competición para ver el
          resultado de cada liga por separado: una media global puede ocultar que el modelo solo
          mejora en algunas. Las métricas no equivalen a una garantía de acierto futuro.
        </p>
      </header>

      <Card>
        <form className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(event) => event.preventDefault()}>
          <FilterField label="Versión de modelo" htmlFor="filtro-modelo">
            <select
              id="filtro-modelo"
              value={modelVersionId}
              onChange={(event) => setModelVersionId(event.target.value)}
              className={inputClass}
              disabled={models.phase !== 'success'}
            >
              <option value="">Selecciona…</option>
              {(models.data?.data ?? []).map((model) => (
                <option key={model.id} value={model.id}>
                  {model.modelId} v{model.version}
                </option>
              ))}
            </select>
          </FilterField>

          <FilterField label="Mercado" htmlFor="filtro-mercado">
            <select
              id="filtro-mercado"
              value={filters.market}
              onChange={(event) => updateFilter('market', event.target.value)}
              className={inputClass}
            >
              <option value="">Todos</option>
              {Object.entries(MARKET_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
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

          <FilterField label="Desde (día local)" htmlFor="filtro-desde">
            <input
              id="filtro-desde"
              type="date"
              value={filters.from}
              onChange={(event) => updateFilter('from', event.target.value)}
              className={inputClass}
            />
          </FilterField>

          <FilterField label="Hasta (día local)" htmlFor="filtro-hasta">
            <input
              id="filtro-hasta"
              type="date"
              value={filters.to}
              onChange={(event) => updateFilter('to', event.target.value)}
              className={inputClass}
            />
          </FilterField>
        </form>
      </Card>

      {models.phase === 'error' && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <p className="font-medium">No se pudieron cargar los modelos</p>
          <p className="mt-1 text-sm">{models.error}</p>
          <button
            type="button"
            onClick={models.reload}
            className="mt-3 rounded-md border border-current px-3 py-1.5 text-sm font-medium"
          >
            Reintentar
          </button>
        </div>
      )}

      {models.phase === 'success' && (models.data.data ?? []).length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-600 dark:border-slate-700 dark:text-slate-300">
          Todavía no hay versiones de modelo. Ejecuta <code>npm run demo:prepare</code> para congelar
          y evaluar predicciones.
        </p>
      )}

      {performance.phase === 'loading' && modelVersionId && (
        <p role="status" className="text-slate-600 dark:text-slate-300">
          Calculando métricas…
        </p>
      )}

      {performance.phase === 'error' && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <p className="font-medium">No se pudieron cargar las métricas</p>
          <p className="mt-1 text-sm">{performance.error}</p>
          <button
            type="button"
            onClick={performance.reload}
            className="mt-3 rounded-md border border-current px-3 py-1.5 text-sm font-medium"
          >
            Reintentar
          </button>
        </div>
      )}

      {performance.phase === 'success' && performance.data.sample.matches === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-600 dark:border-slate-700 dark:text-slate-300">
          No hay predicciones evaluadas para los filtros seleccionados.
        </p>
      )}

      {performance.phase === 'success' && performance.data.sample.matches > 0 && (
        <>
          <section aria-label="Resumen de rendimiento" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard
              label="Partidos evaluados"
              value={performance.data.sample.matches}
              hint={`${performance.data.sample.selections} selecciones`}
            />
            <MetricCard
              label="Cobertura"
              value={pct(performance.data.coverage.ratio)}
              hint={`${performance.data.coverage.evaluatedMatches} de ${performance.data.coverage.finishedMatches} finalizados`}
            />
            <MetricCard label="Brier global" value={num(performance.data.overall.brier)} hint="media por selección" />
            <MetricCard label="Log loss global" value={num(performance.data.overall.logLoss)} hint="media por selección" />
            <MetricCard label="Acierto global" value={pct(performance.data.overall.accuracy)} hint="no mide calibración" />
          </section>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Versión evaluada: {selectedModel ? `${selectedModel.modelId} v${selectedModel.version}` : '—'} ·{' '}
            {performance.data.sample.void} registro(s) void (aplazados/cancelados).
          </p>

          {performance.data.calibration.length > 0 && (
            <CalibrationSection bins={performance.data.calibration} />
          )}

          <Card>
            <CardHeader>
              <CardTitle>Métricas por mercado</CardTitle>
            </CardHeader>
            <CardContent>
              <MarketTable markets={performance.data.markets} />
            </CardContent>
          </Card>

          <MarketChart markets={performance.data.markets} />

          <CompetitionBreakdown byCompetition={performance.data.byCompetition} />

          <BaselineComparison
            comparison={performance.data.baselineComparison}
            markets={performance.data.markets}
          />

          <HistoryTable
            market={filters.market}
            competitionId={filters.competitionId}
            modelVersionId={modelVersionId}
          />

          <section aria-label="Limitaciones" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="font-medium">Cómo leer estas métricas</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {performance.data.limitations.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

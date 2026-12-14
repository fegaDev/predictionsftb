import { Badge } from '../../components/ui/badge.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { usePredictionHistory } from '../../hooks/usePredictionHistory.js';
import { usePredictions } from '../../hooks/usePredictions.js';
import { formatDateTime } from '../../lib/format.js';

function pct(value) {
  return `${(value * 100).toFixed(1)} %`;
}

function ProbabilityRow({ label, value, tone = 'sky' }) {
  const width = Math.max(0, Math.min(100, value * 100));
  const bars = {
    sky: 'bg-sky-500',
    slate: 'bg-slate-400',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    violet: 'bg-violet-500',
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="font-mono tabular-nums">{pct(value)}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden="true">
        <div className={`h-2 rounded-full ${bars[tone] ?? bars.sky}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</h3>
      {children}
    </div>
  );
}

function Abstained({ reasons }) {
  return (
    <div role="note" className="rounded-lg border border-dashed border-slate-300 p-4 dark:border-slate-700">
      <p className="font-medium">Predicción no disponible</p>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        El modelo se abstiene cuando no se cumplen sus criterios de datos mínimos. No se rellena con
        cifras inventadas.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
        {reasons.map((reason) => (
          <li key={reason.code}>{reason.message}</li>
        ))}
      </ul>
    </div>
  );
}

export function PredictionsPanel({ matchId, status }) {
  // En partidos ya jugados no se recalcula una predicción nueva: se muestra la
  // que quedó congelada antes del inicio, junto con su evaluación.
  if (status && status !== 'scheduled') {
    return <FrozenPredictionsPanel matchId={matchId} />;
  }

  return <LivePredictionsPanel matchId={matchId} />;
}

const SELECTION_LABELS = {
  match_result: { home: 'Local', draw: 'Empate', away: 'Visitante' },
  double_chance: {
    home_or_draw: 'Local o empate',
    home_or_away: 'Local o visitante',
    draw_or_away: 'Empate o visitante',
  },
  over_under_2_5: { over: 'Más de 2.5', under: 'Menos de 2.5' },
  both_teams_score: { yes: 'Sí', no: 'No' },
};

const MARKET_TITLES = {
  match_result: '1X2',
  double_chance: 'Doble oportunidad',
  over_under_2_5: 'Más/menos 2.5 goles',
  both_teams_score: 'Ambos marcan',
};

const MARKET_BARS = {
  match_result: { home: 'sky', draw: 'slate', away: 'amber' },
  double_chance: { home_or_draw: 'sky', home_or_away: 'violet', draw_or_away: 'amber' },
  over_under_2_5: { over: 'emerald', under: 'slate' },
  both_teams_score: { yes: 'emerald', no: 'slate' },
};

function FrozenPredictionsPanel({ matchId }) {
  const { phase, data, error, reload } = usePredictionHistory({
    matchId,
    mode: 'backtest',
    modelId: 'poisson-1x2',
    limit: 50,
  });

  const rows = data?.data ?? [];
  // La base real conserva también la versión experimental 0.2.0 (Dixon-Coles
  // descartada): se prefiere la versión activa publicada, 0.1.0.
  const preferred =
    rows.find((row) => row.model.version === '0.1.0')?.model.version ??
    rows[0]?.model.version;
  const visible = rows.filter((row) => row.model.version === preferred);

  const byMarket = new Map();
  for (const row of visible) {
    if (!byMarket.has(row.market)) byMarket.set(row.market, []);
    byMarket.get(row.market).push(row);
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>Predicción congelada (prepartido)</CardTitle>
        {preferred && <Badge variant="neutral">poisson-1x2 v{preferred}</Badge>}
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {phase === 'loading' && (
          <p role="status" className="text-slate-600 dark:text-slate-300">
            Cargando la predicción congelada…
          </p>
        )}

        {phase === 'error' && (
          <div role="alert" className="flex flex-col gap-2">
            <p className="font-medium">No se pudo cargar la predicción congelada</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="self-start rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Reintentar
            </button>
          </div>
        )}

        {phase === 'success' && visible.length === 0 && (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            No se congeló ninguna predicción para este partido (por ejemplo, porque el modelo se
            abstuvo por falta de histórico en el corte).
          </p>
        )}

        {phase === 'success' && visible.length > 0 && (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              {Object.entries(MARKET_TITLES).map(([market, title]) => {
                const marketRows = byMarket.get(market) ?? [];
                if (marketRows.length === 0) return null;
                return (
                  <Section key={market} title={title}>
                    {marketRows.map((row) => (
                      <ProbabilityRow
                        key={row.id}
                        label={SELECTION_LABELS[market]?.[row.selection] ?? row.selection}
                        value={row.probability}
                        tone={MARKET_BARS[market]?.[row.selection] ?? 'sky'}
                      />
                    ))}
                  </Section>
                );
              })}
            </div>

            <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <p>
                Congelada antes del inicio · corte de datos{' '}
                {formatDateTime(visible[0].dataCutoffAt)} · inmutable (no se recalcula con el
                resultado).
              </p>
              <EvaluatedSummary rows={visible} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function EvaluatedSummary({ rows }) {
  const evaluated = rows.filter((row) => row.evaluation && row.evaluation.status === 'evaluated');
  if (evaluated.length === 0) {
    return <p className="mt-1">Todavía sin evaluación (partido aplazado o pendiente).</p>;
  }

  const order = ['home', 'draw', 'away'];
  const matchResult = evaluated
    .filter((row) => row.market === 'match_result')
    .sort((a, b) => order.indexOf(a.selection) - order.indexOf(b.selection));
  const best = matchResult.reduce(
    (acc, row) => (row.probability > (acc?.probability ?? -1) ? row : acc),
    null,
  );
  const outcomeLabel = best
    ? (SELECTION_LABELS.match_result[best.evaluation.outcome] ?? best.evaluation.outcome)
    : '—';

  return (
    <p className="mt-1">
      Resultado observado: <strong>{outcomeLabel}</strong>
      {best ? ` · pronóstico más probable: ${SELECTION_LABELS.match_result[best.selection]}` : ''}
      {` · acierto en la selección más probable: ${
        best?.evaluation.won ? 'sí' : 'no'
      }`}
    </p>
  );
}

function LivePredictionsPanel({ matchId }) {
  const { phase, data, error, reload } = usePredictions(matchId);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>Predicción prepartido</CardTitle>
        {phase === 'success' && data.model && (
          <Badge variant="neutral">
            {data.model.id} v{data.model.version}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {phase === 'loading' && (
          <p role="status" className="text-slate-600 dark:text-slate-300">
            Calculando la predicción…
          </p>
        )}

        {phase === 'error' && (
          <div role="alert" className="flex flex-col gap-2">
            <p className="font-medium">No se pudo calcular la predicción</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
            <button
              type="button"
              onClick={reload}
              className="self-start rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Reintentar
            </button>
          </div>
        )}

        {phase === 'success' && data.available === false && <Abstained reasons={data.reasons} />}

        {phase === 'success' && data.available && (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Section title="1X2">
                <ProbabilityRow label="Local" value={data.markets.matchResult.home} tone="sky" />
                <ProbabilityRow label="Empate" value={data.markets.matchResult.draw} tone="slate" />
                <ProbabilityRow label="Visitante" value={data.markets.matchResult.away} tone="amber" />
              </Section>

              <Section title="Doble oportunidad">
                <ProbabilityRow label="Local o empate" value={data.markets.doubleChance.homeOrDraw} tone="sky" />
                <ProbabilityRow label="Local o visitante" value={data.markets.doubleChance.homeOrAway} tone="violet" />
                <ProbabilityRow label="Empate o visitante" value={data.markets.doubleChance.drawOrAway} tone="amber" />
              </Section>

              <Section title="Más/menos 2.5 goles">
                <ProbabilityRow label="Más de 2.5" value={data.markets.overUnder25.over} tone="emerald" />
                <ProbabilityRow label="Menos de 2.5" value={data.markets.overUnder25.under} tone="slate" />
              </Section>

              <Section title="Ambos marcan">
                <ProbabilityRow label="Sí" value={data.markets.bothTeamsScore.yes} tone="emerald" />
                <ProbabilityRow label="No" value={data.markets.bothTeamsScore.no} tone="slate" />
              </Section>
            </div>

            <Section title="Goles esperados y marcadores probables">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Goles esperados: <strong className="font-mono">{data.expectedGoals.home.toFixed(2)}</strong> local
                · <strong className="font-mono">{data.expectedGoals.away.toFixed(2)}</strong> visitante
              </p>
              <ul className="flex flex-wrap gap-2 text-sm">
                {data.topScores.map((score) => (
                  <li
                    key={`${score.home}-${score.away}`}
                    className="rounded-md border border-slate-200 px-2 py-1 dark:border-slate-700"
                  >
                    <span className="font-mono">
                      {score.home}-{score.away}
                    </span>{' '}
                    <span className="text-slate-500 dark:text-slate-400">{pct(score.probability)}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Línea base (frecuencias históricas)">
              <table className="w-full max-w-sm text-left text-sm">
                <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-1 font-medium">Resultado</th>
                    <th className="py-1 font-medium">Modelo</th>
                    <th className="py-1 font-medium">Base</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1">Local</td>
                    <td className="py-1 font-mono">{pct(data.markets.matchResult.home)}</td>
                    <td className="py-1 font-mono text-slate-500 dark:text-slate-400">
                      {pct(data.baseline.matchResult.home)}
                    </td>
                  </tr>
                  <tr className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1">Empate</td>
                    <td className="py-1 font-mono">{pct(data.markets.matchResult.draw)}</td>
                    <td className="py-1 font-mono text-slate-500 dark:text-slate-400">
                      {pct(data.baseline.matchResult.draw)}
                    </td>
                  </tr>
                  <tr className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1">Visitante</td>
                    <td className="py-1 font-mono">{pct(data.markets.matchResult.away)}</td>
                    <td className="py-1 font-mono text-slate-500 dark:text-slate-400">
                      {pct(data.baseline.matchResult.away)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </Section>

            {data.warnings.length > 0 && (
              <div role="note" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <p className="font-medium">Avisos del modelo</p>
                <ul className="mt-1 list-disc pl-5">
                  {data.warnings.map((warning) => (
                    <li key={warning.code}>{warning.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <p>
                Datos hasta {formatDateTime(data.dataCutoffAt)} · {data.inputs.competitionMatches}{' '}
                partidos finalizados en la competición · cola truncada{' '}
                {(data.distribution.truncationMass * 100).toFixed(3)} %
              </p>
              <p className="mt-1">
                Probabilidades estimadas con incertidumbre; no son certezas ni garantizan resultados.
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

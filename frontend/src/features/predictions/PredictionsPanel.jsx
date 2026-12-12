import { Badge } from '../../components/ui/badge.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.jsx';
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

export function PredictionsPanel({ matchId }) {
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

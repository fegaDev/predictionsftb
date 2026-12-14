import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { useMatchStatistics } from '../../hooks/useMatchStatistics.js';
import { formatDateTime } from '../../lib/format.js';

function pct(value) {
  return value === null || value === undefined ? '—' : `${(value * 100).toFixed(1)} %`;
}

function rate(value) {
  return value === null || value === undefined ? '—' : value.toFixed(2);
}

const RESULT_STYLES = {
  W: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  D: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  L: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
};

function FormBadges({ results }) {
  if (results.length === 0) {
    return <span className="text-sm text-slate-500 dark:text-slate-400">Sin partidos previos</span>;
  }
  return (
    <span className="flex flex-wrap gap-1" aria-label={`Forma reciente: ${results.join(', ')}`}>
      {results.map((result, index) => (
        <span
          key={results[index] + index}
          className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${RESULT_STYLES[result] ?? RESULT_STYLES.D}`}
        >
          {result === 'W' ? 'G' : result === 'D' ? 'E' : 'P'}
        </span>
      ))}
    </span>
  );
}

function TeamForm({ title, form }) {
  const { last5, last10, asHome, asAway } = form;

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <FormBadges results={last5.results} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Últimos 10 (G-E-P)</dt>
          <dd className="font-mono tabular-nums">
            {last10.wins}-{last10.draws}-{last10.losses} · {last10.points} pts
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Goles a favor/en contra</dt>
          <dd className="font-mono tabular-nums">
            {rate(last10.goalsForPerMatch)} / {rate(last10.goalsAgainstPerMatch)} por partido
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Como local</dt>
          <dd className="font-mono tabular-nums">
            {asHome.played} PJ · {rate(asHome.goalsForPerMatch)} a favor
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Como visitante</dt>
          <dd className="font-mono tabular-nums">
            {asAway.played} PJ · {rate(asAway.goalsForPerMatch)} a favor
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Ambos marcan</dt>
          <dd className="font-mono tabular-nums">{pct(last10.bothTeamsScoredRate)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-slate-400">Más de 2.5 goles</dt>
          <dd className="font-mono tabular-nums">{pct(last10.over25Rate)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function MatchStatistics({ matchId, homeTeamName, awayTeamName }) {
  const { phase, data, error, reload } = useMatchStatistics(matchId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Estadísticas previas (forma reciente)</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {phase === 'loading' && (
          <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
            Cargando estadísticas…
          </p>
        )}

        {phase === 'error' && (
          <div role="alert" className="text-sm">
            <p className="font-medium">No se pudieron cargar las estadísticas</p>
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

        {phase === 'success' && (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <TeamForm title={`${homeTeamName} (local)`} form={data.data.homeTeam} />
              <TeamForm title={`${awayTeamName} (visitante)`} form={data.data.awayTeam} />
            </div>

            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Últimos enfrentamientos</h3>
              {data.data.headToHead.length === 0 ? (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Sin enfrentamientos previos en esta competición antes de este partido.
                </p>
              ) : (
                <ul className="mt-2 flex flex-col gap-1 text-sm">
                  {data.data.headToHead.map((match) => (
                    <li key={match.matchId} className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        {formatDateTime(match.kickoffAt)}
                      </span>
                      <span className="font-mono tabular-nums">
                        {match.homeGoals} - {match.awayGoals}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Media de la competición antes de este partido:{' '}
                {rate(data.data.competition.goalsPerMatch)} goles/partido (
                {data.data.competition.matchesPlayed} partidos). {data.data.note}
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

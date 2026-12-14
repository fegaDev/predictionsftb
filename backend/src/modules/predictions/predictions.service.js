import { frequencyBaseline } from './baseline.js';
import { MODEL } from './model.config.js';
import { estimateParameters, predictLambdas } from './parameters.js';
import {
  applyDixonColes,
  applyExponent,
  buildScoreMatrix,
  deriveMarkets,
  topScores,
} from './poisson.js';

function loadCompetitionHistory(db, { competitionId, cutoffIso }) {
  return db
    .prepare(
      `SELECT
         home_team_id AS homeTeamId,
         away_team_id AS awayTeamId,
         home_goals AS homeGoals,
         away_goals AS awayGoals,
         kickoff_at AS kickoffAt
       FROM matches
       WHERE competition_id = @competitionId
         AND status = 'finished'
         AND kickoff_at < @cutoffIso
       ORDER BY kickoff_at ASC`,
    )
    .all({ competitionId, cutoffIso });
}

function countTeamMatches(history, teamId) {
  return history.filter(
    (match) => match.homeTeamId === teamId || match.awayTeamId === teamId,
  ).length;
}

/**
 * Genera la predicción prepartido de un partido concreto.
 *
 * Reglas:
 *  - solo partidos `scheduled` (nunca en juego o finalizados);
 *  - solo datos anteriores al instante de cálculo (`dataCutoffAt`), de modo que
 *    no se filtra información futura;
 *  - si no hay histórico suficiente, se abstiene y explica por qué.
 */
export function getMatchPredictions(
  db,
  match,
  { now = new Date(), requireScheduled = true, includeMatrix = false } = {},
) {
  const generatedAt = now.toISOString();
  const dataCutoffAt = generatedAt;

  const base = {
    model: { id: MODEL.id, version: MODEL.version },
    generatedAt,
    dataCutoffAt,
  };

  if (requireScheduled && match.status !== 'scheduled') {
    return {
      ...base,
      available: false,
      reasons: [
        {
          code: 'MATCH_NOT_UPCOMING',
          message:
            'Solo se generan predicciones prepartido para partidos programados. No se pronostica un partido en juego o finalizado.',
        },
      ],
    };
  }

  const history = loadCompetitionHistory(db, {
    competitionId: match.competition_id,
    cutoffIso: dataCutoffAt,
  });

  const homeTeamMatches = countTeamMatches(history, match.home_team_id);
  const awayTeamMatches = countTeamMatches(history, match.away_team_id);

  const inputs = {
    competitionMatches: history.length,
    homeTeamMatches,
    awayTeamMatches,
  };

  const reasons = [];

  if (history.length < MODEL.minCompetitionMatches) {
    reasons.push({
      code: 'INSUFFICIENT_COMPETITION_HISTORY',
      message: `La competición solo tiene ${history.length} partidos finalizados antes del corte; el mínimo es ${MODEL.minCompetitionMatches}.`,
    });
  }

  if (homeTeamMatches < MODEL.minTeamMatches) {
    reasons.push({
      code: 'INSUFFICIENT_HOME_TEAM_HISTORY',
      message: `El equipo local solo tiene ${homeTeamMatches} partidos finalizados; el mínimo es ${MODEL.minTeamMatches}.`,
    });
  }

  if (awayTeamMatches < MODEL.minTeamMatches) {
    reasons.push({
      code: 'INSUFFICIENT_AWAY_TEAM_HISTORY',
      message: `El equipo visitante solo tiene ${awayTeamMatches} partidos finalizados; el mínimo es ${MODEL.minTeamMatches}.`,
    });
  }

  if (reasons.length > 0) {
    return { ...base, available: false, reasons, inputs };
  }

  const parameters = estimateParameters(history, { shrinkage: MODEL.shrinkageMatches });

  const lambdas = predictLambdas(
    parameters,
    { homeTeamId: match.home_team_id, awayTeamId: match.away_team_id },
    { min: MODEL.minLambda, max: MODEL.maxLambda },
  );

  const distribution = buildScoreMatrix(lambdas.lambdaHome, lambdas.lambdaAway, {
    maxGoals: MODEL.maxGoals,
  });

  // Corrección estructural de Dixon-Coles (dependencia en marcadores bajos)
  // y, después, calibración post-hoc opcional. Ambos están desactivados por
  // defecto: rho = 0 y calibrationExponent = 1.
  const adjustedMatrix = applyDixonColes(distribution.matrix, {
    lambdaHome: lambdas.lambdaHome,
    lambdaAway: lambdas.lambdaAway,
    rho: MODEL.rho,
  });
  const scoreMatrix = applyExponent(adjustedMatrix, MODEL.calibrationExponent);

  const markets = deriveMarkets(scoreMatrix);
  const baseline = frequencyBaseline(history);

  const warnings = [];

  if (distribution.truncationMass > MODEL.truncationWarnThreshold) {
    warnings.push({
      code: 'TRUNCATED_DISTRIBUTION',
      message: `La cola truncada representa ${(distribution.truncationMass * 100).toFixed(2)} % de la probabilidad; se descartó al normalizar.`,
    });
  }

  if (lambdas.clamped) {
    warnings.push({
      code: 'EXPECTED_GOALS_CLAMPED',
      message: 'Los goles esperados se recortaron al rango permitido por el modelo.',
    });
  }

  return {
    ...base,
    available: true,
    inputs: {
      ...inputs,
      homeGoalsMean: parameters.homeMean,
      awayGoalsMean: parameters.awayMean,
    },
    expectedGoals: {
      home: lambdas.lambdaHome,
      away: lambdas.lambdaAway,
    },
    markets,
    baseline,
    topScores: topScores(scoreMatrix, 5),
    distribution: {
      maxGoals: distribution.maxGoals,
      truncationMass: distribution.truncationMass,
      calibrationExponent: MODEL.calibrationExponent,
      rho: MODEL.rho,
    },
    // Solo para validación interna (CLI de calibración); no se expone en la API.
    // Es la matriz base sin calibrar, para poder ajustar el exponente.
    ...(includeMatrix ? { rawScoreMatrix: distribution.matrix } : {}),
    warnings,
  };
}

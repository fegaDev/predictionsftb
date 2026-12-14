import { BASELINE_MODEL } from '../predictions/baseline.js';
import { getModelVersion } from '../models/model-versions.repository.js';

/** Mercados con clases mutuamente excluyentes: sus componentes se suman. */
const MULTICLASS_MARKETS = new Set(['match_result', 'over_under_2_5', 'both_teams_score']);

function mean(values) {
  if (values.length === 0) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function aggregateMarket(market, rows) {
  if (MULTICLASS_MARKETS.has(market)) {
    const groups = new Map();

    for (const row of rows) {
      if (!groups.has(row.match_id)) {
        groups.set(row.match_id, {
          brier: 0,
          logLoss: 0,
          outcome: row.outcome,
          best: null,
        });
      }
      const group = groups.get(row.match_id);
      group.brier += row.brier;
      group.logLoss += row.log_loss;

      if (!group.best || row.probability > group.best.probability) {
        group.best = { selection: row.selection, probability: row.probability };
      }
    }

    let correct = 0;
    for (const group of groups.values()) {
      if (group.best.selection === group.outcome) correct += 1;
    }

    return {
      metric: 'multiclass',
      matches: groups.size,
      selections: rows.length,
      brier: mean([...groups.values()].map((group) => group.brier)),
      logLoss: mean([...groups.values()].map((group) => group.logLoss)),
      accuracy: groups.size === 0 ? null : correct / groups.size,
    };
  }

  // Doble oportunidad: selecciones binarias solapadas → métricas por selección.
  return {
    metric: 'binary-selection',
    matches: new Set(rows.map((row) => row.match_id)).size,
    selections: rows.length,
    brier: mean(rows.map((row) => row.brier)),
    logLoss: mean(rows.map((row) => row.log_loss)),
    accuracy: mean(rows.map((row) => row.won)),
  };
}

function buildCalibration(rows) {
  const bins = Array.from({ length: 10 }, (_, index) => ({
    from: index / 10,
    to: (index + 1) / 10,
    count: 0,
    predictedSum: 0,
    wonSum: 0,
  }));

  for (const row of rows) {
    const index = Math.min(9, Math.floor(row.probability * 10));
    const bin = bins[index];
    bin.count += 1;
    bin.predictedSum += row.probability;
    bin.wonSum += row.won;
  }

  return bins
    .filter((bin) => bin.count > 0)
    .map((bin) => ({
      from: bin.from,
      to: bin.to,
      count: bin.count,
      predicted: bin.predictedSum / bin.count,
      observed: bin.wonSum / bin.count,
    }));
}

/**
 * Comparación con la línea base sobre los mismos partidos evaluados.
 * Solo se incluyen partidos en los que ambos modelos tienen evaluación, para
 * que la comparación no se vea sesgada por tamaños muestrales distintos.
 */
function getBaselineComparison(db, model, evaluatedRows) {
  if (model.modelId === BASELINE_MODEL.id || evaluatedRows.length === 0) {
    return null;
  }

  const matchIds = [...new Set(evaluatedRows.map((row) => row.match_id))];
  const placeholders = matchIds.map(() => '?').join(', ');

  const rows = db
    .prepare(
      `SELECT p.match_id, p.market, p.selection, p.probability,
              e.outcome, e.won, e.brier, e.log_loss
       FROM predictions p
       JOIN prediction_evaluations e ON e.prediction_id = p.id
       JOIN model_versions mv ON mv.id = p.model_version_id
       WHERE mv.model_id = ?
         AND e.status = 'evaluated'
         AND p.match_id IN (${placeholders})`,
    )
    .all(BASELINE_MODEL.id, ...matchIds);

  if (rows.length === 0) return null;

  const byMarket = new Map();
  for (const row of rows) {
    if (!byMarket.has(row.market)) byMarket.set(row.market, []);
    byMarket.get(row.market).push(row);
  }

  const markets = {};
  for (const [marketName, marketRows] of byMarket) {
    markets[marketName] = aggregateMarket(marketName, marketRows);
  }

  return {
    model: { id: BASELINE_MODEL.id, version: BASELINE_MODEL.version },
    markets,
    note: 'Comparación sobre los mismos partidos; la línea base solo cubre 1X2.',
  };
}

/**
 * Rendimiento de una versión de modelo a partir de predicciones congeladas y
 * evaluadas. Solo se usan evaluaciones con `status = 'evaluated'`; los partidos
 * aplazados/cancelados se informan aparte como `void`.
 */
export function getModelPerformance(
  db,
  modelVersionId,
  { market, from, to, competitionId } = {},
) {
  const model = getModelVersion(db, modelVersionId);
  if (!model) return null;

  const conditions = ['p.model_version_id = @modelVersionId'];
  const params = { modelVersionId };

  if (market) {
    conditions.push('p.market = @market');
    params.market = market;
  }
  if (from) {
    conditions.push('m.kickoff_at >= @from');
    params.from = from;
  }
  if (to) {
    conditions.push('m.kickoff_at < @to');
    params.to = to;
  }
  if (competitionId) {
    conditions.push('m.competition_id = @competitionId');
    params.competitionId = competitionId;
  }

  const rows = db
    .prepare(
      `SELECT
         p.match_id,
         p.market,
         p.selection,
         p.probability,
         e.status,
         e.outcome,
         e.won,
         e.brier,
         e.log_loss,
         m.kickoff_at,
         c.id AS competition_id,
         c.name AS competition_name
       FROM predictions p
       JOIN matches m ON m.id = p.match_id
       JOIN competitions c ON c.id = m.competition_id
       JOIN prediction_evaluations e ON e.prediction_id = p.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY m.kickoff_at ASC, p.market ASC, p.selection ASC`,
    )
    .all(params);

  const evaluated = rows.filter((row) => row.status === 'evaluated');
  const voidCount = rows.length - evaluated.length;

  const byMarket = new Map();
  for (const row of evaluated) {
    if (!byMarket.has(row.market)) byMarket.set(row.market, []);
    byMarket.get(row.market).push(row);
  }

  const markets = {};
  for (const [marketName, marketRows] of byMarket) {
    markets[marketName] = aggregateMarket(marketName, marketRows);
  }

  const matchIds = new Set(evaluated.map((row) => row.match_id));

  const finishedConditions = [
    "m.status = 'finished'",
    'm.home_goals IS NOT NULL',
    'm.away_goals IS NOT NULL',
  ];
  const finishedParams = {};
  if (from) {
    finishedConditions.push('m.kickoff_at >= @from');
    finishedParams.from = from;
  }
  if (to) {
    finishedConditions.push('m.kickoff_at < @to');
    finishedParams.to = to;
  }
  if (competitionId) {
    finishedConditions.push('m.competition_id = @competitionId');
    finishedParams.competitionId = competitionId;
  }

  const { total: finishedMatches } = db
    .prepare(
      `SELECT COUNT(*) AS total FROM matches m
       WHERE ${finishedConditions.join(' AND ')}`,
    )
    .get(finishedParams);

  return {
    model,
    sample: {
      selections: evaluated.length,
      matches: matchIds.size,
      void: voidCount,
      from: evaluated.length > 0 ? evaluated[0].kickoff_at : null,
      to: evaluated.length > 0 ? evaluated[evaluated.length - 1].kickoff_at : null,
    },
    coverage: {
      evaluatedMatches: matchIds.size,
      finishedMatches,
      ratio: finishedMatches === 0 ? null : matchIds.size / finishedMatches,
      note:
        'Cobertura = partidos con predicción evaluada / partidos finalizados en el periodo. ' +
        'Un partido sin histórico suficiente se abstiene y baja la cobertura.',
    },
    markets,
    byCompetition: buildCompetitionBreakdown(db, evaluated, { from, to }),
    overall: {
      metric: 'mean-binary-selection',
      brier: mean(evaluated.map((row) => row.brier)),
      logLoss: mean(evaluated.map((row) => row.log_loss)),
      accuracy: mean(evaluated.map((row) => row.won)),
    },
    calibration: buildCalibration(evaluated),
    baselineComparison: getBaselineComparison(db, model, evaluated),
    limitations: [
      'Las métricas corresponden a los partidos, el periodo y la competición filtrados; no se generalizan a otras ligas o temporadas.',
      'Muestras pequeñas: interpretar con cautela y no comparar modelos por una sola métrica.',
      'La precisión (accuracy) no mide calibración ni rentabilidad.',
      'Los partidos aplazados o cancelados se excluyen como void, no como fallos.',
    ],
  };
}

/** Suma el Brier de las tres selecciones de 1X2 por partido. */
function brierByMatch(rows) {
  const map = new Map();
  for (const row of rows) {
    if (row.market !== 'match_result') continue;
    map.set(row.match_id, (map.get(row.match_id) ?? 0) + row.brier);
  }
  return map;
}

function pairedDifference(rowsModel, rowsBaseline) {
  const model = brierByMatch(rowsModel);
  const baseline = brierByMatch(rowsBaseline);
  const shared = [...model.keys()].filter((matchId) => baseline.has(matchId));
  if (shared.length < 2) {
    return { matches: shared.length, brierModel: null, brierBaseline: null, delta: null, se: null, t: null };
  }

  // Positivo = el modelo tiene menos Brier que la línea base (mejor).
  const diffs = shared.map((matchId) => baseline.get(matchId) - model.get(matchId));
  const meanDiff = mean(diffs);
  const variance = mean(diffs.map((value) => (value - meanDiff) ** 2)) * (shared.length / (shared.length - 1));
  const se = Math.sqrt(variance / shared.length);

  return {
    matches: shared.length,
    brierModel: mean(shared.map((matchId) => model.get(matchId))),
    brierBaseline: mean(shared.map((matchId) => baseline.get(matchId))),
    delta: meanDiff,
    se,
    t: se === 0 ? null : meanDiff / se,
  };
}

/**
 * Desglose por competición de las predicciones evaluadas, con la comparación
 * frente a la línea base en 1X2 sobre los mismos partidos de cada liga.
 */
function buildCompetitionBreakdown(db, evaluated, { from, to }) {
  if (evaluated.length === 0) return [];

  const groups = new Map();
  for (const row of evaluated) {
    if (!groups.has(row.competition_id)) {
      groups.set(row.competition_id, {
        competition: { id: row.competition_id, name: row.competition_name },
        rows: [],
      });
    }
    groups.get(row.competition_id).rows.push(row);
  }

  const finishedConditions = [
    "m.status = 'finished'",
    'm.home_goals IS NOT NULL',
    'm.away_goals IS NOT NULL',
  ];
  const finishedParams = {};
  if (from) {
    finishedConditions.push('m.kickoff_at >= @from');
    finishedParams.from = from;
  }
  if (to) {
    finishedConditions.push('m.kickoff_at < @to');
    finishedParams.to = to;
  }

  const finishedByCompetition = new Map(
    db
      .prepare(
        `SELECT m.competition_id AS id, COUNT(*) AS total
         FROM matches m
         WHERE ${finishedConditions.join(' AND ')}
         GROUP BY m.competition_id`,
      )
      .all(finishedParams)
      .map((row) => [row.id, row.total]),
  );

  const matchIds = [...new Set(evaluated.map((row) => row.match_id))];
  const placeholders = matchIds.map(() => '?').join(', ');
  const baselineRows = db
    .prepare(
      `SELECT p.match_id, p.market, p.selection, p.probability,
              e.outcome, e.won, e.brier, e.log_loss, m.competition_id
       FROM predictions p
       JOIN prediction_evaluations e ON e.prediction_id = p.id
       JOIN model_versions mv ON mv.id = p.model_version_id
       JOIN matches m ON m.id = p.match_id
       WHERE mv.model_id = ?
         AND e.status = 'evaluated'
         AND p.match_id IN (${placeholders})`,
    )
    .all(BASELINE_MODEL.id, ...matchIds);

  const baselineByCompetition = new Map();
  for (const row of baselineRows) {
    if (!baselineByCompetition.has(row.competition_id)) {
      baselineByCompetition.set(row.competition_id, []);
    }
    baselineByCompetition.get(row.competition_id).push(row);
  }

  return [...groups.values()]
    .map(({ competition, rows }) => {
      const byMarket = new Map();
      for (const row of rows) {
        if (!byMarket.has(row.market)) byMarket.set(row.market, []);
        byMarket.get(row.market).push(row);
      }
      const markets = {};
      for (const [marketName, marketRows] of byMarket) {
        markets[marketName] = aggregateMarket(marketName, marketRows);
      }

      const evaluatedMatches = new Set(rows.map((row) => row.match_id)).size;
      const finished = finishedByCompetition.get(competition.id) ?? 0;
      const baseRows = baselineByCompetition.get(competition.id) ?? [];

      return {
        competition,
        sample: {
          selections: rows.length,
          matches: evaluatedMatches,
        },
        coverage: {
          evaluatedMatches,
          finishedMatches: finished,
          ratio: finished === 0 ? null : evaluatedMatches / finished,
        },
        overall: {
          brier: mean(rows.map((row) => row.brier)),
          logLoss: mean(rows.map((row) => row.log_loss)),
          accuracy: mean(rows.map((row) => row.won)),
        },
        markets,
        baselineComparison: baseRows.length > 0 ? pairedDifference(rows, baseRows) : null,
      };
    })
    .sort((a, b) => a.competition.name.localeCompare(b.competition.name));
}

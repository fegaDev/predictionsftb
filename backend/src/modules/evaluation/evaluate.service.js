import { observedOutcome, selectionWon } from './outcomes.js';

const PROBABILITY_EPSILON = 1e-15;

/** Probabilidad acotada para que el logaritmo nunca sea infinito. */
export function clampProbability(probability) {
  return Math.min(1 - PROBABILITY_EPSILON, Math.max(PROBABILITY_EPSILON, probability));
}

export function binaryBrier(probability, won) {
  return (probability - won) ** 2;
}

export function binaryLogLoss(probability, won) {
  const p = clampProbability(probability);
  return -(won * Math.log(p) + (1 - won) * Math.log(1 - p));
}

/**
 * Evalúa las predicciones congeladas cuyo partido ya terminó (o quedó
 * aplazado/cancelado). Los aplazados y cancelados se marcan como `void`: no
 * cuentan como acierto ni como error.
 */
export function evaluatePending(db, { now = new Date() } = {}) {
  const rows = db
    .prepare(
      `SELECT
         p.id AS prediction_id,
         p.match_id,
         p.market,
         p.selection,
         p.probability,
         m.status AS match_status,
         m.home_goals,
         m.away_goals
       FROM predictions p
       JOIN matches m ON m.id = p.match_id
       LEFT JOIN prediction_evaluations e ON e.prediction_id = p.id
       WHERE e.id IS NULL
         AND m.status IN ('finished', 'postponed', 'cancelled')
       ORDER BY p.id ASC`,
    )
    .all();

  const insert = db.prepare(`
    INSERT INTO prediction_evaluations (
      prediction_id, match_id, status, outcome, won, brier, log_loss, evaluated_at, note
    ) VALUES (
      @predictionId, @matchId, @status, @outcome, @won, @brier, @logLoss, @evaluatedAt, @note
    )
    ON CONFLICT (prediction_id) DO UPDATE SET
      status = excluded.status,
      outcome = excluded.outcome,
      won = excluded.won,
      brier = excluded.brier,
      log_loss = excluded.log_loss,
      evaluated_at = excluded.evaluated_at,
      note = excluded.note
  `);

  const evaluatedAt = now.toISOString();
  let evaluated = 0;
  let voided = 0;

  db.transaction(() => {
    for (const row of rows) {
      if (row.match_status !== 'finished') {
        insert.run({
          predictionId: row.prediction_id,
          matchId: row.match_id,
          status: 'void',
          outcome: null,
          won: null,
          brier: null,
          logLoss: null,
          evaluatedAt,
          note: `Partido ${row.match_status}: no se cuenta como acierto ni error`,
        });
        voided += 1;
        continue;
      }

      const score = { homeGoals: row.home_goals, awayGoals: row.away_goals };
      const outcome = observedOutcome(row.market, score);
      const won = selectionWon(row.market, row.selection, score);

      if (outcome === null || won === null) {
        insert.run({
          predictionId: row.prediction_id,
          matchId: row.match_id,
          status: 'void',
          outcome: null,
          won: null,
          brier: null,
          logLoss: null,
          evaluatedAt,
          note: `Mercado ${row.market} sin evaluador`,
        });
        voided += 1;
        continue;
      }

      const wonFlag = won ? 1 : 0;

      insert.run({
        predictionId: row.prediction_id,
        matchId: row.match_id,
        status: 'evaluated',
        outcome,
        won: wonFlag,
        brier: binaryBrier(row.probability, wonFlag),
        logLoss: binaryLogLoss(row.probability, wonFlag),
        evaluatedAt,
        note: null,
      });
      evaluated += 1;
    }
  })();

  return { pending: rows.length, evaluated, voided };
}

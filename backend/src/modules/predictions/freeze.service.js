import { BASELINE_MODEL } from './baseline.js';
import { MODEL } from './model.config.js';
import { ensureModelVersion } from '../models/model-versions.repository.js';
import { findMatchById } from '../matches/matches.repository.js';
import { getMatchPredictions } from './predictions.service.js';

const LINE_2_5 = 2.5;

function entriesToRows(market, line, entries) {
  return Object.entries(entries).map(([selection, probability]) => ({
    market,
    selection,
    line,
    probability,
  }));
}

const DOUBLE_CHANCE_SELECTIONS = {
  homeOrDraw: 'home_or_draw',
  homeOrAway: 'home_or_away',
  drawOrAway: 'draw_or_away',
};

/**
 * Aplana una predicción del servicio en filas (mercado, selección, probabilidad),
 * incluyendo la línea base de frecuencias como modelo independiente.
 */
export function flattenPrediction(result) {
  const rows = [];

  if (result.available) {
    rows.push(
      ...entriesToRows('match_result', null, result.markets.matchResult).map((row) => ({
        ...row,
        modelId: MODEL.id,
        version: MODEL.version,
        config: MODEL,
      })),
    );

    rows.push(
      ...entriesToRows('double_chance', null, result.markets.doubleChance).map((row) => ({
        ...row,
        selection: DOUBLE_CHANCE_SELECTIONS[row.selection] ?? row.selection,
        modelId: MODEL.id,
        version: MODEL.version,
        config: MODEL,
      })),
    );

    rows.push(
      ...entriesToRows('over_under_2_5', LINE_2_5, result.markets.overUnder25).map((row) => ({
        ...row,
        modelId: MODEL.id,
        version: MODEL.version,
        config: MODEL,
      })),
    );

    rows.push(
      ...entriesToRows('both_teams_score', null, result.markets.bothTeamsScore).map((row) => ({
        ...row,
        modelId: MODEL.id,
        version: MODEL.version,
        config: MODEL,
      })),
    );
  }

  // La línea base se congela aunque el modelo Poisson se haya abstenido, para
  // poder comparar ambos en los mismos partidos.
  const baseline = result.baseline;
  if (baseline?.matchResult) {
    rows.push(
      ...entriesToRows('match_result', null, baseline.matchResult).map((row) => ({
        ...row,
        modelId: BASELINE_MODEL.id,
        version: BASELINE_MODEL.version,
        config: BASELINE_MODEL.config,
      })),
    );
  }

  return rows;
}

/**
 * Congela las probabilidades. Las filas ya existentes no se tocan
 * (`ON CONFLICT DO NOTHING`); además, los triggers de la base de datos impiden
 * cualquier UPDATE o DELETE posterior.
 */
export function freezePrediction(db, { matchId, result, mode, createdAt = new Date() }) {
  const rows = flattenPrediction(result);
  if (rows.length === 0) return 0;

  const versionIds = new Map();
  for (const row of rows) {
    const key = `${row.modelId}@${row.version}`;
    if (!versionIds.has(key)) {
      versionIds.set(
        key,
        ensureModelVersion(db, {
          modelId: row.modelId,
          version: row.version,
          config: row.config,
          now: createdAt,
        }),
      );
    }
  }

  const insert = db.prepare(`
    INSERT INTO predictions (
      model_version_id, match_id, mode, market, selection, line, probability,
      generated_at, data_cutoff_at, inputs_json, created_at
    ) VALUES (
      @modelVersionId, @matchId, @mode, @market, @selection, @line, @probability,
      @generatedAt, @dataCutoffAt, @inputsJson, @createdAt
    )
    ON CONFLICT DO NOTHING
  `);

  const inputsJson = JSON.stringify(result.inputs ?? {});
  let inserted = 0;

  db.transaction(() => {
    for (const row of rows) {
      const modelVersionId = versionIds.get(`${row.modelId}@${row.version}`);
      const info = insert.run({
        modelVersionId,
        matchId,
        mode,
        market: row.market,
        selection: row.selection,
        line: row.line,
        probability: row.probability,
        generatedAt: result.generatedAt,
        dataCutoffAt: result.dataCutoffAt,
        inputsJson,
        createdAt: createdAt.toISOString(),
      });
      inserted += info.changes;
    }
  })();

  return inserted;
}

/** Congela predicciones "en vivo" para todos los partidos programados. */
export function freezeUpcomingMatches(db, { now = new Date() } = {}) {
  const matches = db
    .prepare("SELECT id FROM matches WHERE status = 'scheduled' ORDER BY kickoff_at ASC")
    .all();

  let inserted = 0;
  let skipped = 0;

  for (const { id } of matches) {
    const match = findMatchById(db, id);
    const result = getMatchPredictions(db, match, { now });

    if (!result.available) {
      skipped += 1;
      continue;
    }

    inserted += freezePrediction(db, { matchId: id, result, mode: 'live', createdAt: now });
  }

  return { matches: matches.length, inserted, skipped };
}

/**
 * Congela predicciones retrospectivas walk-forward: para cada partido ya
 * finalizado se calcula con fecha de corte = hora de inicio del partido, de modo
 * que solo se usan datos anteriores a ese instante. No se inventan predicciones
 * para partidos posteriores a `now`.
 */
export function backfillBacktest(db, { now = new Date() } = {}) {
  const matches = db
    .prepare(
      `SELECT id, kickoff_at
       FROM matches
       WHERE status = 'finished' AND home_goals IS NOT NULL AND away_goals IS NOT NULL
       ORDER BY kickoff_at ASC, id ASC`,
    )
    .all();

  let inserted = 0;
  let skipped = 0;

  // Refresco incremental: si esta versión del modelo ya tiene predicciones
  // congeladas para un partido, no se recalcula (las filas son inmutables y
  // el INSERT sería un no-op igualmente). Esto hace viable correr el backtest
  // tras cada ingesta sin rehacer miles de partidos ya congelados.
  const alreadyFrozen = new Set(
    db
      .prepare(
        `SELECT DISTINCT p.match_id AS matchId
         FROM predictions p
         JOIN model_versions mv ON mv.id = p.model_version_id
         WHERE p.mode = 'backtest' AND mv.model_id = ? AND mv.version = ?`,
      )
      .all(MODEL.id, MODEL.version)
      .map((row) => row.matchId),
  );

  for (const row of matches) {
    if (alreadyFrozen.has(row.id)) {
      skipped += 1;
      continue;
    }

    const cutoff = new Date(row.kickoff_at);
    if (cutoff.getTime() > now.getTime()) {
      skipped += 1;
      continue;
    }

    const match = findMatchById(db, row.id);
    const result = getMatchPredictions(db, match, { now: cutoff, requireScheduled: false });

    if (!result.available) {
      skipped += 1;
      continue;
    }

    inserted += freezePrediction(db, {
      matchId: row.id,
      result,
      mode: 'backtest',
      createdAt: now,
    });
  }

  return { matches: matches.length, inserted, skipped };
}

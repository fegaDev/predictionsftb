import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/database/migrate.js';
import { evaluatePending } from '../src/modules/evaluation/evaluate.service.js';
import { getModelPerformance } from '../src/modules/evaluation/performance.service.js';

const NOW = new Date('2026-12-12T01:00:00Z');
const CREATED = '2026-12-12T00:00:00.000Z';

function setup() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);

  const competitionId = db
    .prepare("INSERT INTO competitions (name, source, external_ref, created_at) VALUES ('Liga Test', 'test', 'comp', ?)")
    .run(CREATED).lastInsertRowid;
  const homeId = db
    .prepare("INSERT INTO teams (name, source, external_ref, created_at) VALUES ('Local', 'test', 'home', ?)")
    .run(CREATED).lastInsertRowid;
  const awayId = db
    .prepare("INSERT INTO teams (name, source, external_ref, created_at) VALUES ('Visitante', 'test', 'away', ?)")
    .run(CREATED).lastInsertRowid;

  const insertMatch = db.prepare(
    `INSERT INTO matches (competition_id, season, home_team_id, away_team_id, kickoff_at, status, home_goals, away_goals, source, external_ref, captured_at, updated_at)
     VALUES (?, '2026', ?, ?, ?, ?, ?, ?, 'test', ?, ?, ?)`,
  );

  const finishedId = insertMatch.run(
    competitionId, homeId, awayId, '2026-12-01T15:00:00Z', 'finished', 2, 1, 'finished', CREATED, CREATED,
  ).lastInsertRowid;

  const postponedId = insertMatch.run(
    competitionId, homeId, awayId, '2026-12-02T15:00:00Z', 'postponed', null, null, 'postponed', CREATED, CREATED,
  ).lastInsertRowid;

  const modelVersionId = db
    .prepare("INSERT INTO model_versions (model_id, version, config_json, created_at) VALUES ('test', '1', '{}', ?)")
    .run(CREATED).lastInsertRowid;

  const insertPrediction = db.prepare(
    `INSERT INTO predictions (model_version_id, match_id, mode, market, selection, line, probability, generated_at, data_cutoff_at, inputs_json, created_at)
     VALUES (?, ?, 'live', ?, ?, ?, ?, ?, ?, '{}', ?)`,
  );

  const rows = [
    ['match_result', 'home', null, 0.6],
    ['match_result', 'draw', null, 0.2],
    ['match_result', 'away', null, 0.2],
    ['over_under_2_5', 'over', 2.5, 0.7],
    ['over_under_2_5', 'under', 2.5, 0.3],
    ['both_teams_score', 'yes', null, 0.5],
    ['both_teams_score', 'no', null, 0.5],
    ['double_chance', 'home_or_draw', null, 0.8],
    ['double_chance', 'home_or_away', null, 0.8],
    ['double_chance', 'draw_or_away', null, 0.2],
  ];

  for (const [market, selection, line, probability] of rows) {
    insertPrediction.run(
      modelVersionId, finishedId, market, selection, line, probability, CREATED, CREATED, CREATED,
    );
  }

  insertPrediction.run(
    modelVersionId, postponedId, 'match_result', 'home', null, 0.5, CREATED, CREATED, CREATED,
  );

  return { db, modelVersionId, finishedId, postponedId };
}

describe('evaluación', () => {
  it('calcula Brier y log loss por selección', () => {
    const { db, finishedId } = setup();

    const result = evaluatePending(db, { now: NOW });
    expect(result).toMatchObject({ pending: 11, evaluated: 10, voided: 1 });

    const home = db
      .prepare(
        `SELECT e.won, e.brier, e.log_loss, e.outcome, e.status
         FROM prediction_evaluations e
         JOIN predictions p ON p.id = e.prediction_id
         WHERE e.match_id = ? AND p.market = 'match_result' AND p.selection = 'home'`,
      )
      .get(finishedId);

    expect(home).toMatchObject({ won: 1, outcome: 'home', status: 'evaluated' });
    expect(home.brier).toBeCloseTo(0.16, 12);
    expect(home.log_loss).toBeCloseTo(-Math.log(0.6), 12);

    db.close();
  });

  it('marca como void los partidos aplazados sin métricas', () => {
    const { db, postponedId } = setup();
    evaluatePending(db, { now: NOW });

    const evaluation = db
      .prepare('SELECT status, outcome, won, brier, log_loss FROM prediction_evaluations WHERE match_id = ?')
      .get(postponedId);

    expect(evaluation).toEqual({
      status: 'void',
      outcome: null,
      won: null,
      brier: null,
      log_loss: null,
    });

    db.close();
  });

  it('es idempotente y solo evalúa una vez', () => {
    const { db } = setup();
    evaluatePending(db, { now: NOW });

    const second = evaluatePending(db, { now: NOW });
    expect(second.pending).toBe(0);

    db.close();
  });

  it('agrega métricas multiclase y binarias correctamente', () => {
    const { db, modelVersionId } = setup();
    evaluatePending(db, { now: NOW });

    const performance = getModelPerformance(db, modelVersionId);

    expect(performance.sample).toMatchObject({ matches: 1, selections: 10, void: 1 });

    const matchResult = performance.markets.match_result;
    expect(matchResult.metric).toBe('multiclass');
    expect(matchResult.brier).toBeCloseTo(0.16 + 0.04 + 0.04, 12);
    expect(matchResult.logLoss).toBeCloseTo(-Math.log(0.6) - 2 * Math.log(0.8), 12);
    expect(matchResult.accuracy).toBe(1);

    const overUnder = performance.markets.over_under_2_5;
    expect(overUnder.brier).toBeCloseTo(0.09 + 0.09, 12);
    expect(overUnder.logLoss).toBeCloseTo(-2 * Math.log(0.7), 12);

    const doubleChance = performance.markets.double_chance;
    expect(doubleChance.metric).toBe('binary-selection');
    expect(doubleChance.brier).toBeCloseTo((0.04 + 0.04 + 0.04) / 3, 12);
    expect(doubleChance.accuracy).toBeCloseTo(2 / 3, 12);

    expect(performance.calibration.length).toBeGreaterThan(0);

    db.close();
  });
});

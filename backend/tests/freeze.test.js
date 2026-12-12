import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/database/migrate.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';
import { backfillBacktest, freezeUpcomingMatches } from '../src/modules/predictions/freeze.service.js';
import { syntheticProvider } from '../src/providers/synthetic/synthetic-provider.js';

const NOW = new Date('2026-12-12T17:00:00Z');

let db;

beforeEach(async () => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  await ingestProvider(db, syntheticProvider);
});

afterEach(() => {
  db.close();
});

describe('congelación de predicciones', () => {
  it('congela y no duplica al repetir', () => {
    const first = freezeUpcomingMatches(db, { now: NOW });
    expect(first.inserted).toBeGreaterThan(0);

    const total = db.prepare('SELECT COUNT(*) AS n FROM predictions').get().n;
    expect(total).toBe(first.inserted);

    const second = freezeUpcomingMatches(db, { now: NOW });
    expect(second.inserted).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM predictions').get().n).toBe(total);
  });

  it('registra las versiones de modelo usadas', () => {
    freezeUpcomingMatches(db, { now: NOW });

    const models = db
      .prepare('SELECT model_id FROM model_versions ORDER BY model_id')
      .all()
      .map((row) => row.model_id);

    expect(models).toContain('poisson-1x2');
    expect(models).toContain('baseline-frequencies');
  });

  it('impide modificar o borrar predicciones congeladas', () => {
    freezeUpcomingMatches(db, { now: NOW });

    expect(() =>
      db.prepare('UPDATE predictions SET probability = 0.99').run(),
    ).toThrow(/inmutables/i);

    expect(() => db.prepare('DELETE FROM predictions').run()).toThrow(/inmutables/i);
  });

  it('el backtest usa como corte la hora de inicio del partido', () => {
    const result = backfillBacktest(db, { now: NOW });
    expect(result.inserted).toBeGreaterThan(0);

    const mismatches = db
      .prepare(
        `SELECT COUNT(*) AS n
         FROM predictions p
         JOIN matches m ON m.id = p.match_id
         WHERE p.mode = 'backtest' AND p.data_cutoff_at <> m.kickoff_at`,
      )
      .get().n;

    expect(mismatches).toBe(0);

    const scheduled = db
      .prepare(
        `SELECT COUNT(*) AS n
         FROM predictions p
         JOIN matches m ON m.id = p.match_id
         WHERE p.mode = 'backtest' AND m.status <> 'finished'`,
      )
      .get().n;
    expect(scheduled).toBe(0);

    const again = backfillBacktest(db, { now: NOW });
    expect(again.inserted).toBe(0);
  });

  it('no congela backtest para partidos posteriores al instante actual', () => {
    const early = new Date('2026-12-01T00:00:00Z');
    const result = backfillBacktest(db, { now: early });

    const later = db
      .prepare(
        `SELECT COUNT(*) AS n
         FROM predictions p
         JOIN matches m ON m.id = p.match_id
         WHERE p.mode = 'backtest' AND m.kickoff_at > ?`,
      )
      .get(early.toISOString()).n;

    expect(result.inserted).toBeGreaterThan(0);
    expect(later).toBe(0);
  });
});

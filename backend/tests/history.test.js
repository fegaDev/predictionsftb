import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';
import { evaluatePending } from '../src/modules/evaluation/evaluate.service.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';
import { backfillBacktest, freezeUpcomingMatches } from '../src/modules/predictions/freeze.service.js';
import { syntheticProvider } from '../src/providers/synthetic/synthetic-provider.js';

const NOW = new Date('2026-12-12T17:00:00Z');

let db;
let app;

beforeAll(async () => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  await ingestProvider(db, syntheticProvider);
  backfillBacktest(db, { now: NOW });
  freezeUpcomingMatches(db, { now: NOW });
  evaluatePending(db, { now: NOW });
  app = createApp({ db, version: '0.1.0', corsOrigin: '*', clock: () => NOW });
});

afterAll(() => {
  db.close();
});

describe('GET /api/predictions/history', () => {
  it('devuelve el historial paginado e incluye la evaluación', async () => {
    const res = await request(app).get('/api/predictions/history?mode=backtest&limit=5');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.meta).toMatchObject({ limit: 5, offset: 0 });
    expect(res.body.meta.total).toBeGreaterThan(5);

    for (const row of res.body.data) {
      expect(row.model.id).toBeTruthy();
      expect(row.dataCutoffAt).toBeTypeOf('string');
      expect(row.match.id).toBeTypeOf('number');
      expect(row.competition.id).toBeTypeOf('number');
      expect(row.competition.name).toBeTypeOf('string');
      expect(row.probability).toBeGreaterThanOrEqual(0);
      expect(row.probability).toBeLessThanOrEqual(1);
    }

    expect(res.body.data.some((row) => row.evaluation !== null)).toBe(true);
  });

  it('filtra por mercado, modo y modelo', async () => {
    const res = await request(app).get(
      '/api/predictions/history?market=match_result&mode=backtest&modelId=poisson-1x2',
    );

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(
      res.body.data.every(
        (row) =>
          row.market === 'match_result' &&
          row.mode === 'backtest' &&
          row.model.id === 'poisson-1x2',
      ),
    ).toBe(true);
  });

  it('filtra por partido', async () => {
    const anyMatch = db
      .prepare('SELECT match_id FROM predictions LIMIT 1')
      .get();

    const res = await request(app).get(
      `/api/predictions/history?matchId=${anyMatch.match_id}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every((row) => row.match.id === anyMatch.match_id)).toBe(true);
  });

  it('filtra por versión de modelo y competición', async () => {
    const version = db
      .prepare("SELECT id FROM model_versions WHERE model_id = 'poisson-1x2' LIMIT 1")
      .get();
    const competition = db.prepare('SELECT id FROM competitions LIMIT 1').get();

    const res = await request(app).get(
      `/api/predictions/history?modelVersionId=${version.id}&competitionId=${competition.id}&limit=10`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(
      res.body.data.every(
        (row) =>
          row.model.versionId === version.id && row.competition.id === competition.id,
      ),
    ).toBe(true);
  });

  it('no permite modificar una predicción congelada', () => {
    const stored = db
      .prepare('SELECT id, probability FROM predictions ORDER BY id LIMIT 1')
      .get();

    expect(() =>
      db.prepare('UPDATE predictions SET probability = 0.001 WHERE id = ?').run(stored.id),
    ).toThrow(/inmutables/i);
  });

  it('devuelve 400 con un mercado desconocido', async () => {
    const res = await request(app).get('/api/predictions/history?market=inventado');

    expect(res.status).toBe(400);
  });
});

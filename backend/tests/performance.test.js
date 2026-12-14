import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';
import { evaluatePending } from '../src/modules/evaluation/evaluate.service.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';
import { backfillBacktest } from '../src/modules/predictions/freeze.service.js';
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
  evaluatePending(db, { now: NOW });
  app = createApp({ db, version: '0.1.0', corsOrigin: '*', clock: () => NOW });
});

afterAll(() => {
  db.close();
});

describe('GET /api/models', () => {
  it('lista las versiones de modelo registradas', async () => {
    const res = await request(app).get('/api/models');

    expect(res.status).toBe(200);
    const modelIds = res.body.data.map((model) => model.modelId);
    expect(modelIds).toContain('poisson-1x2');
    expect(modelIds).toContain('baseline-frequencies');
  });
});

describe('GET /api/models/:id/performance', () => {
  async function modelIds() {
    const res = await request(app).get('/api/models');
    return res.body.data;
  }

  it('devuelve métricas por mercado del modelo Poisson', async () => {
    const models = await modelIds();
    const poisson = models.find((model) => model.modelId === 'poisson-1x2');

    const res = await request(app).get(`/api/models/${poisson.id}/performance`);

    expect(res.status).toBe(200);
    const { sample, markets, calibration, overall } = res.body.data;

    expect(sample.selections).toBeGreaterThan(0);
    expect(sample.matches).toBeGreaterThan(0);
    expect(sample.from).toBeTypeOf('string');
    expect(sample.to).toBeTypeOf('string');

    expect(Object.keys(markets).sort()).toEqual([
      'both_teams_score',
      'double_chance',
      'match_result',
      'over_under_2_5',
    ]);

    for (const market of Object.values(markets)) {
      expect(market.brier).toBeGreaterThanOrEqual(0);
      expect(market.logLoss).toBeGreaterThanOrEqual(0);
      expect(market.accuracy).toBeGreaterThanOrEqual(0);
      expect(market.accuracy).toBeLessThanOrEqual(1);
    }

    expect(calibration.length).toBeGreaterThan(0);
    expect(overall.brier).toBeGreaterThanOrEqual(0);
    expect(res.body.data.coverage.finishedMatches).toBeGreaterThanOrEqual(
      res.body.data.coverage.evaluatedMatches,
    );
    expect(res.body.data.coverage.ratio).toBeGreaterThan(0);
    expect(res.body.data.coverage.ratio).toBeLessThanOrEqual(1);
    expect(res.body.data.baselineComparison).not.toBeNull();
    expect(res.body.data.baselineComparison.model.id).toBe('baseline-frequencies');
    expect(res.body.data.baselineComparison.markets.match_result).toBeDefined();
    expect(res.body.data.byCompetition.length).toBeGreaterThan(0);
    for (const entry of res.body.data.byCompetition) {
      expect(entry.competition.id).toBeTypeOf('number');
      expect(entry.competition.name).toBeTypeOf('string');
      expect(entry.sample.matches).toBeGreaterThan(0);
      expect(entry.markets.match_result).toBeDefined();
      expect(entry.baselineComparison).not.toBeNull();
    }
  });

  it('filtra por competición y desglosa por liga', async () => {
    const models = await modelIds();
    const poisson = models.find((model) => model.modelId === 'poisson-1x2');
    const competition = db.prepare('SELECT id FROM competitions LIMIT 1').get();

    const res = await request(app).get(
      `/api/models/${poisson.id}/performance?competitionId=${competition.id}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data.byCompetition).toHaveLength(1);
    expect(res.body.data.byCompetition[0].competition.id).toBe(competition.id);
    expect(res.body.data.coverage.finishedMatches).toBeGreaterThanOrEqual(
      res.body.data.coverage.evaluatedMatches,
    );
  });

  it('incluye la línea base para comparar', async () => {
    const models = await modelIds();
    const baseline = models.find((model) => model.modelId === 'baseline-frequencies');

    const res = await request(app).get(`/api/models/${baseline.id}/performance`);

    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data.markets)).toEqual(['match_result']);
    expect(res.body.data.sample.matches).toBeGreaterThan(0);
    expect(res.body.data.baselineComparison).toBeNull();
  });

  it('filtra por mercado', async () => {
    const models = await modelIds();
    const poisson = models.find((model) => model.modelId === 'poisson-1x2');

    const res = await request(app).get(
      `/api/models/${poisson.id}/performance?market=over_under_2_5`,
    );

    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data.markets)).toEqual(['over_under_2_5']);
  });

  it('devuelve 404 para una versión inexistente', async () => {
    const res = await request(app).get('/api/models/999999/performance');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MODEL_NOT_FOUND');
  });
});

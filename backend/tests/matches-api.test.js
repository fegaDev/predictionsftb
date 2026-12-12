import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';
import { syntheticProvider } from '../src/providers/synthetic/synthetic-provider.js';

let db;
let app;

beforeAll(async () => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  await ingestProvider(db, syntheticProvider);
  app = createApp({ db, version: '0.1.0', corsOrigin: '*', timeZone: 'America/Lima' });
});

afterAll(() => {
  db.close();
});

describe('GET /api/competitions', () => {
  it('lista las competiciones ordenadas por nombre', async () => {
    const res = await request(app).get('/api/competitions');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({
      name: 'Copa Sintética',
      country: 'Perú',
      source: 'synthetic',
    });
  });
});

describe('GET /api/matches', () => {
  it('devuelve los partidos del día local en America/Lima', async () => {
    const res = await request(app).get('/api/matches?date=2026-12-12');

    expect(res.status).toBe(200);
    expect(res.body.meta).toMatchObject({
      total: 5,
      timeZone: 'America/Lima',
      localDate: '2026-12-12',
    });

    const kickoffs = res.body.data.map((match) => match.kickoffAt);
    expect(kickoffs).toEqual([...kickoffs].sort());

    const ids = res.body.data.map((match) => match.id);
    expect(ids).toHaveLength(5);
  });

  it('filtra por competición', async () => {
    const competitions = await request(app).get('/api/competitions');
    const copa = competitions.body.data.find((item) => item.name === 'Copa Sintética');

    const res = await request(app).get(
      `/api/matches?date=2026-12-12&competitionId=${copa.id}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.every((match) => match.competition.name === 'Copa Sintética')).toBe(true);

    const statuses = res.body.data.map((match) => match.status).sort();
    expect(statuses).toEqual(['finished', 'live']);
  });

  it('filtra por estado', async () => {
    const res = await request(app).get('/api/matches?status=postponed');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].status).toBe('postponed');
    expect(res.body.data[0].score).toEqual({ home: null, away: null });
  });

  it('pagina los resultados', async () => {
    const res = await request(app).get('/api/matches?limit=3&offset=0');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.meta).toMatchObject({ limit: 3, offset: 0, total: 58 });
  });

  it('rechaza parámetros inválidos con 400', async () => {
    const badDate = await request(app).get('/api/matches?date=2026-02-31');
    expect(badDate.status).toBe(400);
    expect(badDate.body.error.code).toBe('INVALID_INPUT');

    const badStatus = await request(app).get('/api/matches?status=inventado');
    expect(badStatus.status).toBe(400);

    const badLimit = await request(app).get('/api/matches?limit=500');
    expect(badLimit.status).toBe(400);
  });
});

describe('GET /api/matches/:id', () => {
  it('devuelve el detalle de un partido', async () => {
    const list = await request(app).get('/api/matches?status=finished');
    const { id } = list.body.data[0];

    const res = await request(app).get(`/api/matches/${id}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id,
      status: 'finished',
      source: 'synthetic',
    });
    expect(res.body.data.homeTeam.name).toBeTypeOf('string');
    expect(res.body.data.capturedAt).toBeTypeOf('string');
  });

  it('devuelve 404 si el partido no existe', async () => {
    const res = await request(app).get('/api/matches/99999');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MATCH_NOT_FOUND');
  });

  it('devuelve 400 si el id no es un entero positivo', async () => {
    const res = await request(app).get('/api/matches/abc');

    expect(res.status).toBe(400);
  });
});

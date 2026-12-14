import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';
import { findMatchById } from '../src/modules/matches/matches.repository.js';
import { getMatchPredictions } from '../src/modules/predictions/predictions.service.js';
import { syntheticProvider } from '../src/providers/synthetic/synthetic-provider.js';

const CUTOFF = new Date('2026-12-12T17:00:00Z');
const CUTOFF_ISO = CUTOFF.toISOString();

let db;
let app;

function matchByExternalRef(database, ref) {
  const row = database.prepare('SELECT id FROM matches WHERE external_ref = ?').get(ref);
  return findMatchById(database, row.id);
}

beforeAll(async () => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  await ingestProvider(db, syntheticProvider);
  app = createApp({ db, version: '0.1.0', corsOrigin: '*', clock: () => CUTOFF });
});

afterAll(() => {
  db.close();
});

describe('servicio de predicciones', () => {
  it('genera probabilidades coherentes para un partido programado', () => {
    const match = matchByExternalRef(db, 'syn-match-03');
    const result = getMatchPredictions(db, match, { now: CUTOFF });

    expect(result.available).toBe(true);
    expect(result.model).toEqual({ id: 'poisson-1x2', version: '0.1.0' });
    expect(result.generatedAt).toBe(CUTOFF_ISO);
    expect(result.dataCutoffAt).toBe(CUTOFF_ISO);
    expect(result.inputs.competitionMatches).toBeGreaterThanOrEqual(20);
    expect(result.inputs.homeTeamMatches).toBeGreaterThanOrEqual(4);
    expect(result.inputs.awayTeamMatches).toBeGreaterThanOrEqual(4);

    const { home, draw, away } = result.markets.matchResult;
    expect(home + draw + away).toBeCloseTo(1, 9);
    expect(result.markets.overUnder25.over + result.markets.overUnder25.under).toBeCloseTo(1, 9);
    expect(result.markets.bothTeamsScore.yes + result.markets.bothTeamsScore.no).toBeCloseTo(1, 9);
    expect(result.markets.doubleChance.homeOrDraw).toBeCloseTo(home + draw, 9);

    expect(result.expectedGoals.home).toBeGreaterThan(0);
    expect(result.expectedGoals.away).toBeGreaterThan(0);
    expect(result.topScores).toHaveLength(5);
    expect(result.distribution.truncationMass).toBeLessThan(0.01);
  });

  it('se abstiene si el partido ya no está programado', () => {
    const finished = matchByExternalRef(db, 'syn-match-01');
    const result = getMatchPredictions(db, finished, { now: CUTOFF });

    expect(result.available).toBe(false);
    expect(result.reasons.map((reason) => reason.code)).toContain('MATCH_NOT_UPCOMING');
  });

  it('no usa partidos con fecha posterior al corte', () => {
    const match = matchByExternalRef(db, 'syn-match-03');
    const before = getMatchPredictions(db, match, { now: CUTOFF });

    const competition = db
      .prepare("SELECT id FROM competitions WHERE external_ref = 'syn-comp-1'")
      .get();
    const beta = db.prepare("SELECT id FROM teams WHERE external_ref = 'syn-team-2'").get();
    const gamma = db.prepare("SELECT id FROM teams WHERE external_ref = 'syn-team-3'").get();

    // Partido "futuro" ya finalizado con un resultado extremo: no debe influir.
    db.prepare(
      `INSERT INTO matches (
         competition_id, season, home_team_id, away_team_id, kickoff_at, status,
         home_goals, away_goals, source, external_ref, captured_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'finished', 9, 0, 'synthetic', 'future-match', ?, ?)`,
    ).run(
      competition.id,
      '2026',
      beta.id,
      gamma.id,
      '2026-12-12T18:00:00Z',
      CUTOFF_ISO,
      CUTOFF_ISO,
    );

    const after = getMatchPredictions(db, match, { now: CUTOFF });

    expect(after.inputs.competitionMatches).toBe(before.inputs.competitionMatches);
    expect(after.markets).toEqual(before.markets);
    expect(after.expectedGoals).toEqual(before.expectedGoals);
  });

  it('se abstiene y explica por qué con histórico insuficiente', () => {
    const fresh = new Database(':memory:');
    fresh.pragma('foreign_keys = ON');
    runMigrations(fresh);

    const now = '2026-12-01T00:00:00.000Z';
    const competitionId = fresh
      .prepare("INSERT INTO competitions (name, source, external_ref, created_at) VALUES ('Liga Test', 'test', 'comp-test', ?)")
      .run(now).lastInsertRowid;
    const homeId = fresh
      .prepare("INSERT INTO teams (name, source, external_ref, created_at) VALUES ('Local', 'test', 'team-a', ?)")
      .run(now).lastInsertRowid;
    const awayId = fresh
      .prepare("INSERT INTO teams (name, source, external_ref, created_at) VALUES ('Visitante', 'test', 'team-b', ?)")
      .run(now).lastInsertRowid;

    fresh
      .prepare(
        `INSERT INTO matches (competition_id, season, home_team_id, away_team_id, kickoff_at, status, home_goals, away_goals, source, external_ref, captured_at, updated_at)
         VALUES (?, '2026', ?, ?, '2026-11-01T15:00:00Z', 'finished', 1, 0, 'test', 'done-1', ?, ?)`,
      )
      .run(competitionId, homeId, awayId, now, now);

    const scheduledId = fresh
      .prepare(
        `INSERT INTO matches (competition_id, season, home_team_id, away_team_id, kickoff_at, status, home_goals, away_goals, source, external_ref, captured_at, updated_at)
         VALUES (?, '2026', ?, ?, '2026-12-20T15:00:00Z', 'scheduled', NULL, NULL, 'test', 'next-1', ?, ?)`,
      )
      .run(competitionId, awayId, homeId, now, now).lastInsertRowid;

    const match = findMatchById(fresh, scheduledId);
    const result = getMatchPredictions(fresh, match, { now: CUTOFF });

    expect(result.available).toBe(false);
    const codes = result.reasons.map((reason) => reason.code);
    expect(codes).toContain('INSUFFICIENT_COMPETITION_HISTORY');
    expect(codes).toContain('INSUFFICIENT_HOME_TEAM_HISTORY');
    expect(codes).toContain('INSUFFICIENT_AWAY_TEAM_HISTORY');

    fresh.close();
  });
});

describe('GET /api/matches/:id/predictions', () => {
  it('devuelve la predicción con metadatos', async () => {
    const match = matchByExternalRef(db, 'syn-match-03');

    const res = await request(app).get(`/api/matches/${match.id}/predictions`);

    expect(res.status).toBe(200);
    expect(res.body.data.available).toBe(true);
    expect(res.body.data.dataCutoffAt).toBe(CUTOFF_ISO);
    expect(res.body.data.markets.matchResult).toHaveProperty('home');
  });

  it('devuelve 404 si el partido no existe', async () => {
    const res = await request(app).get('/api/matches/999999/predictions');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MATCH_NOT_FOUND');
  });

  it('devuelve 400 si el id no es válido', async () => {
    const res = await request(app).get('/api/matches/abc/predictions');

    expect(res.status).toBe(400);
  });
});

describe('GET /api/predictions/upcoming', () => {
  it('devuelve solo partidos programados con su predicción', async () => {
    const res = await request(app).get('/api/predictions/upcoming');

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.meta.generatedAt).toBe(CUTOFF_ISO);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(res.body.data.length);

    for (const entry of res.body.data) {
      expect(entry.match.status).toBe('scheduled');
      expect(entry.match.homeTeam.name).toBeTypeOf('string');
      expect(entry.prediction.model).toEqual({ id: 'poisson-1x2', version: '0.1.0' });
      if (entry.prediction.available) {
        const { home, draw, away } = entry.prediction.markets.matchResult;
        expect(home + draw + away).toBeCloseTo(1, 9);
      } else {
        expect(entry.prediction.reasons.length).toBeGreaterThan(0);
      }
    }
  });

  it('filtra por fecha local y competición', async () => {
    const match = matchByExternalRef(db, 'syn-match-03');
    const localDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(match.kickoff_at));

    const res = await request(app).get(
      `/api/predictions/upcoming?date=${localDate}&competitionId=${match.competition_id}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data.every((entry) => entry.match.competition.id === match.competition_id)).toBe(
      true,
    );
    expect(res.body.data.some((entry) => entry.match.id === match.id)).toBe(true);
  });

  it('devuelve 400 con una fecha inválida', async () => {
    const res = await request(app).get('/api/predictions/upcoming?date=2026-02-31');

    expect(res.status).toBe(400);
  });
});

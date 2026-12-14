import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';
import { findMatchById } from '../src/modules/matches/matches.repository.js';
import { getMatchStatistics } from '../src/modules/matches/statistics.service.js';
import { syntheticProvider } from '../src/providers/synthetic/synthetic-provider.js';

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
  app = createApp({ db, version: '0.1.0', corsOrigin: '*' });
});

afterAll(() => {
  db.close();
});

describe('estadísticas del partido', () => {
  it('devuelve forma reciente y medias de la competición anteriores al inicio', () => {
    const match = matchByExternalRef(db, 'syn-match-03');
    const stats = getMatchStatistics(db, match);

    expect(stats.matchId).toBe(match.id);
    expect(stats.asOf).toBe(match.kickoff_at);
    expect(stats.homeTeam.last5.played).toBeGreaterThan(0);
    expect(stats.awayTeam.last5.played).toBeGreaterThan(0);
    expect(stats.homeTeam.last5.results).toHaveLength(stats.homeTeam.last5.played);
    expect(stats.competition.matchesPlayed).toBeGreaterThan(0);
    expect(stats.competition.goalsPerMatch).toBeGreaterThan(0);
    expect(Array.isArray(stats.headToHead)).toBe(true);
  });

  it('no usa partidos posteriores al inicio (sin fuga de futuro)', () => {
    const match = matchByExternalRef(db, 'syn-match-03');
    const before = getMatchStatistics(db, match);

    db.prepare(
      `INSERT INTO matches (
         competition_id, season, home_team_id, away_team_id, kickoff_at, status,
         home_goals, away_goals, source, external_ref, captured_at, updated_at
       ) VALUES (?, '2026', ?, ?, '2027-06-01T18:00:00Z', 'finished', 9, 0, 'synthetic',
                 'stats-future-match', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`,
    ).run(match.competition_id, match.home_team_id, match.away_team_id);

    const after = getMatchStatistics(db, match);

    expect(after.homeTeam).toEqual(before.homeTeam);
    expect(after.awayTeam).toEqual(before.awayTeam);
    expect(after.competition.matchesPlayed).toBe(before.competition.matchesPlayed);
  });
});

describe('GET /api/matches/:id/statistics', () => {
  it('devuelve las estadísticas del partido', async () => {
    const match = matchByExternalRef(db, 'syn-match-03');

    const res = await request(app).get(`/api/matches/${match.id}/statistics`);

    expect(res.status).toBe(200);
    expect(res.body.data.matchId).toBe(match.id);
    expect(res.body.data.homeTeam.last10.played).toBeGreaterThanOrEqual(
      res.body.data.homeTeam.last5.played,
    );
  });

  it('devuelve 404 si el partido no existe', async () => {
    const res = await request(app).get('/api/matches/999999/statistics');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MATCH_NOT_FOUND');
  });
});

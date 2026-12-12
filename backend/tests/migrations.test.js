import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/database/migrate.js';

function createInMemoryDatabase() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  return db;
}

function tableNames(db) {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);
}

describe('migraciones', () => {
  it('crea el esquema inicial desde cero', () => {
    const db = createInMemoryDatabase();

    const { applied, skipped } = runMigrations(db);

    expect(applied).toContain('001_initial_schema.sql');
    expect(skipped).toHaveLength(0);

    const tables = tableNames(db);
    expect(tables).toEqual(
      expect.arrayContaining(['competitions', 'teams', 'matches', 'schema_migrations']),
    );

    db.close();
  });

  it('es idempotente: aplicar dos veces no repite migraciones', () => {
    const db = createInMemoryDatabase();
    runMigrations(db);

    const second = runMigrations(db);

    expect(second.applied).toHaveLength(0);
    expect(second.skipped).toContain('001_initial_schema.sql');

    db.close();
  });

  it('rechaza un partido finalizado sin marcador', () => {
    const db = createInMemoryDatabase();
    runMigrations(db);

    const now = new Date().toISOString();
    const competitionId = db
      .prepare(
        'INSERT INTO competitions (name, source, external_ref, created_at) VALUES (?, ?, ?, ?)',
      )
      .run('Liga sintética', 'synthetic', 'comp-1', now).lastInsertRowid;
    const homeId = db
      .prepare('INSERT INTO teams (name, source, external_ref, created_at) VALUES (?, ?, ?, ?)')
      .run('Equipo A', 'synthetic', 'team-a', now).lastInsertRowid;
    const awayId = db
      .prepare('INSERT INTO teams (name, source, external_ref, created_at) VALUES (?, ?, ?, ?)')
      .run('Equipo B', 'synthetic', 'team-b', now).lastInsertRowid;

    const insertMatch = db.prepare(`
      INSERT INTO matches (
        competition_id, season, home_team_id, away_team_id, kickoff_at, status,
        home_goals, away_goals, source, external_ref, captured_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    expect(() =>
      insertMatch.run(
        competitionId,
        '2026',
        homeId,
        awayId,
        now,
        'finished',
        null,
        null,
        'synthetic',
        'match-1',
        now,
        now,
      ),
    ).toThrow();

    db.close();
  });
});

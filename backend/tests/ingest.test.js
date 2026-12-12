import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/database/migrate.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';
import { syntheticProvider } from '../src/providers/synthetic/synthetic-provider.js';

function createDatabase() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  return db;
}

describe('ingesta sintética', () => {
  it('inserta competiciones, equipos y partidos', async () => {
    const db = createDatabase();

    const result = await ingestProvider(db, syntheticProvider);

    expect(result).toEqual({ competitions: 2, teams: 8, matches: 58 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM matches').get().n).toBe(58);
    expect(db.prepare("SELECT COUNT(*) AS n FROM matches WHERE source = 'synthetic'").get().n).toBe(58);

    db.close();
  });

  it('es idempotente: repetir la ingesta no duplica registros', async () => {
    const db = createDatabase();
    await ingestProvider(db, syntheticProvider);

    const before = db.prepare('SELECT captured_at FROM matches ORDER BY id LIMIT 1').get();

    const second = await ingestProvider(db, syntheticProvider);

    expect(second.matches).toBe(58);
    expect(db.prepare('SELECT COUNT(*) AS n FROM matches').get().n).toBe(58);
    expect(db.prepare('SELECT COUNT(*) AS n FROM teams').get().n).toBe(8);
    expect(db.prepare('SELECT COUNT(*) AS n FROM competitions').get().n).toBe(2);

    const after = db.prepare('SELECT captured_at FROM matches ORDER BY id LIMIT 1').get();
    expect(after.captured_at).toBe(before.captured_at);

    db.close();
  });

  it('conserva estados aplazado y cancelado de forma explícita', async () => {
    const db = createDatabase();
    await ingestProvider(db, syntheticProvider);

    const statuses = db
      .prepare('SELECT status, COUNT(*) AS n FROM matches GROUP BY status ORDER BY status')
      .all();

    expect(statuses).toEqual([
      { status: 'cancelled', n: 1 },
      { status: 'finished', n: 52 },
      { status: 'live', n: 1 },
      { status: 'postponed', n: 1 },
      { status: 'scheduled', n: 3 },
    ]);

    db.close();
  });
});

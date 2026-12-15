import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';
import { runRefresh } from '../src/modules/ingest/refresh.service.js';
import { syntheticProvider } from '../src/providers/synthetic/synthetic-provider.js';

const NOW = new Date('2026-12-12T17:00:00Z');

let db;
let app;

beforeAll(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  app = createApp({ db, version: '0.1.0', corsOrigin: '*' });
});

afterAll(() => {
  db.close();
});

describe('refresco automático', () => {
  it('ingiere, congela el backtest, congela próximos y evalúa', async () => {
    const result = await runRefresh(db, {
      provider: syntheticProvider,
      now: NOW,
      backup: false,
    });

    expect(result.backupPath).toBeNull();
    expect(result.ingest.matches).toBeGreaterThan(0);
    expect(result.backtest.inserted).toBeGreaterThan(0);
    expect(result.evaluations.evaluated).toBeGreaterThan(0);

    const frozen = db.prepare("SELECT COUNT(*) AS n FROM predictions WHERE mode = 'live'").get();
    expect(frozen.n).toBeGreaterThan(0);
  });

  it('la segunda pasada no recalcula el backtest (incremental)', async () => {
    const second = await runRefresh(db, {
      provider: syntheticProvider,
      now: NOW,
      backup: false,
    });

    expect(second.backtest.inserted).toBe(0);
    expect(second.evaluations.evaluated).toBe(0);
  });

  it('exige proveedor', async () => {
    await expect(runRefresh(db, { backup: false })).rejects.toThrow(/proveedor/);
  });
});

describe('cabeceras de seguridad', () => {
  it('incluye las cabeceras básicas en las respuestas de la API', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBeTruthy();
  });
});

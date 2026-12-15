import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';
import { runRefresh } from '../src/modules/ingest/refresh.service.js';
import {
  backupDirForDatabase,
  getLastIngestAt,
  isRefreshDue,
  startRefreshScheduler,
} from '../src/modules/ingest/refresh-scheduler.js';
import { env } from '../src/config/env.js';
import { resolveDatabaseFile } from '../src/database/index.js';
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

describe('programador de refresco', () => {
  it('regresión: la ruta de copias se resuelve sin argumento explícito', () => {
    // El arranque en Render llamaba a resolveDatabaseFile() sin argumentos
    // y path.resolve lanzaba TypeError (paths[1] undefined).
    expect(resolveDatabaseFile()).toBe(resolveDatabaseFile(env.DATABASE_URL));
    expect(backupDirForDatabase()).toContain('backups');
  });

  it('considera vencido lo nulo o más viejo que el máximo', () => {
    const now = new Date('2026-12-15T00:00:00Z');
    expect(isRefreshDue(null, now, 6)).toBe(true);
    expect(isRefreshDue('no-es-fecha', now, 6)).toBe(true);
    expect(isRefreshDue('2026-12-14T00:00:00Z', now, 6)).toBe(false);
    expect(isRefreshDue('2026-12-01T00:00:00Z', now, 6)).toBe(true);
  });

  it('ejecuta el refresco si vence y lo salta si está fresco', async () => {
    const freshDb = new Database(':memory:');
    freshDb.pragma('foreign_keys = ON');
    runMigrations(freshDb);
    const backupDir = mkdtempSync(join(tmpdir(), 'sports-backups-'));
    const quiet = { log: () => {}, error: () => {} };
    const scheduler = startRefreshScheduler({
      db: freshDb,
      providerFactory: () => syntheticProvider,
      backupDir,
      initialDelayMs: 60_000,
      intervalMs: 60_000,
      maxAgeDays: 6,
      now: () => NOW,
      logger: quiet,
    });

    try {
      expect(getLastIngestAt(freshDb)).toBeNull();

      const first = await scheduler.checkNow();
      expect(first.ingest.matches).toBeGreaterThan(0);
      expect(getLastIngestAt(freshDb)).not.toBeNull();

      // La ingesta usa la hora real del sistema (posterior a NOW en las
      // pruebas), así que la segunda comprobación se considera fresca.
      const second = await scheduler.checkNow();
      expect(second.skipped).toBe('fresh');
    } finally {
      scheduler.stop();
      freshDb.close();
    }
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

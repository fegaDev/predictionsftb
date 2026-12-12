import { describe, expect, it } from 'vitest';
import request from 'supertest';
import Database from 'better-sqlite3';
import { createApp } from '../src/app.js';
import { runMigrations } from '../src/database/migrate.js';

function buildTestApp() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  return { db, app: createApp({ db, version: '0.1.0', corsOrigin: '*' }) };
}

describe('GET /api/health', () => {
  it('responde 200 con el contrato esperado y la base de datos disponible', async () => {
    const { db, app } = buildTestApp();
    runMigrations(db);

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      version: '0.1.0',
      database: { status: 'ok' },
    });
    expect(Number.isNaN(Date.parse(res.body.timestamp))).toBe(false);
    expect(typeof res.body.uptimeSeconds).toBe('number');

    db.close();
  });

  it('responde 503 y status degraded si la base de datos falla', async () => {
    const brokenDb = {
      prepare() {
        throw new Error('base de datos caída');
      },
    };
    const app = createApp({ db: brokenDb, version: '0.1.0', corsOrigin: '*' });

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('degraded');
    expect(res.body.database).toEqual({ status: 'unavailable' });
  });

  it('devuelve 404 con formato de error uniforme en rutas desconocidas', async () => {
    const { db, app } = buildTestApp();

    const res = await request(app).get('/api/no-existe');

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect(typeof res.body.error.message).toBe('string');

    db.close();
  });
});

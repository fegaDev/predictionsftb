import { afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { runMigrations } from '../src/database/migrate.js';
import {
  parseSnapshotHeaders,
  restoreSnapshotIfNeeded,
  uploadSnapshot,
} from '../src/modules/ingest/snapshot.service.js';

const quiet = { log: () => {}, error: () => {} };
const tempDirs = [];

function tempDbPath() {
  const dir = mkdtempSync(join(tmpdir(), 'sports-snapshot-'));
  tempDirs.push(dir);
  return join(dir, 'sports.db');
}

afterEach(() => {
  // Los directorios temporales quedan en el temporal del sistema; no se
  // eliminan de forma recursiva para no borrar fuera de las pruebas.
});

describe('snapshot para hosts efímeros', () => {
  it('descarga y descomprime el snapshot si no hay base local', async () => {
    const dbPath = tempDbPath();
    const content = Buffer.from('fake-sqlite-content');
    const compressed = gzipSync(content);
    let seenUrl = null;

    const result = await restoreSnapshotIfNeeded({
      dbPath,
      url: 'https://storage.example/snapshots/sports-real.db.gz',
      fetchImpl: async (url) => {
        seenUrl = url;
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () =>
            compressed.buffer.slice(compressed.byteOffset, compressed.byteOffset + compressed.byteLength),
        };
      },
      logger: quiet,
    });

    expect(seenUrl).toContain('storage.example');
    expect(result).toEqual({ restored: true, bytes: content.length });
    expect(readFileSync(dbPath).equals(content)).toBe(true);
  });

  it('no sobrescribe una base local existente', async () => {
    const dbPath = tempDbPath();
    writeFileSync(dbPath, 'existing');

    const result = await restoreSnapshotIfNeeded({
      dbPath,
      url: 'https://storage.example/snapshots/sports-real.db.gz',
      fetchImpl: async () => {
        throw new Error('no debería llamarse a la red');
      },
      logger: quiet,
    });

    expect(result).toEqual({ restored: false, reason: 'local-exists' });
    expect(readFileSync(dbPath, 'utf8')).toBe('existing');
  });

  it('trata un 404 como snapshot ausente, sin crear archivo', async () => {
    const dbPath = tempDbPath();

    const result = await restoreSnapshotIfNeeded({
      dbPath,
      url: 'https://storage.example/snapshots/sports-real.db.gz',
      fetchImpl: async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }),
      logger: quiet,
    });

    expect(result).toEqual({ restored: false, reason: 'missing' });
    expect(existsSync(dbPath)).toBe(false);
  });

  it('sin URL configurada no hace nada', async () => {
    const dbPath = tempDbPath();
    const result = await restoreSnapshotIfNeeded({ dbPath, url: '', logger: quiet });
    expect(result).toEqual({ restored: false, reason: 'not-configured' });
  });

  it('sube una copia consistente comprimida vía PUT', async () => {
    const dbPath = tempDbPath();
    const db = new Database(':memory:');
    runMigrations(db);

    let seen = null;
    const result = await uploadSnapshot({
      db,
      dbPath,
      url: 'https://storage.example/snapshots/sports-real.db.gz',
      headers: { Authorization: 'Bearer test-token' },
      fetchImpl: async (url, options) => {
        seen = { url, options };
        return { ok: true, status: 200 };
      },
      logger: quiet,
    });
    db.close();

    expect(result.uploaded).toBe(true);
    expect(seen.url).toContain('storage.example');
    expect(seen.options.method).toBe('PUT');
    expect(seen.options.headers.Authorization).toBe('Bearer test-token');
    expect(seen.options.headers['Content-Type']).toBe('application/gzip');

    const roundTripped = gunzipSync(Buffer.from(seen.options.body));
    expect(roundTripped.subarray(0, 15).toString()).toBe('SQLite format 3');

    const leftovers = readdirSync(join(dbPath, '..')).filter((name) =>
      name.startsWith('snapshot-'),
    );
    expect(leftovers).toHaveLength(0);
  });

  it('parsea cabeceras JSON y tolera JSON inválido', () => {
    expect(parseSnapshotHeaders('{"apikey":"x"}')).toEqual({ apikey: 'x' });
    expect(parseSnapshotHeaders('no-json')).toEqual({});
    expect(parseSnapshotHeaders('')).toEqual({});
  });
});

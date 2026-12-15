import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { gzip, gunzip } from 'node:zlib';

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);

/**
 * Snapshot de la SQLite en un almacenamiento externo (URL genérica).
 *
 * Pensado para hosts con sistema de archivos efímero y nivel gratuito
 * (p. ej. Render Free, que pierde el disco al dormirse): al arrancar, si no
 * hay base local, se descarga el snapshot; tras cada refresco se vuelve a
 * subir. La base solo cambia durante el refresco, así que el snapshot
 * siempre refleja el último estado completo.
 *
 * El transporte es una URL GET/PUT con cabeceras opcionales en JSON
 * (`SNAPSHOT_HEADERS_JSON`), compatible con Supabase Storage (bucket
 * público para bajar; `apikey` + `Authorization: Bearer <service-role>` +
 * `x-upsert: true` para subir) o con URLs firmadas de cualquier S3.
 */

export function parseSnapshotHeaders(json) {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function hasLocalDatabase(dbPath) {
  try {
    return existsSync(dbPath) && statSync(dbPath).size > 0;
  } catch {
    return false;
  }
}

export async function restoreSnapshotIfNeeded({
  dbPath,
  url,
  headers = {},
  fetchImpl = globalThis.fetch,
  logger = console,
} = {}) {
  if (!url) return { restored: false, reason: 'not-configured' };
  if (hasLocalDatabase(dbPath)) return { restored: false, reason: 'local-exists' };

  const response = await fetchImpl(url, { headers });
  if (response.status === 404) return { restored: false, reason: 'missing' };
  if (!response.ok) {
    throw new Error(`Descarga del snapshot falló con HTTP ${response.status}`);
  }

  const compressed = Buffer.from(await response.arrayBuffer());
  const content = compressed.length === 0 ? compressed : await gunzipAsync(compressed);

  mkdirSync(dirname(dbPath), { recursive: true });
  const tmpPath = `${dbPath}.download`;
  writeFileSync(tmpPath, content);
  // Quitar WAL/SHM previos por si quedaran restos de otra base.
  rmSync(`${dbPath}-wal`, { force: true });
  rmSync(`${dbPath}-shm`, { force: true });
  renameSync(tmpPath, dbPath);

  logger.log(`Snapshot restaurado: ${content.length} bytes en ${dbPath}`);
  return { restored: true, bytes: content.length };
}

export async function uploadSnapshot({
  db,
  dbPath,
  url,
  headers = {},
  fetchImpl = globalThis.fetch,
  logger = console,
} = {}) {
  if (!url) return { uploaded: false, reason: 'not-configured' };

  const tmpPath = join(dirname(dbPath), `snapshot-${Date.now()}.db`);
  try {
    await db.backup(tmpPath);
    const raw = readFileSync(tmpPath);
    const compressed = await gzipAsync(raw);

    const response = await fetchImpl(url, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/gzip' },
      body: compressed,
    });

    if (!response.ok) {
      throw new Error(`Subida del snapshot falló con HTTP ${response.status}`);
    }

    logger.log(`Snapshot subido: ${compressed.length} bytes (gzip)`);
    return { uploaded: true, bytes: compressed.length };
  } finally {
    rmSync(tmpPath, { force: true });
  }
}

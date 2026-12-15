import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { BACKEND_ROOT, env } from '../config/env.js';

let connection = null;

/**
 * Resuelve la ruta del archivo SQLite. Las rutas relativas se interpretan
 * desde la raíz del backend, independientemente del directorio de ejecución.
 */
export function resolveDatabaseFile(databaseUrl = env.DATABASE_URL) {
  return databaseUrl === ':memory:' ? databaseUrl : resolve(BACKEND_ROOT, databaseUrl);
}

export function openDatabase(databaseUrl = env.DATABASE_URL) {
  const file = resolveDatabaseFile(databaseUrl);
  if (file !== ':memory:') {
    mkdirSync(dirname(file), { recursive: true });
  }

  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

/** Conexión compartida por el proceso del servidor. */
export function getDatabase() {
  if (!connection) {
    connection = openDatabase();
  }
  return connection;
}

export function closeDatabase() {
  if (connection) {
    connection.close();
    connection = null;
  }
}

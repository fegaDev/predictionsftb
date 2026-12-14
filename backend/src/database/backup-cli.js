import { mkdirSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { BACKEND_ROOT, env } from '../config/env.js';
import { closeDatabase, getDatabase, resolveDatabaseFile } from './index.js';

/**
 * Copia de seguridad consistente de la base SQLite activa (API `backup` de
 * better-sqlite3, segura también con WAL en curso).
 *
 * Uso:
 *   npm run db:backup
 *   node src/database/backup-cli.js --dest=./data/backups/sports-2026-12-14.db
 */

const args = { dest: null };

for (const raw of process.argv.slice(2)) {
  if (!raw.startsWith('--')) continue;
  const [key, value] = raw.slice(2).split('=');
  if (!(key in args) || !value) {
    console.error(`Argumento no reconocido: ${raw}. Usa --clave=valor.`);
    process.exit(1);
  }
  args[key] = value;
}

const source = resolveDatabaseFile(env.DATABASE_URL);

if (source === ':memory:') {
  console.error('La base en memoria no se puede copiar: configura DATABASE_URL a un archivo.');
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const baseName = basename(source).replace(/\.db$/, '');
const dest = args.dest
  ? resolve(BACKEND_ROOT, args.dest)
  : resolve(BACKEND_ROOT, 'data/backups', `${baseName}-${stamp}.db`);

mkdirSync(dirname(dest), { recursive: true });

const db = getDatabase();
await db.backup(dest);
closeDatabase();

console.log(`Copia creada: ${dest}`);
console.log('Guárdala fuera del repo si es la base real: los .db están en .gitignore.');

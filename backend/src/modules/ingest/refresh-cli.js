import { closeDatabase, getDatabase, resolveDatabaseFile } from '../../database/index.js';
import { runMigrations } from '../../database/migrate.js';
import { env } from '../../config/env.js';
import { parseCompetitionIds } from '../../providers/football-data/index.js';
import { createFootballDataProvider } from '../../providers/football-data/adapter.js';
import { runRefresh } from './refresh.service.js';
import { parseSnapshotHeaders, uploadSnapshot } from './snapshot.service.js';

/**
 * Refresco automático de la base activa (ver refresh.service.js).
 *
 * Uso:
 *   npm run refresh -w backend
 *   node src/modules/ingest/refresh-cli.js --backup=false
 *
 * La ingesta usa la temporada actual de cada competición configurada en
 * FOOTBALL_DATA_COMPETITION_IDS (sin FOOTBALL_DATA_SEASON fijo), para que el
 * comando sirva tal cual como tarea semanal sin tocar el entorno.
 */

const args = { backup: null };

for (const raw of process.argv.slice(2)) {
  if (!raw.startsWith('--')) continue;
  const [key, value] = raw.slice(2).split('=');
  if (!(key in args) || !value) {
    console.error(`Argumento no reconocido: ${raw}. Usa --clave=valor.`);
    process.exit(1);
  }
  args[key] = value;
}

let provider;
try {
  // Sin `season`: el adaptador resuelve la temporada actual de cada liga.
  provider = createFootballDataProvider({
    apiKey: env.FOOTBALL_DATA_KEY,
    baseUrl: env.FOOTBALL_DATA_BASE_URL,
    competitionIds: parseCompetitionIds(env.FOOTBALL_DATA_COMPETITION_IDS),
    season: undefined,
    minIntervalMs: env.FOOTBALL_DATA_MIN_INTERVAL_MS,
  });
} catch (error) {
  console.error(`No se puede preparar el refresco: ${error.message}`);
  console.error('Configura FOOTBALL_DATA_KEY y FOOTBALL_DATA_COMPETITION_IDS en .env.');
  process.exit(1);
}

const db = getDatabase();
runMigrations(db);

const result = await runRefresh(db, {
  provider,
  backup: args.backup !== 'false',
});

console.log('Refresco completado.');
if (result.backupPath) console.log(`Copia de seguridad: ${result.backupPath}`);
console.log(
  `Ingesta: ${result.ingest.competitions} competiciones, ${result.ingest.teams} equipos, ${result.ingest.matches} partidos.`,
);
if (provider.skippedMatches > 0) {
  console.warn(
    `Aviso: ${provider.skippedMatches} partido(s) sin equipos definidos (TBD) se descartaron.`,
  );
}
console.log(
  `Backtest: ${result.backtest.inserted} probabilidades nuevas (${result.backtest.skipped} omitidas por abstención o ya congeladas).`,
);
console.log(
  `Predicciones en vivo: ${result.frozen.inserted} nuevas; ${result.frozen.skipped} partidos sin predicción posible.`,
);
console.log(
  `Evaluaciones: ${result.evaluations.evaluated} calculadas, ${result.evaluations.voided} void.`,
);
console.log('Datos: football-data.org (plan gratuito).');

if (env.SNAPSHOT_URL) {
  try {
    await uploadSnapshot({
      db,
      dbPath: resolveDatabaseFile(env.DATABASE_URL),
      url: env.SNAPSHOT_URL,
      headers: parseSnapshotHeaders(env.SNAPSHOT_HEADERS_JSON),
    });
  } catch (error) {
    console.error(`No se pudo subir el snapshot: ${error.message}`);
  }
}

closeDatabase();

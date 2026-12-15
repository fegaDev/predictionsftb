import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDatabase, getDatabase } from './database/index.js';
import { runMigrations } from './database/migrate.js';
import { startRefreshScheduler } from './modules/ingest/refresh-scheduler.js';
import { parseCompetitionIds } from './providers/football-data/index.js';
import { createFootballDataProvider } from './providers/football-data/adapter.js';

const db = getDatabase();
runMigrations(db);

// En producción local se puede servir el frontend compilado desde la misma
// API (`npm run build` en la raíz y luego `npm run start -w backend`).
const frontendDist = fileURLToPath(new URL('../../frontend/dist', import.meta.url));
const app = createApp({ db, frontendDist: existsSync(frontendDist) ? frontendDist : null });

const server = app.listen(env.PORT, () => {
  console.log(`API escuchando en http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

// Refresco programado (solo despliegues de un proceso): al arrancar y con
// comprobación diaria, si los datos superan la antigüedad configurada se
// ejecuta runRefresh en segundo plano. En local queda desactivado.
let scheduler = null;
if (env.REFRESH_SCHEDULER === 'true') {
  scheduler = startRefreshScheduler({
    db,
    providerFactory: () =>
      createFootballDataProvider({
        apiKey: env.FOOTBALL_DATA_KEY,
        baseUrl: env.FOOTBALL_DATA_BASE_URL,
        competitionIds: parseCompetitionIds(env.FOOTBALL_DATA_COMPETITION_IDS),
        season: undefined,
        minIntervalMs: env.FOOTBALL_DATA_MIN_INTERVAL_MS,
      }),
  });
  console.log('Programador de refresco activado.');
}

function shutdown(signal) {
  console.log(`\n${signal} recibido: cerrando servidor...`);
  scheduler?.stop();
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

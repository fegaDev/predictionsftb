import { closeDatabase, getDatabase } from '../../database/index.js';
import { runMigrations } from '../../database/migrate.js';
import { createApiFootballProviderFromEnv } from '../../providers/api-football/index.js';
import { ingestProvider } from './ingest.service.js';

let provider;

try {
  provider = createApiFootballProviderFromEnv();
} catch (error) {
  console.error(`No se puede usar API-Football: ${error.message}`);
  console.error(
    'Configura API_FOOTBALL_KEY, API_FOOTBALL_LEAGUE_IDS y API_FOOTBALL_SEASON en .env (nunca en Git).',
  );
  process.exit(1);
}

const db = getDatabase();
runMigrations(db);

const result = await ingestProvider(db, provider);

console.log(
  `Ingesta API-Football completada: ${result.competitions} competiciones, ${result.teams} equipos, ${result.matches} partidos.`,
);
console.log('Revisa la licencia y los límites del plan antes de almacenar o redistribuir los datos.');

closeDatabase();

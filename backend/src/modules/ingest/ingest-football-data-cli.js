import { closeDatabase, getDatabase } from '../../database/index.js';
import { runMigrations } from '../../database/migrate.js';
import { createFootballDataProviderFromEnv } from '../../providers/football-data/index.js';
import { ingestProvider } from './ingest.service.js';

let provider;

try {
  provider = createFootballDataProviderFromEnv();
} catch (error) {
  console.error(`No se puede usar football-data.org: ${error.message}`);
  console.error(
    'Configura FOOTBALL_DATA_KEY y FOOTBALL_DATA_COMPETITION_IDS en .env (nunca en Git). ' +
      'FOOTBALL_DATA_SEASON es opcional si quieres fijar la temporada.',
  );
  process.exit(1);
}

const db = getDatabase();
runMigrations(db);

const result = await ingestProvider(db, provider);

console.log(
  `Ingesta football-data.org completada: ${result.competitions} competiciones, ${result.teams} equipos, ${result.matches} partidos.`,
);
if (provider.skippedMatches > 0) {
  console.warn(
    `Aviso: ${provider.skippedMatches} partido(s) sin equipos definidos (TBD) se descartaron.`,
  );
}
console.log('Revisa la licencia y los límites del plan antes de publicar o redistribuir los datos.');

closeDatabase();

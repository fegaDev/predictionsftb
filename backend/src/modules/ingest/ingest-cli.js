import { closeDatabase, getDatabase } from '../../database/index.js';
import { runMigrations } from '../../database/migrate.js';
import { syntheticProvider } from '../../providers/synthetic/synthetic-provider.js';
import { ingestProvider } from './ingest.service.js';

const db = getDatabase();
runMigrations(db);

const result = await ingestProvider(db, syntheticProvider);

console.log(
  `Ingesta sintética completada: ${result.competitions} competiciones, ${result.teams} equipos, ${result.matches} partidos.`,
);
console.log('Recuerda: estos datos son ficticios y solo sirven para desarrollo.');

closeDatabase();

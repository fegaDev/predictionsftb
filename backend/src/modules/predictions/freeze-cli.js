import { closeDatabase, getDatabase } from '../../database/index.js';
import { runMigrations } from '../../database/migrate.js';
import { freezeUpcomingMatches } from './freeze.service.js';

const db = getDatabase();
runMigrations(db);

const result = freezeUpcomingMatches(db);

console.log(
  `Congeladas ${result.inserted} probabilidades en ${result.matches} partidos programados (${result.skipped} sin datos suficientes).`,
);
console.log('Las predicciones congeladas no se pueden modificar ni borrar.');

closeDatabase();

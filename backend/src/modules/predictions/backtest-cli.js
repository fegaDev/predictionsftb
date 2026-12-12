import { closeDatabase, getDatabase } from '../../database/index.js';
import { runMigrations } from '../../database/migrate.js';
import { backfillBacktest } from './freeze.service.js';

const db = getDatabase();
runMigrations(db);

const result = backfillBacktest(db);

console.log(
  `Backtest: ${result.inserted} probabilidades congeladas de ${result.matches} partidos finalizados (${result.skipped} sin histórico suficiente o posteriores al corte).`,
);
console.log('Cada predicción usa solo datos anteriores a la hora de inicio del partido.');

closeDatabase();

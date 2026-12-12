import { closeDatabase, getDatabase } from '../../database/index.js';
import { runMigrations } from '../../database/migrate.js';
import { evaluatePending } from './evaluate.service.js';

const db = getDatabase();
runMigrations(db);

const result = evaluatePending(db);

console.log(
  `Evaluaciones: ${result.evaluated} calculadas, ${result.voided} marcadas como void, ${result.pending} pendientes procesadas.`,
);

closeDatabase();

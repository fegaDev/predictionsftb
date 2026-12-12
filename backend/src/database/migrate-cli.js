import { closeDatabase, getDatabase } from './index.js';
import { runMigrations } from './migrate.js';

const db = getDatabase();
const { applied, skipped } = runMigrations(db);

console.log(`Migraciones aplicadas: ${applied.length} | ya presentes: ${skipped.length}`);
for (const name of applied) {
  console.log(`  + ${name}`);
}

closeDatabase();

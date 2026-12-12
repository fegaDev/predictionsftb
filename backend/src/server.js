import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDatabase, getDatabase } from './database/index.js';
import { runMigrations } from './database/migrate.js';

const db = getDatabase();
runMigrations(db);

const app = createApp({ db });

const server = app.listen(env.PORT, () => {
  console.log(`API escuchando en http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal) {
  console.log(`\n${signal} recibido: cerrando servidor...`);
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

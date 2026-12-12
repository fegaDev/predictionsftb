import express from 'express';
import { APP_VERSION } from './config/version.js';
import { env } from './config/env.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { healthRouter } from './modules/health/health.routes.js';

/**
 * Construye la aplicación Express con sus dependencias inyectadas.
 * La base de datos se pasa por parámetro para poder probar con SQLite en memoria.
 */
export function createApp({
  db,
  version = APP_VERSION,
  corsOrigin = env.CORS_ORIGIN,
}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(corsMiddleware(corsOrigin));

  app.use('/api', healthRouter({ db, version }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

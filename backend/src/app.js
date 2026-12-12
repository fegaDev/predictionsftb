import express from 'express';
import { APP_VERSION } from './config/version.js';
import { env } from './config/env.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { competitionsRouter } from './modules/competitions/competitions.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { matchesRouter } from './modules/matches/matches.routes.js';
import { modelsRouter } from './modules/models/models.routes.js';
import { predictionsHistoryRouter } from './modules/predictions/predictions-history.routes.js';
import { predictionsRouter } from './modules/predictions/predictions.routes.js';

/**
 * Construye la aplicación Express con sus dependencias inyectadas.
 * La base de datos se pasa por parámetro para poder probar con SQLite en memoria.
 */
export function createApp({
  db,
  version = APP_VERSION,
  corsOrigin = env.CORS_ORIGIN,
  timeZone = env.DISPLAY_TIMEZONE,
  clock = () => new Date(),
}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(corsMiddleware(corsOrigin));

  app.use('/api', healthRouter({ db, version }));
  app.use('/api/competitions', competitionsRouter({ db }));
  app.use('/api/matches', predictionsRouter({ db, clock }));
  app.use('/api/matches', matchesRouter({ db, timeZone }));
  app.use('/api/models', modelsRouter({ db }));
  app.use('/api/predictions', predictionsHistoryRouter({ db }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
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
import { predictionsUpcomingRouter } from './modules/predictions/predictions-upcoming.routes.js';

/**
 * Construye la aplicación Express con sus dependencias inyectadas.
 * La base de datos se pasa por parámetro para poder probar con SQLite en memoria.
 *
 * `frontendDist` (opcional): si se indica y la carpeta existe, la API sirve
 * también el frontend compilado (`npm run build`), con fallback SPA para las
 * rutas que no empiezan por `/api`. En desarrollo no se usa (Vite hace de proxy).
 */
export function createApp({
  db,
  version = APP_VERSION,
  corsOrigin = env.CORS_ORIGIN,
  timeZone = env.DISPLAY_TIMEZONE,
  clock = () => new Date(),
  frontendDist = null,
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
  app.use('/api/predictions', predictionsUpcomingRouter({ db, clock, timeZone }));

  if (frontendDist && existsSync(join(frontendDist, 'index.html'))) {
    app.use(express.static(frontendDist));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      return res.sendFile(join(frontendDist, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

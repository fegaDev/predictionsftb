import { Router } from 'express';
import { buildHealthReport } from './health.service.js';

export function healthRouter({ db, version }) {
  const router = Router();

  router.get('/health', (req, res) => {
    const report = buildHealthReport({ db, version });
    res.status(report.status === 'ok' ? 200 : 503).json(report);
  });

  return router;
}

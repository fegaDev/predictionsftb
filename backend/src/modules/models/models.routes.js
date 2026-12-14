import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { notFound } from '../../lib/http-error.js';
import { isValidDateOnly, zonedDayRangeUtc } from '../../lib/dates.js';
import { parseWith } from '../../middleware/validate.js';
import { getModelVersion, listModelVersions } from './model-versions.repository.js';
import { getModelPerformance } from '../evaluation/performance.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const performanceQuerySchema = z.object({
  market: z
    .enum(['match_result', 'double_chance', 'over_under_2_5', 'both_teams_score'])
    .optional(),
  from: z.string().refine(isValidDateOnly, 'Formato esperado YYYY-MM-DD').optional(),
  to: z.string().refine(isValidDateOnly, 'Formato esperado YYYY-MM-DD').optional(),
  competitionId: z.coerce.number().int().positive().optional(),
});

export function modelsRouter({ db, timeZone = env.DISPLAY_TIMEZONE }) {
  const router = Router();

  router.get('/', (req, res) => {
    res.json({ data: listModelVersions(db) });
  });

  router.get('/:id/performance', (req, res) => {
    const { id } = parseWith(idParamSchema, req.params);
    const query = parseWith(performanceQuerySchema, req.query);

    if (!getModelVersion(db, id)) {
      throw notFound('MODEL_NOT_FOUND', `No existe la versión de modelo ${id}`);
    }

    // `from`/`to` son días locales en la zona de presentación: se traducen a
    // instantes UTC para comparar contra `kickoff_at` (guardado en UTC).
    const range = {
      market: query.market,
      competitionId: query.competitionId,
      from: query.from ? zonedDayRangeUtc(query.from, timeZone).startUtc : undefined,
      to: query.to ? zonedDayRangeUtc(query.to, timeZone).endUtc : undefined,
    };

    const performance = getModelPerformance(db, id, range);
    res.json({ data: performance });
  });

  return router;
}

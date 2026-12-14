import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { isValidDateOnly, zonedDayRangeUtc } from '../../lib/dates.js';
import { parseWith } from '../../middleware/validate.js';
import { toMatchDto } from '../matches/matches.dto.js';
import { listMatches } from '../matches/matches.repository.js';
import { getMatchPredictions } from './predictions.service.js';

const upcomingQuerySchema = z.object({
  date: z
    .string()
    .refine(isValidDateOnly, 'Formato esperado YYYY-MM-DD con una fecha real')
    .optional(),
  competitionId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

/**
 * Predicciones prepartido calculadas al momento para los próximos partidos
 * programados. No se congelan: el detalle de cada partido permite consultar la
 * predicción individual y el historial auditable está en /predictions/history.
 */
export function predictionsUpcomingRouter({
  db,
  clock = () => new Date(),
  timeZone = env.DISPLAY_TIMEZONE,
}) {
  const router = Router();

  router.get('/upcoming', (req, res) => {
    const query = parseWith(upcomingQuerySchema, req.query);
    const now = clock();

    const range = query.date
      ? zonedDayRangeUtc(query.date, timeZone)
      : { startUtc: now.toISOString() };

    const { rows, total } = listMatches(db, {
      ...range,
      competitionId: query.competitionId,
      status: 'scheduled',
      limit: query.limit,
      offset: query.offset,
    });

    res.json({
      data: rows.map((row) => ({
        match: toMatchDto(row),
        prediction: getMatchPredictions(db, row, { now, requireScheduled: false }),
      })),
      meta: {
        limit: query.limit,
        offset: query.offset,
        total,
        timeZone,
        generatedAt: now.toISOString(),
        ...(query.date ? { localDate: query.date } : {}),
      },
    });
  });

  return router;
}

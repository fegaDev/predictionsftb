import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { isValidDateOnly, zonedDayRangeUtc } from '../../lib/dates.js';
import { notFound } from '../../lib/http-error.js';
import { parseWith } from '../../middleware/validate.js';
import { toMatchDto } from './matches.dto.js';
import { findMatchById, listMatches } from './matches.repository.js';
import { getMatchStatistics } from './statistics.service.js';

const MATCH_STATUSES = ['scheduled', 'live', 'finished', 'postponed', 'cancelled'];

const listQuerySchema = z.object({
  date: z
    .string()
    .refine(isValidDateOnly, 'Formato esperado YYYY-MM-DD con una fecha real')
    .optional(),
  competitionId: z.coerce.number().int().positive().optional(),
  status: z.enum(MATCH_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export function matchesRouter({ db, timeZone = env.DISPLAY_TIMEZONE }) {
  const router = Router();

  router.get('/', (req, res) => {
    const query = parseWith(listQuerySchema, req.query);

    // `date` es un día local en la zona de presentación; se traduce a un rango
    // UTC para comparar contra `kickoff_at`, que se guarda en UTC.
    const range = query.date ? zonedDayRangeUtc(query.date, timeZone) : {};

    const { rows, total } = listMatches(db, {
      ...range,
      competitionId: query.competitionId,
      status: query.status,
      limit: query.limit,
      offset: query.offset,
    });

    res.json({
      data: rows.map(toMatchDto),
      meta: {
        limit: query.limit,
        offset: query.offset,
        total,
        timeZone,
        ...(query.date ? { localDate: query.date } : {}),
      },
    });
  });

  router.get('/:id', (req, res) => {
    const { id } = parseWith(idParamSchema, req.params);
    const row = findMatchById(db, id);

    if (!row) {
      throw notFound('MATCH_NOT_FOUND', `No existe el partido ${id}`);
    }

    res.json({ data: toMatchDto(row) });
  });

  router.get('/:id/statistics', (req, res) => {
    const { id } = parseWith(idParamSchema, req.params);
    const row = findMatchById(db, id);

    if (!row) {
      throw notFound('MATCH_NOT_FOUND', `No existe el partido ${id}`);
    }

    res.json({ data: getMatchStatistics(db, row) });
  });

  return router;
}

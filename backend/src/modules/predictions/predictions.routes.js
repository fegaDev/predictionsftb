import { Router } from 'express';
import { z } from 'zod';
import { notFound } from '../../lib/http-error.js';
import { parseWith } from '../../middleware/validate.js';
import { findMatchById } from '../matches/matches.repository.js';
import { getMatchPredictions } from './predictions.service.js';

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export function predictionsRouter({ db, clock = () => new Date() }) {
  const router = Router();

  router.get('/:id/predictions', (req, res) => {
    const { id } = parseWith(idParamSchema, req.params);
    const match = findMatchById(db, id);

    if (!match) {
      throw notFound('MATCH_NOT_FOUND', `No existe el partido ${id}`);
    }

    res.json({ data: getMatchPredictions(db, match, { now: clock() }) });
  });

  return router;
}

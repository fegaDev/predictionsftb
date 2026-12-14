import { Router } from 'express';
import { z } from 'zod';
import { parseWith } from '../../middleware/validate.js';
import { listPredictionHistory, toHistoryDto } from './predictions.repository.js';

const MARKETS = ['match_result', 'double_chance', 'over_under_2_5', 'both_teams_score'];

const historyQuerySchema = z.object({
  matchId: z.coerce.number().int().positive().optional(),
  market: z.enum(MARKETS).optional(),
  modelId: z.string().min(1).max(100).optional(),
  modelVersionId: z.coerce.number().int().positive().optional(),
  competitionId: z.coerce.number().int().positive().optional(),
  mode: z.enum(['live', 'backtest']).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export function predictionsHistoryRouter({ db }) {
  const router = Router();

  router.get('/history', (req, res) => {
    const query = parseWith(historyQuerySchema, req.query);
    const { rows, total } = listPredictionHistory(db, query);

    res.json({
      data: rows.map(toHistoryDto),
      meta: {
        limit: query.limit,
        offset: query.offset,
        total,
      },
    });
  });

  return router;
}

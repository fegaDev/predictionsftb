import { z } from 'zod';
import { Router } from 'express';

const competitionSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  country: z.string().nullable(),
  source: z.string(),
  updatedAt: z.string().nullable(),
});

const listResponseSchema = z.object({ data: z.array(competitionSchema) });

export function competitionsRouter({ db }) {
  const router = Router();

  router.get('/', (req, res) => {
    const rows = db
      .prepare(
        `SELECT c.id, c.name, c.country, c.source,
                (SELECT MAX(m.updated_at) FROM matches m
                 WHERE m.competition_id = c.id) AS "updatedAt"
         FROM competitions c
         ORDER BY c.name COLLATE NOCASE ASC`,
      )
      .all();

    res.json(listResponseSchema.parse({ data: rows }));
  });

  return router;
}

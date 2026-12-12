import { z } from 'zod';
import { Router } from 'express';

const competitionSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  country: z.string().nullable(),
  source: z.string(),
});

const listResponseSchema = z.object({ data: z.array(competitionSchema) });

export function competitionsRouter({ db }) {
  const router = Router();

  router.get('/', (req, res) => {
    const rows = db
      .prepare(
        `SELECT id, name, country, source
         FROM competitions
         ORDER BY name COLLATE NOCASE ASC`,
      )
      .all();

    res.json(listResponseSchema.parse({ data: rows }));
  });

  return router;
}

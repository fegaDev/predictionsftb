/** Columnas y joins comunes para todas las consultas de partidos. */
export const MATCH_SELECT = `
  SELECT
    m.id,
    m.season,
    m.kickoff_at,
    m.status,
    m.home_goals,
    m.away_goals,
    m.source,
    m.captured_at,
    m.updated_at,
    c.id AS competition_id,
    c.name AS competition_name,
    home.id AS home_team_id,
    home.name AS home_team_name,
    away.id AS away_team_id,
    away.name AS away_team_name
  FROM matches m
  JOIN competitions c ON c.id = m.competition_id
  JOIN teams home ON home.id = m.home_team_id
  JOIN teams away ON away.id = m.away_team_id
`;

export function listMatches(db, { startUtc, endUtc, competitionId, status, limit, offset }) {
  const conditions = [];
  const params = {};

  if (startUtc) {
    conditions.push('m.kickoff_at >= @startUtc');
    params.startUtc = startUtc;
  }
  if (endUtc) {
    conditions.push('m.kickoff_at < @endUtc');
    params.endUtc = endUtc;
  }
  if (competitionId) {
    conditions.push('m.competition_id = @competitionId');
    params.competitionId = competitionId;
  }
  if (status) {
    conditions.push('m.status = @status');
    params.status = status;
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM matches m ${where}`)
    .get(params);

  const rows = db
    .prepare(
      `${MATCH_SELECT}
       ${where}
       ORDER BY m.kickoff_at ASC, m.id ASC
       LIMIT @limit OFFSET @offset`,
    )
    .all({ ...params, limit, offset });

  return { rows, total };
}

export function findMatchById(db, id) {
  return db.prepare(`${MATCH_SELECT} WHERE m.id = @id`).get({ id });
}

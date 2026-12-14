/**
 * Historial auditable de predicciones congeladas.
 *
 * Se devuelven las predicciones tal como se congelaron (probabilidad, corte y
 * versión de modelo) junto con su evaluación si existe. Nunca se recalcula ni
 * se sobrescribe una predicción: la inmutabilidad la garantizan los triggers de
 * la migración 002.
 */

const HISTORY_SELECT = `
  SELECT
    p.id,
    p.mode,
    p.market,
    p.selection,
    p.line,
    p.probability,
    p.generated_at,
    p.data_cutoff_at,
    p.created_at,
    p.match_id,
    m.kickoff_at,
    m.status AS match_status,
    m.home_goals,
    m.away_goals,
    home.name AS home_team_name,
    away.name AS away_team_name,
    c.id AS competition_id,
    c.name AS competition_name,
    mv.id AS model_version_id,
    mv.model_id,
    mv.version,
    e.status AS evaluation_status,
    e.outcome,
    e.won,
    e.brier,
    e.log_loss,
    e.evaluated_at,
    e.note AS evaluation_note
  FROM predictions p
  JOIN matches m ON m.id = p.match_id
  JOIN teams home ON home.id = m.home_team_id
  JOIN teams away ON away.id = m.away_team_id
  JOIN competitions c ON c.id = m.competition_id
  JOIN model_versions mv ON mv.id = p.model_version_id
  LEFT JOIN prediction_evaluations e ON e.prediction_id = p.id
`;

export function listPredictionHistory(
  db,
  { matchId, market, modelId, modelVersionId, competitionId, mode, limit, offset } = {},
) {
  const conditions = [];
  const params = {};

  if (matchId) {
    conditions.push('p.match_id = @matchId');
    params.matchId = matchId;
  }
  if (market) {
    conditions.push('p.market = @market');
    params.market = market;
  }
  if (modelId) {
    conditions.push('mv.model_id = @modelId');
    params.modelId = modelId;
  }
  if (mode) {
    conditions.push('p.mode = @mode');
    params.mode = mode;
  }
  if (modelVersionId) {
    conditions.push('p.model_version_id = @modelVersionId');
    params.modelVersionId = modelVersionId;
  }
  if (competitionId) {
    conditions.push('m.competition_id = @competitionId');
    params.competitionId = competitionId;
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { total } = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM predictions p
       JOIN matches m ON m.id = p.match_id
       JOIN model_versions mv ON mv.id = p.model_version_id
       ${where}`,
    )
    .get(params);

  const rows = db
    .prepare(
      `${HISTORY_SELECT}
       ${where}
       ORDER BY m.kickoff_at DESC, p.id DESC
       LIMIT @limit OFFSET @offset`,
    )
    .all({ ...params, limit, offset });

  return { rows, total };
}

export function toHistoryDto(row) {
  return {
    id: row.id,
    mode: row.mode,
    market: row.market,
    selection: row.selection,
    line: row.line,
    probability: row.probability,
    generatedAt: row.generated_at,
    dataCutoffAt: row.data_cutoff_at,
    createdAt: row.created_at,
    model: {
      versionId: row.model_version_id,
      id: row.model_id,
      version: row.version,
    },
    match: {
      id: row.match_id,
      kickoffAt: row.kickoff_at,
      status: row.match_status,
      homeTeam: row.home_team_name,
      awayTeam: row.away_team_name,
      homeGoals: row.home_goals,
      awayGoals: row.away_goals,
    },
    competition: {
      id: row.competition_id,
      name: row.competition_name,
    },
    evaluation: row.evaluation_status
      ? {
          status: row.evaluation_status,
          outcome: row.outcome,
          won: row.won === null ? null : row.won === 1,
          brier: row.brier,
          logLoss: row.log_loss,
          evaluatedAt: row.evaluated_at,
          note: row.evaluation_note,
        }
      : null,
  };
}

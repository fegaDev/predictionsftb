/** Convierte una fila de base de datos al contrato público de la API. */
export function toMatchDto(row) {
  return {
    id: row.id,
    competition: { id: row.competition_id, name: row.competition_name },
    season: row.season,
    homeTeam: { id: row.home_team_id, name: row.home_team_name },
    awayTeam: { id: row.away_team_id, name: row.away_team_name },
    kickoffAt: row.kickoff_at,
    status: row.status,
    score: {
      home: row.home_goals,
      away: row.away_goals,
    },
    source: row.source,
    capturedAt: row.captured_at,
    updatedAt: row.updated_at,
  };
}

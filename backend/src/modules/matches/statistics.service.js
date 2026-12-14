/**
 * Estadísticas derivables de los partidos ya ingeridos (sin proveedor nuevo):
 * forma reciente de cada equipo, rendimiento como local/visitante, últimos
 * enfrentamientos entre ambos y medias de la competición.
 *
 * Solo se usan partidos finalizados **anteriores al inicio** del partido
 * consultado, de modo que para un partido ya jugado las estadísticas son las
 * que había antes de disputarlo (sin fuga de información futura).
 */

function outcomeFor(row, teamId) {
  const isHome = row.home_team_id === teamId;
  const goalsFor = isHome ? row.home_goals : row.away_goals;
  const goalsAgainst = isHome ? row.away_goals : row.home_goals;
  const result = goalsFor > goalsAgainst ? 'W' : goalsFor < goalsAgainst ? 'L' : 'D';
  return { goalsFor, goalsAgainst, result };
}

function summarize(rows, teamId) {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let cleanSheets = 0;
  let bothTeamsScored = 0;
  let over25 = 0;
  const results = [];

  for (const row of rows) {
    const { goalsFor: gf, goalsAgainst: ga, result } = outcomeFor(row, teamId);
    results.push(result);
    goalsFor += gf;
    goalsAgainst += ga;
    if (result === 'W') wins += 1;
    else if (result === 'D') draws += 1;
    else losses += 1;
    if (ga === 0) cleanSheets += 1;
    if (gf > 0 && ga > 0) bothTeamsScored += 1;
    if (row.home_goals + row.away_goals > 2) over25 += 1;
  }

  const played = rows.length;
  return {
    played,
    wins,
    draws,
    losses,
    points: wins * 3 + draws,
    goalsFor,
    goalsAgainst,
    goalsForPerMatch: played === 0 ? null : goalsFor / played,
    goalsAgainstPerMatch: played === 0 ? null : goalsAgainst / played,
    cleanSheets,
    bothTeamsScoredRate: played === 0 ? null : bothTeamsScored / played,
    over25Rate: played === 0 ? null : over25 / played,
    results,
  };
}

function loadFinishedBefore(db, { competitionId, beforeIso, teamId }) {
  const teamCondition = teamId
    ? 'AND (m.home_team_id = @teamId OR m.away_team_id = @teamId)'
    : '';
  return db
    .prepare(
      `SELECT m.id, m.kickoff_at, m.home_team_id, m.away_team_id,
              m.home_goals, m.away_goals
       FROM matches m
       WHERE m.competition_id = @competitionId
         AND m.status = 'finished'
         AND m.home_goals IS NOT NULL
         AND m.away_goals IS NOT NULL
         AND m.kickoff_at < @beforeIso
         ${teamCondition}
       ORDER BY m.kickoff_at DESC, m.id DESC`,
    )
    .all({ competitionId, beforeIso, teamId });
}

export function getMatchStatistics(db, match) {
  const beforeIso = match.kickoff_at;
  const window = 10;

  const homeRows = loadFinishedBefore(db, {
    competitionId: match.competition_id,
    beforeIso,
    teamId: match.home_team_id,
  });
  const awayRows = loadFinishedBefore(db, {
    competitionId: match.competition_id,
    beforeIso,
    teamId: match.away_team_id,
  });
  const competitionRows = loadFinishedBefore(db, {
    competitionId: match.competition_id,
    beforeIso,
  });

  const headToHead = competitionRows
    .filter(
      (row) =>
        (row.home_team_id === match.home_team_id &&
          row.away_team_id === match.away_team_id) ||
        (row.home_team_id === match.away_team_id &&
          row.away_team_id === match.home_team_id),
    )
    .slice(0, 5)
    .map((row) => ({
      matchId: row.id,
      kickoffAt: row.kickoff_at,
      homeTeamId: row.home_team_id,
      awayTeamId: row.away_team_id,
      homeGoals: row.home_goals,
      awayGoals: row.away_goals,
    }));

  const totalGoals = competitionRows.reduce(
    (sum, row) => sum + row.home_goals + row.away_goals,
    0,
  );
  const homeGoals = competitionRows.reduce((sum, row) => sum + row.home_goals, 0);

  const formOf = (rows, teamId) => ({
    last5: summarize(rows.slice(0, 5), teamId),
    last10: summarize(rows.slice(0, window), teamId),
    asHome: summarize(rows.filter((row) => row.home_team_id === teamId), teamId),
    asAway: summarize(rows.filter((row) => row.away_team_id === teamId), teamId),
    recentMatches: rows.slice(0, 5).map((row) => ({
      matchId: row.id,
      kickoffAt: row.kickoff_at,
      opponentTeamId: row.home_team_id === teamId ? row.away_team_id : row.home_team_id,
      venue: row.home_team_id === teamId ? 'home' : 'away',
      homeGoals: row.home_goals,
      awayGoals: row.away_goals,
      result: outcomeFor(row, teamId).result,
    })),
  });

  return {
    matchId: match.id,
    asOf: beforeIso,
    homeTeam: formOf(homeRows, match.home_team_id),
    awayTeam: formOf(awayRows, match.away_team_id),
    headToHead,
    competition: {
      matchesPlayed: competitionRows.length,
      goalsPerMatch: competitionRows.length === 0 ? null : totalGoals / competitionRows.length,
      homeGoalsPerMatch:
        competitionRows.length === 0 ? null : homeGoals / competitionRows.length,
    },
    note:
      'Estadísticas calculadas solo con partidos finalizados anteriores al inicio de este partido; ' +
      'no incluyen alineaciones, bajas ni estadísticas avanzadas del proveedor.',
  };
}

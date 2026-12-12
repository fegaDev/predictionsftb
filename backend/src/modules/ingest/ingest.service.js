import {
  normalizeCompetition,
  normalizeMatch,
  normalizeTeam,
} from './normalize.js';

/**
 * Ingesta los datos de un proveedor en la base de datos.
 *
 * - Idempotente: la clave `(source, external_ref)` evita duplicados; una nueva
 *   ingesta actualiza los campos y `updated_at`, pero conserva `captured_at`
 *   (primer instante en que se capturó el registro).
 * - Todo ocurre dentro de una transacción: si un registro es inválido, no
 *   queda nada a medias.
 */
export async function ingestProvider(db, provider) {
  const source = provider.name;
  const capturedAt = new Date();

  const competitions = (await provider.fetchCompetitions()).map((item) =>
    normalizeCompetition(item, { source }),
  );
  const teams = (await provider.fetchTeams()).map((item) =>
    normalizeTeam(item, { source }),
  );
  const matches = (await provider.fetchMatches()).map((item) =>
    normalizeMatch(item, { source, capturedAt }),
  );

  const upsertCompetition = db.prepare(`
    INSERT INTO competitions (name, country, source, external_ref, created_at)
    VALUES (@name, @country, @source, @externalRef, @createdAt)
    ON CONFLICT (source, external_ref) DO UPDATE SET
      name = excluded.name,
      country = excluded.country
    RETURNING id
  `);

  const upsertTeam = db.prepare(`
    INSERT INTO teams (name, source, external_ref, created_at)
    VALUES (@name, @source, @externalRef, @createdAt)
    ON CONFLICT (source, external_ref) DO UPDATE SET
      name = excluded.name
    RETURNING id
  `);

  const upsertMatch = db.prepare(`
    INSERT INTO matches (
      competition_id, season, home_team_id, away_team_id, kickoff_at, status,
      home_goals, away_goals, source, external_ref, captured_at, updated_at
    ) VALUES (
      @competitionId, @season, @homeTeamId, @awayTeamId, @kickoffAt, @status,
      @homeGoals, @awayGoals, @source, @externalRef, @capturedAt, @updatedAt
    )
    ON CONFLICT (source, external_ref) DO UPDATE SET
      competition_id = excluded.competition_id,
      season = excluded.season,
      home_team_id = excluded.home_team_id,
      away_team_id = excluded.away_team_id,
      kickoff_at = excluded.kickoff_at,
      status = excluded.status,
      home_goals = excluded.home_goals,
      away_goals = excluded.away_goals,
      updated_at = excluded.updated_at
  `);

  const createdAt = capturedAt.toISOString();
  const updatedAt = createdAt;

  const run = db.transaction(() => {
    const competitionIds = new Map();
    for (const competition of competitions) {
      const row = upsertCompetition.get({ ...competition, createdAt });
      competitionIds.set(competition.externalRef, row.id);
    }

    const teamIds = new Map();
    for (const team of teams) {
      const row = upsertTeam.get({ ...team, createdAt });
      teamIds.set(team.externalRef, row.id);
    }

    for (const item of matches) {
      const competitionId = competitionIds.get(item.competitionRef);
      const homeTeamId = teamIds.get(item.homeTeamRef);
      const awayTeamId = teamIds.get(item.awayTeamRef);

      if (!competitionId) {
        throw new Error(`Competición desconocida para el partido "${item.externalRef}"`);
      }
      if (!homeTeamId || !awayTeamId) {
        throw new Error(`Equipo desconocido para el partido "${item.externalRef}"`);
      }

      upsertMatch.run({
        competitionId,
        season: item.season,
        homeTeamId,
        awayTeamId,
        kickoffAt: item.kickoffAt,
        status: item.status,
        homeGoals: item.homeGoals,
        awayGoals: item.awayGoals,
        source: item.source,
        externalRef: item.externalRef,
        capturedAt: createdAt,
        updatedAt,
      });
    }

    return {
      competitions: competitions.length,
      teams: teams.length,
      matches: matches.length,
    };
  });

  return run();
}

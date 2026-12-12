/**
 * Estimación de parámetros del modelo Poisson.
 *
 * Enfoque: medias de goles de la competición (local y visitante) combinadas con
 * fuerzas ofensivas y defensivas por equipo, estimadas con suavizado empírico
 * hacia la media de la liga. El suavizado evita que un equipo con dos partidos
 * produzca valores extremos.
 *
 * Funciones puras: reciben los partidos ya filtrados por fecha de corte.
 */

const NEUTRAL = 1;

function createTeamAccumulator() {
  return {
    homeMatches: 0,
    homeGoalsFor: 0,
    homeGoalsAgainst: 0,
    awayMatches: 0,
    awayGoalsFor: 0,
    awayGoalsAgainst: 0,
  };
}

/**
 * @param {Array<{homeTeamId:number, awayTeamId:number, homeGoals:number, awayGoals:number}>} matches
 * @param {{shrinkage?: number}} options
 */
export function estimateParameters(matches, { shrinkage = 3 } = {}) {
  if (!Array.isArray(matches) || matches.length === 0) {
    throw new Error('No hay partidos finalizados para estimar parámetros');
  }

  const teams = new Map();

  let homeGoalsTotal = 0;
  let awayGoalsTotal = 0;

  const getTeam = (id) => {
    if (!teams.has(id)) teams.set(id, createTeamAccumulator());
    return teams.get(id);
  };

  for (const match of matches) {
    homeGoalsTotal += match.homeGoals;
    awayGoalsTotal += match.awayGoals;

    const home = getTeam(match.homeTeamId);
    home.homeMatches += 1;
    home.homeGoalsFor += match.homeGoals;
    home.homeGoalsAgainst += match.awayGoals;

    const away = getTeam(match.awayTeamId);
    away.awayMatches += 1;
    away.awayGoalsFor += match.awayGoals;
    away.awayGoalsAgainst += match.homeGoals;
  }

  const homeMean = homeGoalsTotal / matches.length;
  const awayMean = awayGoalsTotal / matches.length;

  const estimated = new Map();

  for (const [teamId, stats] of teams) {
    const homeAttack =
      (stats.homeGoalsFor + shrinkage * homeMean) /
      (stats.homeMatches + shrinkage) /
      homeMean;

    const homeDefence =
      (stats.homeGoalsAgainst + shrinkage * awayMean) /
      (stats.homeMatches + shrinkage) /
      awayMean;

    const awayAttack =
      (stats.awayGoalsFor + shrinkage * awayMean) /
      (stats.awayMatches + shrinkage) /
      awayMean;

    const awayDefence =
      (stats.awayGoalsAgainst + shrinkage * homeMean) /
      (stats.awayMatches + shrinkage) /
      homeMean;

    estimated.set(teamId, {
      homeMatches: stats.homeMatches,
      awayMatches: stats.awayMatches,
      homeAttack: homeAttack || NEUTRAL,
      homeDefence: homeDefence || NEUTRAL,
      awayAttack: awayAttack || NEUTRAL,
      awayDefence: awayDefence || NEUTRAL,
    });
  }

  return {
    matches: matches.length,
    homeMean,
    awayMean,
    teams: estimated,
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Goles esperados del partido: media de la liga × ataque del equipo × defensa
 * del rival. Se recortan a un rango razonable y se informa si hubo recorte.
 */
export function predictLambdas(
  parameters,
  { homeTeamId, awayTeamId },
  { min = 0.15, max = 5 } = {},
) {
  const home = parameters.teams.get(homeTeamId);
  const away = parameters.teams.get(awayTeamId);

  if (!home || !away) {
    throw new Error('Algún equipo no tiene histórico suficiente para predecir');
  }

  const rawHome = parameters.homeMean * home.homeAttack * away.awayDefence;
  const rawAway = parameters.awayMean * away.awayAttack * home.homeDefence;

  const lambdaHome = clamp(rawHome, min, max);
  const lambdaAway = clamp(rawAway, min, max);

  return {
    lambdaHome,
    lambdaAway,
    clamped: lambdaHome !== rawHome || lambdaAway !== rawAway,
    raw: { lambdaHome: rawHome, lambdaAway: rawAway },
  };
}

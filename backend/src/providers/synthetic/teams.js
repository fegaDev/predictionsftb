/**
 * Equipos, competiciones y constructor de partidos del proveedor sintético.
 * Todo es ficticio y lleva el prefijo `syn-`.
 */

export const SYNTHETIC_SOURCE = 'synthetic';

export const SYNTHETIC_TEAMS_BY_KEY = {
  alfa: { id: 'syn-team-1', name: 'Deportivo Alfa' },
  beta: { id: 'syn-team-2', name: 'Club Beta' },
  gamma: { id: 'syn-team-3', name: 'Atlético Gamma' },
  delta: { id: 'syn-team-4', name: 'Unión Delta' },
  epsilon: { id: 'syn-team-5', name: 'Real Épsilon' },
  zeta: { id: 'syn-team-6', name: 'Sporting Zeta' },
  eta: { id: 'syn-team-7', name: 'Racing Eta' },
  theta: { id: 'syn-team-8', name: 'Estrella Theta' },
};

export const SYNTHETIC_LEAGUES = [
  { id: 'syn-comp-1', name: 'Liga Sintética — División A', country: 'Perú' },
  { id: 'syn-comp-2', name: 'Copa Sintética', country: 'Perú' },
];

/** Equipos por competición (claves de SYNTHETIC_TEAMS_BY_KEY). */
export const SYNTHETIC_LEAGUE_TEAMS = {
  'syn-comp-1': ['alfa', 'beta', 'gamma', 'delta'],
  'syn-comp-2': ['epsilon', 'zeta', 'eta', 'theta'],
};

export function buildProviderMatch({
  id,
  league,
  home,
  away,
  kickoffAt,
  statusCode,
  goals = { home: null, away: null },
  season = 2026,
  venue = 'Estadio Sintético',
}) {
  const leagueInfo = SYNTHETIC_LEAGUES.find((item) => item.id === league);
  if (!leagueInfo) {
    throw new Error(`Competición sintética desconocida: ${league}`);
  }

  return {
    fixture: { id, date: kickoffAt, venue, status: { short: statusCode } },
    league: { ...leagueInfo, season },
    teams: {
      home: SYNTHETIC_TEAMS_BY_KEY[home],
      away: SYNTHETIC_TEAMS_BY_KEY[away],
    },
    goals,
  };
}

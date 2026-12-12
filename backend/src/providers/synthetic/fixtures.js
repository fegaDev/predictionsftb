/**
 * Fixtures SINTÉTICOS de fútbol para desarrollo y pruebas.
 *
 * IMPORTANTE: ningún equipo, competición ni resultado representa un partido
 * real. Todos los registros llevan `source = 'synthetic'` y usan identificadores
 * con prefijo `syn-` para que sean imposibles de confundir con datos reales.
 *
 * La forma imita la de un proveedor externo (fixture/league/teams/goals) para
 * ejercitar el adaptador y la normalización.
 */

export const SYNTHETIC_SOURCE = 'synthetic';

const TEAMS = {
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

function match({ id, league, home, away, date, status, goals = { home: null, away: null }, season = 2026, venue = 'Estadio Sintético' }) {
  return {
    fixture: {
      id,
      date,
      venue,
      status: { short: status },
    },
    league: { ...SYNTHETIC_LEAGUES.find((item) => item.id === league), season },
    teams: { home: TEAMS[home], away: TEAMS[away] },
    goals,
  };
}

export const SYNTHETIC_MATCHES = [
  match({
    id: 'syn-match-01',
    league: 'syn-comp-1',
    home: 'alfa',
    away: 'beta',
    date: '2026-12-12T15:00:00Z',
    status: 'FT',
    goals: { home: 2, away: 1 },
    venue: 'Estadio Sintético Norte',
  }),
  match({
    id: 'syn-match-02',
    league: 'syn-comp-1',
    home: 'gamma',
    away: 'delta',
    date: '2026-12-12T18:00:00Z',
    status: 'FT',
    goals: { home: 0, away: 0 },
  }),
  match({
    id: 'syn-match-03',
    league: 'syn-comp-1',
    home: 'beta',
    away: 'gamma',
    date: '2026-12-12T23:00:00Z',
    status: 'NS',
  }),
  match({
    id: 'syn-match-04',
    league: 'syn-comp-1',
    home: 'delta',
    away: 'alfa',
    date: '2026-12-13T15:00:00Z',
    status: 'NS',
  }),
  match({
    id: 'syn-match-05',
    league: 'syn-comp-1',
    home: 'alfa',
    away: 'gamma',
    date: '2026-12-11T23:00:00Z',
    status: 'FT',
    goals: { home: 1, away: 3 },
  }),
  match({
    id: 'syn-match-06',
    league: 'syn-comp-1',
    home: 'beta',
    away: 'delta',
    date: '2026-12-10T23:00:00Z',
    status: 'PST',
  }),
  match({
    id: 'syn-match-07',
    league: 'syn-comp-2',
    home: 'epsilon',
    away: 'zeta',
    date: '2026-12-12T16:00:00Z',
    status: 'FT',
    goals: { home: 1, away: 1 },
  }),
  match({
    id: 'syn-match-08',
    league: 'syn-comp-2',
    home: 'eta',
    away: 'theta',
    date: '2026-12-12T20:00:00Z',
    status: '2H',
    goals: { home: 1, away: 0 },
  }),
  match({
    id: 'syn-match-09',
    league: 'syn-comp-2',
    home: 'zeta',
    away: 'eta',
    date: '2026-12-13T18:00:00Z',
    status: 'NS',
  }),
  match({
    id: 'syn-match-10',
    league: 'syn-comp-2',
    home: 'theta',
    away: 'epsilon',
    date: '2026-12-09T15:00:00Z',
    status: 'CANC',
  }),
];

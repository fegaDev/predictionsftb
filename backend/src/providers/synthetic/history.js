import {
  SYNTHETIC_LEAGUE_TEAMS,
  buildProviderMatch,
} from './teams.js';

/**
 * Generador determinista de histórico sintético (mini-liga de 4 equipos por
 * competición, doble vuelta). Con la misma semilla produce siempre los mismos
 * resultados, de modo que las pruebas y la demo son reproducibles.
 *
 * Los resultados se simulan a partir de fuerzas ficticias con un generador
 * congruencial; NO representan partidos ni equipos reales.
 */

const TEAM_STRENGTH = {
  alfa: { attack: 1.35, defence: 0.78 },
  beta: { attack: 1.05, defence: 1.0 },
  gamma: { attack: 0.85, defence: 1.18 },
  delta: { attack: 0.92, defence: 1.1 },
  epsilon: { attack: 1.28, defence: 0.82 },
  zeta: { attack: 1.0, defence: 1.02 },
  eta: { attack: 0.9, defence: 1.15 },
  theta: { attack: 0.78, defence: 1.32 },
};

const BASE_HOME_GOALS = 1.35;
const BASE_AWAY_GOALS = 1.05;

const BASE_PAIRINGS = [
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [1, 3],
  ],
  [
    [0, 3],
    [1, 2],
  ],
];

function mulberry32(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poissonSample(lambda, random) {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let product = 1;
  let k = 0;
  do {
    k += 1;
    product *= random();
  } while (product > limit);
  return k - 1;
}

function addDays(dateOnly, days) {
  const [year, month, day] = dateOnly.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function pairingsForRound(teams, round) {
  const pairs = BASE_PAIRINGS[round % BASE_PAIRINGS.length];
  const swapped = Math.floor(round / BASE_PAIRINGS.length) % 2 === 1;

  return pairs.map(([i, j]) => (swapped ? [teams[j], teams[i]] : [teams[i], teams[j]]));
}

function goalsFor(homeKey, awayKey, random) {
  const home = TEAM_STRENGTH[homeKey];
  const away = TEAM_STRENGTH[awayKey];

  const lambdaHome = BASE_HOME_GOALS * home.attack * away.defence;
  const lambdaAway = BASE_AWAY_GOALS * away.attack * home.defence;

  return {
    home: poissonSample(lambdaHome, random),
    away: poissonSample(lambdaAway, random),
  };
}

export function generateHistoricalMatches({
  seed = 20_261_212,
  rounds = 12,
  startDate = '2026-10-03',
  roundStepDays = 5,
} = {}) {
  const random = mulberry32(seed);
  const matches = [];
  let index = 0;

  for (const [leagueId, teams] of Object.entries(SYNTHETIC_LEAGUE_TEAMS)) {
    for (let round = 0; round < rounds; round += 1) {
      const date = addDays(startDate, round * roundStepDays);
      const pairings = pairingsForRound(teams, round);

      pairings.forEach(([home, away], pairIndex) => {
        index += 1;
        const hour = pairIndex === 0 ? '20:00:00' : '23:00:00';
        matches.push(
          buildProviderMatch({
            id: `syn-hist-${String(index).padStart(3, '0')}`,
            league: leagueId,
            home,
            away,
            kickoffAt: `${date}T${hour}Z`,
            statusCode: 'FT',
            goals: goalsFor(home, away, random),
            venue: 'Estadio Histórico Sintético',
          }),
        );
      });
    }
  }

  return matches;
}

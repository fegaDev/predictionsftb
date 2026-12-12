/**
 * Fixtures SINTÉTICOS de fútbol para desarrollo y pruebas.
 *
 * IMPORTANTE: ningún equipo, competición ni resultado representa un partido
 * real. Todos los registros llevan `source = 'synthetic'` y usan identificadores
 * con prefijo `syn-` para que sean imposibles de confundir con datos reales.
 *
 * Incluye:
 *  - un histórico generado de forma determinista (octubre–noviembre de 2026)
 *    para que el motor tenga datos con los que estimar parámetros;
 *  - una jornada de "hoy" con estados variados (finalizado, en juego,
 *    programado, aplazado y cancelado) para ejercitar la UI.
 */

import { generateHistoricalMatches } from './history.js';
import { buildProviderMatch } from './teams.js';

export { SYNTHETIC_LEAGUES, SYNTHETIC_SOURCE } from './teams.js';

const TODAY_FIXTURES = [
  buildProviderMatch({
    id: 'syn-match-01',
    league: 'syn-comp-1',
    home: 'alfa',
    away: 'beta',
    kickoffAt: '2026-12-12T15:00:00Z',
    statusCode: 'FT',
    goals: { home: 2, away: 1 },
    venue: 'Estadio Sintético Norte',
  }),
  buildProviderMatch({
    id: 'syn-match-02',
    league: 'syn-comp-1',
    home: 'gamma',
    away: 'delta',
    kickoffAt: '2026-12-12T18:00:00Z',
    statusCode: 'FT',
    goals: { home: 0, away: 0 },
  }),
  buildProviderMatch({
    id: 'syn-match-03',
    league: 'syn-comp-1',
    home: 'beta',
    away: 'gamma',
    kickoffAt: '2026-12-12T23:00:00Z',
    statusCode: 'NS',
  }),
  buildProviderMatch({
    id: 'syn-match-04',
    league: 'syn-comp-1',
    home: 'delta',
    away: 'alfa',
    kickoffAt: '2026-12-13T15:00:00Z',
    statusCode: 'NS',
  }),
  buildProviderMatch({
    id: 'syn-match-05',
    league: 'syn-comp-1',
    home: 'alfa',
    away: 'gamma',
    kickoffAt: '2026-12-11T23:00:00Z',
    statusCode: 'FT',
    goals: { home: 1, away: 3 },
  }),
  buildProviderMatch({
    id: 'syn-match-06',
    league: 'syn-comp-1',
    home: 'beta',
    away: 'delta',
    kickoffAt: '2026-12-10T23:00:00Z',
    statusCode: 'PST',
  }),
  buildProviderMatch({
    id: 'syn-match-07',
    league: 'syn-comp-2',
    home: 'epsilon',
    away: 'zeta',
    kickoffAt: '2026-12-12T16:00:00Z',
    statusCode: 'FT',
    goals: { home: 1, away: 1 },
  }),
  buildProviderMatch({
    id: 'syn-match-08',
    league: 'syn-comp-2',
    home: 'eta',
    away: 'theta',
    kickoffAt: '2026-12-12T20:00:00Z',
    statusCode: '2H',
    goals: { home: 1, away: 0 },
  }),
  buildProviderMatch({
    id: 'syn-match-09',
    league: 'syn-comp-2',
    home: 'zeta',
    away: 'eta',
    kickoffAt: '2026-12-13T18:00:00Z',
    statusCode: 'NS',
  }),
  buildProviderMatch({
    id: 'syn-match-10',
    league: 'syn-comp-2',
    home: 'theta',
    away: 'epsilon',
    kickoffAt: '2026-12-09T15:00:00Z',
    statusCode: 'CANC',
  }),
];

export const SYNTHETIC_MATCHES = [...generateHistoricalMatches(), ...TODAY_FIXTURES];

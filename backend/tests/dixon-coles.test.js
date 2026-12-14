import { describe, expect, it } from 'vitest';
import {
  applyDixonColes,
  buildScoreMatrix,
  deriveMarkets,
} from '../src/modules/predictions/poisson.js';
import { evaluateRho, fitRho } from '../src/modules/predictions/dixon-coles.service.js';

function sum(matrix) {
  return matrix.reduce((total, row) => total + row.reduce((acc, p) => acc + p, 0), 0);
}

const LAMBDAS = { lambdaHome: 1.5, lambdaAway: 1.1 };

describe('Dixon-Coles', () => {
  it('con rho = 0 devuelve la misma matriz', () => {
    const { matrix } = buildScoreMatrix(LAMBDAS.lambdaHome, LAMBDAS.lambdaAway);
    expect(applyDixonColes(matrix, { ...LAMBDAS, rho: 0 })).toBe(matrix);
  });

  it('mantiene la matriz normalizada', () => {
    const { matrix } = buildScoreMatrix(LAMBDAS.lambdaHome, LAMBDAS.lambdaAway);
    for (const rho of [-0.15, -0.035, 0.05]) {
      expect(sum(applyDixonColes(matrix, { ...LAMBDAS, rho }))).toBeCloseTo(1, 12);
    }
  });

  it('con rho negativo refuerza empates y marcadores bajos', () => {
    const { matrix } = buildScoreMatrix(LAMBDAS.lambdaHome, LAMBDAS.lambdaAway);
    const before = deriveMarkets(matrix).matchResult;
    const after = deriveMarkets(applyDixonColes(matrix, { ...LAMBDAS, rho: -0.1 })).matchResult;

    expect(after.draw).toBeGreaterThan(before.draw);
    expect(after.home).toBeLessThan(before.home);
  });

  it('rechaza rho o goles esperados inválidos', () => {
    const { matrix } = buildScoreMatrix(LAMBDAS.lambdaHome, LAMBDAS.lambdaAway);
    expect(() => applyDixonColes(matrix, { ...LAMBDAS, rho: Number.NaN })).toThrow(/rho/);
    expect(() => applyDixonColes(matrix, { lambdaHome: 0, lambdaAway: 1, rho: -0.1 })).toThrow(
      /positivos/,
    );
  });

  it('rechaza rho que haría negativa alguna celda', () => {
    const { matrix } = buildScoreMatrix(2, 2);
    expect(() => applyDixonColes(matrix, { lambdaHome: 2, lambdaAway: 2, rho: 0.3 })).toThrow(
      /celda 0,0/,
    );
  });
});

/** Serie con muchos empates 0-0 y 1-1, que el Poisson independiente infravalora. */
function drawHeavySamples(count = 120) {
  const { matrix } = buildScoreMatrix(1.4, 1.3);
  const scores = [
    [0, 0],
    [1, 1],
    [2, 2],
    [0, 0],
    [1, 1],
    [2, 0],
    [0, 1],
  ];

  return Array.from({ length: count }, (_, index) => {
    const [homeGoals, awayGoals] = scores[index % scores.length];
    return { matrix, lambdaHome: 1.4, lambdaAway: 1.3, homeGoals, awayGoals };
  });
}

describe('ajuste de rho', () => {
  it('elige un rho negativo cuando los empates son más frecuentes de lo previsto', () => {
    const samples = drawHeavySamples();
    const base = evaluateRho(samples, 0).match_result;
    const { rho } = fitRho(samples);

    expect(rho).toBeLessThan(0);
    expect(evaluateRho(samples, rho).match_result.logLoss).toBeLessThanOrEqual(base.logLoss);
  });

  it('falla sin muestras', () => {
    expect(() => fitRho([])).toThrow(/muestras/);
  });

  it('evalúa los cuatro mercados del MVP', () => {
    const metrics = evaluateRho(drawHeavySamples(10), -0.05);

    expect(Object.keys(metrics).sort()).toEqual([
      'both_teams_score',
      'double_chance',
      'match_result',
      'over_under_2_5',
    ]);
  });
});

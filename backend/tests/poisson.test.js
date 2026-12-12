import { describe, expect, it } from 'vitest';
import {
  buildScoreMatrix,
  deriveMarkets,
  poissonPmf,
  topScores,
} from '../src/modules/predictions/poisson.js';

const TOLERANCE = 1e-9;

function sum(matrix) {
  return matrix.reduce((total, row) => total + row.reduce((acc, p) => acc + p, 0), 0);
}

function close(a, b) {
  return Math.abs(a - b) < TOLERANCE;
}

describe('Poisson', () => {
  it('calcula la probabilidad puntual correctamente', () => {
    expect(poissonPmf(0, 1.5)).toBeCloseTo(Math.exp(-1.5), 12);
    expect(poissonPmf(3, 1.5)).toBeCloseTo((Math.exp(-1.5) * 1.5 ** 3) / 6, 12);
    expect(poissonPmf(0, 0)).toBe(0);
    expect(poissonPmf(-1, 1.5)).toBe(0);
  });

  it('la distribución de Poisson suma 1', () => {
    let total = 0;
    for (let k = 0; k <= 40; k += 1) total += poissonPmf(k, 1.8);
    expect(total).toBeCloseTo(1, 10);
  });

  it('normaliza la matriz de marcadores y cuantifica la cola', () => {
    const { matrix, truncationMass } = buildScoreMatrix(1.6, 1.1, { maxGoals: 10 });

    expect(matrix).toHaveLength(11);
    expect(matrix[0]).toHaveLength(11);
    expect(sum(matrix)).toBeCloseTo(1, 12);
    expect(truncationMass).toBeGreaterThanOrEqual(0);
    expect(truncationMass).toBeLessThan(1e-4);
  });

  it('deriva mercados coherentes', () => {
    const { matrix } = buildScoreMatrix(1.5, 1.2);
    const markets = deriveMarkets(matrix);

    const { home, draw, away } = markets.matchResult;
    expect(close(home + draw + away, 1)).toBe(true);
    expect(close(markets.doubleChance.homeOrDraw, home + draw)).toBe(true);
    expect(close(markets.doubleChance.homeOrAway, home + away)).toBe(true);
    expect(close(markets.doubleChance.drawOrAway, draw + away)).toBe(true);
    expect(close(markets.overUnder25.over + markets.overUnder25.under, 1)).toBe(true);
    expect(close(markets.bothTeamsScore.yes + markets.bothTeamsScore.no, 1)).toBe(true);

    for (const value of [home, draw, away, markets.overUnder25.over, markets.bothTeamsScore.yes]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('con goles esperados iguales la ventaja local desaparece', () => {
    const { matrix } = buildScoreMatrix(1.3, 1.3);
    const { home, away } = deriveMarkets(matrix).matchResult;
    expect(home).toBeCloseTo(away, 12);
  });

  it('extrae los marcadores más probables ordenados', () => {
    const { matrix } = buildScoreMatrix(1.7, 0.9);
    const scores = topScores(matrix, 5);

    expect(scores).toHaveLength(5);
    for (let i = 1; i < scores.length; i += 1) {
      expect(scores[i - 1].probability).toBeGreaterThanOrEqual(scores[i].probability);
    }
    expect(scores.every((score) => score.home >= 0 && score.away >= 0)).toBe(true);
  });
});

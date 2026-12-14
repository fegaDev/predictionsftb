import { describe, expect, it } from 'vitest';
import {
  applyExponent,
  applyOutcomeWeights,
  buildScoreMatrix,
  deriveMarkets,
} from '../src/modules/predictions/poisson.js';
import {
  evaluateCalibration,
  evaluateOutcomeWeights,
  fitExponent,
  fitOutcomeWeights,
  pairedBrierTest,
} from '../src/modules/predictions/calibration.service.js';

function sum(matrix) {
  return matrix.reduce((total, row) => total + row.reduce((acc, p) => acc + p, 0), 0);
}

function maxProbability(matrix) {
  return Math.max(...matrix.flat());
}

describe('calibración sobre la matriz de marcadores', () => {
  it('con exponente 1 devuelve la misma matriz', () => {
    const { matrix } = buildScoreMatrix(1.5, 1.2);
    expect(applyExponent(matrix, 1)).toBe(matrix);
  });

  it('mantiene la masa de probabilidad normalizada', () => {
    const { matrix } = buildScoreMatrix(1.5, 1.2);
    for (const exponent of [0.7, 0.88, 1.2]) {
      expect(sum(applyExponent(matrix, exponent))).toBeCloseTo(1, 12);
    }
  });

  it('con exponente menor que 1 aplana y con mayor agudiza', () => {
    const { matrix } = buildScoreMatrix(1.9, 0.8);
    const base = maxProbability(matrix);

    expect(maxProbability(applyExponent(matrix, 0.8))).toBeLessThan(base);
    expect(maxProbability(applyExponent(matrix, 1.25))).toBeGreaterThan(base);
  });

  it('los mercados derivados siguen siendo coherentes tras calibrar', () => {
    const { matrix } = buildScoreMatrix(1.6, 1.1);
    const markets = deriveMarkets(applyExponent(matrix, 0.85));
    const { home, draw, away } = markets.matchResult;

    expect(home + draw + away).toBeCloseTo(1, 12);
    expect(markets.doubleChance.homeOrDraw).toBeCloseTo(home + draw, 12);
    expect(markets.overUnder25.over + markets.overUnder25.under).toBeCloseTo(1, 12);
    expect(markets.bothTeamsScore.yes + markets.bothTeamsScore.no).toBeCloseTo(1, 12);
  });

  it('rechaza exponentes no positivos', () => {
    const { matrix } = buildScoreMatrix(1.2, 1.2);
    expect(() => applyExponent(matrix, 0)).toThrow(/positivo/);
    expect(() => applyExponent(matrix, -1)).toThrow(/positivo/);
    expect(() => applyExponent(matrix, Number.NaN)).toThrow(/positivo/);
  });
});

/** Muestra sintética: el modelo se cree muy seguro pero gana solo la mitad. */
function overconfidentSamples(count = 40) {
  const { matrix } = buildScoreMatrix(2.4, 0.5);
  return Array.from({ length: count }, (_, index) => ({
    matrix,
    homeGoals: index % 2 === 0 ? 3 : 0,
    awayGoals: index % 2 === 0 ? 0 : 2,
  }));
}

describe('ajuste del exponente', () => {
  it('elige un exponente que aplana un modelo sobreconfiado', () => {
    const samples = overconfidentSamples();
    const base = evaluateCalibration(samples, 1).match_result;
    const { exponent } = fitExponent(samples, { min: 0.5, max: 1.5, step: 0.05 });

    expect(exponent).toBeLessThan(1);
    const fitted = evaluateCalibration(samples, exponent).match_result;
    expect(fitted.logLoss).toBeLessThan(base.logLoss);
    expect(fitted.brier).toBeLessThan(base.brier);
  });

  it('falla sin muestras', () => {
    expect(() => fitExponent([])).toThrow(/muestras/);
  });

  it('reporta métricas para todos los mercados del MVP', () => {
    const metrics = evaluateCalibration(overconfidentSamples(10), 1);

    expect(Object.keys(metrics).sort()).toEqual([
      'both_teams_score',
      'double_chance',
      'match_result',
      'over_under_2_5',
    ]);
    for (const metric of Object.values(metrics)) {
      expect(metric.matches).toBe(10);
      expect(metric.brier).toBeGreaterThanOrEqual(0);
      expect(metric.logLoss).toBeGreaterThan(0);
    }
  });
});

describe('calibración por selección (pesos por resultado)', () => {
  it('con pesos unitarios no altera la matriz', () => {
    const { matrix } = buildScoreMatrix(1.5, 1.1);
    const weighted = applyOutcomeWeights(matrix, { home: 1, draw: 1, away: 1 });

    for (let i = 0; i < matrix.length; i += 1) {
      for (let j = 0; j < matrix[i].length; j += 1) {
        expect(weighted[i][j]).toBeCloseTo(matrix[i][j], 12);
      }
    }
    expect(sum(weighted)).toBeCloseTo(1, 12);
  });

  it('subir el peso del empate aumenta su probabilidad', () => {
    const { matrix } = buildScoreMatrix(1.4, 1.0);
    const before = deriveMarkets(matrix).matchResult.draw;
    const after = deriveMarkets(applyOutcomeWeights(matrix, { home: 1, draw: 1.5, away: 1 }))
      .matchResult.draw;

    expect(after).toBeGreaterThan(before);
  });

  it('mantiene los mercados derivados coherentes', () => {
    const { matrix } = buildScoreMatrix(1.6, 1.1);
    const markets = deriveMarkets(applyOutcomeWeights(matrix, { home: 1, draw: 1.2, away: 0.8 }));

    expect(markets.matchResult.home + markets.matchResult.draw + markets.matchResult.away).toBeCloseTo(1, 12);
    expect(markets.overUnder25.over + markets.overUnder25.under).toBeCloseTo(1, 12);
    expect(markets.bothTeamsScore.yes + markets.bothTeamsScore.no).toBeCloseTo(1, 12);
  });

  it('rechaza pesos no positivos', () => {
    const { matrix } = buildScoreMatrix(1.2, 1.2);
    expect(() => applyOutcomeWeights(matrix, { home: 1, draw: 0, away: 1 })).toThrow(/positivo/);
    expect(() => applyOutcomeWeights(matrix, { home: 1, draw: 1 })).toThrow(/positivo/);
  });

  it('sube el peso del visitante cuando el modelo lo infravalora', () => {
    const { matrix } = buildScoreMatrix(2.4, 0.5);
    // La matriz favorece al local, pero en la mitad de los partidos gana el visitante.
    const samples = Array.from({ length: 60 }, (_, index) => ({
      matrix,
      homeGoals: index % 2 === 0 ? 3 : 0,
      awayGoals: index % 2 === 0 ? 0 : 2,
    }));

    const base = evaluateOutcomeWeights(samples, { home: 1, draw: 1, away: 1 }).match_result;
    const { weights, logLoss } = fitOutcomeWeights(samples);

    expect(weights.home).toBeCloseTo(1, 6);
    expect(weights.away).toBeGreaterThan(1);
    expect(logLoss).toBeLessThan(base.logLoss);
    expect(evaluateOutcomeWeights(samples, weights).match_result.brier).toBeLessThan(base.brier);
  });

  it('falla sin muestras o con rango inválido', () => {
    expect(() => fitOutcomeWeights([])).toThrow(/muestras/);
    expect(() => fitOutcomeWeights(overconfidentSamples(5), { min: 2, max: 1 })).toThrow(/[Rr]ango/);
  });
});

describe('test pareado de Brier', () => {
  it('da diferencia cero con la misma transformación', () => {
    const samples = overconfidentSamples(20);
    const identity = (sample) => sample.matrix;
    const result = pairedBrierTest(samples, identity, identity);

    expect(result.n).toBe(20);
    expect(result.meanDiff).toBe(0);
    expect(result.se).toBe(0);
    expect(result.t).toBeNull();
  });

  it('detecta una mejora grande como señal clara', () => {
    const samples = overconfidentSamples(40);
    const result = pairedBrierTest(
      samples,
      (sample) => sample.matrix,
      (sample) => applyOutcomeWeights(sample.matrix, { home: 0.6, draw: 1, away: 2.5 }),
    );

    expect(result.meanDiff).toBeLessThan(0);
    expect(Math.abs(result.t)).toBeGreaterThan(2);
  });
});

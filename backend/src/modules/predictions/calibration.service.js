import { applyExponent, applyOutcomeWeights, deriveMarkets } from './poisson.js';

export const IDENTITY_WEIGHTS = Object.freeze({ home: 1, draw: 1, away: 1 });

/**
 * Ajuste y evaluación del exponente de calibración.
 *
 * Cada muestra es `{ matrix, homeGoals, awayGoals }`, donde `matrix` es la
 * matriz de marcadores SIN calibrar. El exponente se aplica a la matriz y de
 * ahí se derivan todos los mercados, igual que hará el modelo al predecir.
 *
 * Las métricas replican la definición de performance.service.js:
 *  - mercados multiclase: suma por partido de Brier/log loss de cada selección;
 *  - doble oportunidad: media por selección binaria.
 */

function outcomeOf(homeGoals, awayGoals) {
  if (homeGoals > awayGoals) return 'home';
  if (homeGoals < awayGoals) return 'away';
  return 'draw';
}

function emptyBucket() {
  return { matches: 0, selections: 0, brier: 0, logLoss: 0, correct: 0, won: 0 };
}

function addMulticlass(bucket, probabilities, outcome) {
  let bestSelection = null;
  let bestProbability = -Infinity;

  for (const [selection, probability] of Object.entries(probabilities)) {
    const observed = selection === outcome ? 1 : 0;
    bucket.brier += (probability - observed) ** 2;
    bucket.logLoss += -Math.log(Math.max(observed ? probability : 1 - probability, 1e-12));
    bucket.selections += 1;
    if (probability > bestProbability) {
      bestProbability = probability;
      bestSelection = selection;
    }
  }

  bucket.matches += 1;
  if (bestSelection === outcome) bucket.correct += 1;
}

function addBinary(bucket, probabilities, winning) {
  for (const [selection, probability] of Object.entries(probabilities)) {
    const observed = winning[selection] ? 1 : 0;
    bucket.brier += (probability - observed) ** 2;
    bucket.logLoss += -Math.log(Math.max(observed ? probability : 1 - probability, 1e-12));
    bucket.selections += 1;
    bucket.won += observed;
  }
  bucket.matches += 1;
}

function finalize(bucket, { binary }) {
  if (bucket.matches === 0) {
    return { matches: 0, selections: 0, brier: null, logLoss: null, accuracy: null };
  }
  if (binary) {
    return {
      matches: bucket.matches,
      selections: bucket.selections,
      brier: bucket.selections === 0 ? null : bucket.brier / bucket.selections,
      logLoss: bucket.selections === 0 ? null : bucket.logLoss / bucket.selections,
      accuracy: bucket.selections === 0 ? null : bucket.won / bucket.selections,
    };
  }
  return {
    matches: bucket.matches,
    selections: bucket.selections,
    brier: bucket.brier / bucket.matches,
    logLoss: bucket.logLoss / bucket.matches,
    accuracy: bucket.correct / bucket.matches,
  };
}

function evaluateWithTransform(samples, transform) {
  const buckets = {
    match_result: emptyBucket(),
    double_chance: emptyBucket(),
    over_under_2_5: emptyBucket(),
    both_teams_score: emptyBucket(),
  };

  for (const sample of samples) {
    const markets = deriveMarkets(transform(sample));
    const result = outcomeOf(sample.homeGoals, sample.awayGoals);
    const totalGoals = sample.homeGoals + sample.awayGoals;

    addMulticlass(buckets.match_result, markets.matchResult, result);
    addBinary(buckets.double_chance, markets.doubleChance, {
      homeOrDraw: result === 'home' || result === 'draw',
      homeOrAway: result === 'home' || result === 'away',
      drawOrAway: result === 'draw' || result === 'away',
    });
    addMulticlass(
      buckets.over_under_2_5,
      markets.overUnder25,
      totalGoals >= 3 ? 'over' : 'under',
    );
    addMulticlass(
      buckets.both_teams_score,
      markets.bothTeamsScore,
      sample.homeGoals >= 1 && sample.awayGoals >= 1 ? 'yes' : 'no',
    );
  }

  return {
    match_result: finalize(buckets.match_result, { binary: false }),
    double_chance: finalize(buckets.double_chance, { binary: true }),
    over_under_2_5: finalize(buckets.over_under_2_5, { binary: false }),
    both_teams_score: finalize(buckets.both_teams_score, { binary: false }),
  };
}

/**
 * Busca por rejilla el exponente que minimiza el log loss multiclase de 1X2 en
 * las muestras de entrenamiento. No usa datos de prueba.
 */
export function fitExponent(samples, { min = 0.5, max = 1.5, step = 0.01 } = {}) {
  if (samples.length === 0) {
    throw new Error('No hay muestras de entrenamiento para calibrar');
  }

  let best = { exponent: 1, logLoss: Infinity };

  for (let exponent = min; exponent <= max + 1e-9; exponent += step) {
    const rounded = Number(exponent.toFixed(4));
    const { match_result: metrics } = evaluateCalibration(samples, rounded);
    if (metrics.logLoss < best.logLoss) {
      best = { exponent: rounded, logLoss: metrics.logLoss };
    }
  }

  return best;
}

export function evaluateCalibration(samples, exponent) {
  return evaluateWithTransform(samples, (sample) => applyExponent(sample.matrix, exponent));
}

export function evaluateOutcomeWeights(samples, weights) {
  return evaluateWithTransform(samples, (sample) => applyOutcomeWeights(sample.matrix, weights));
}

/** Evalúa una transformación arbitraria de la matriz de cada muestra. */
export function evaluateMarkets(samples, transform) {
  return evaluateWithTransform(samples, transform);
}

function logLossForWeights(samples, weights) {
  return evaluateOutcomeWeights(samples, weights).match_result.logLoss;
}

/** Brier multiclase de 1X2 de un solo partido tras aplicar una transformación. */
function matchBrier(sample, transform) {
  const { matchResult } = deriveMarkets(transform(sample));
  const outcome = outcomeOf(sample.homeGoals, sample.awayGoals);
  let total = 0;
  for (const [selection, probability] of Object.entries(matchResult)) {
    total += (probability - (selection === outcome ? 1 : 0)) ** 2;
  }
  return total;
}

/**
 * Diferencia de Brier pareada por partido (B - A). Devuelve media, desviación,
 * error estándar y estadístico t aproximado. Sirve para no interpretar una
 * mejora diminuta como real: si |t| es pequeño, es compatible con ruido.
 */
export function pairedBrierTest(samples, transformA, transformB) {
  if (samples.length < 2) {
    return { n: samples.length, meanDiff: null, se: null, t: null };
  }

  const diffs = samples.map(
    (sample) => matchBrier(sample, transformB) - matchBrier(sample, transformA),
  );
  const n = diffs.length;
  const mean = diffs.reduce((total, value) => total + value, 0) / n;
  const variance = diffs.reduce((total, value) => total + (value - mean) ** 2, 0) / (n - 1);
  const se = Math.sqrt(variance / n);

  return { n, meanDiff: mean, se, t: se === 0 ? null : mean / se };
}

/**
 * Ajusta por selección (local/empate/visitante) tres pesos positivos al estilo
 * de Platt multinomial: se minimiza el log loss de 1X2 en entrenamiento. Como
 * los pesos solo importan salvo escala, la victoria local se fija en 1 y se
 * optimizan los otros dos por coordenadas con búsqueda de sección áurea.
 * No usa datos de prueba.
 */
export function fitOutcomeWeights(samples, { min = 0.5, max = 2, passes = 4 } = {}) {
  if (samples.length === 0) {
    throw new Error('No hay muestras de entrenamiento para calibrar');
  }
  if (!(min > 0) || !(max > min)) {
    throw new Error('Rango de pesos inválido');
  }

  const lower = Math.log(min);
  const upper = Math.log(max);
  const ratio = (Math.sqrt(5) - 1) / 2;

  let logs = { home: 0, draw: 0, away: 0 };
  const weightsOf = (values) => ({
    home: Math.exp(values.home),
    draw: Math.exp(values.draw),
    away: Math.exp(values.away),
  });

  for (let pass = 0; pass < passes; pass += 1) {
    let improved = false;
    for (const key of ['draw', 'away']) {
      let a = lower;
      let b = upper;
      let c = b - ratio * (b - a);
      let d = a + ratio * (b - a);
      const lossAt = (x) => logLossForWeights(samples, weightsOf({ ...logs, [key]: x }));
      let fc = lossAt(c);
      let fd = lossAt(d);

      for (let iteration = 0; iteration < 45; iteration += 1) {
        if (fc < fd) {
          b = d;
          d = c;
          fd = fc;
          c = b - ratio * (b - a);
          fc = lossAt(c);
        } else {
          a = c;
          c = d;
          fc = fd;
          d = a + ratio * (b - a);
          fd = lossAt(d);
        }
      }

      const best = (a + b) / 2;
      if (Math.abs(best - logs[key]) > 1e-6) improved = true;
      logs = { ...logs, [key]: best };
    }
    if (!improved) break;
  }

  const weights = weightsOf(logs);
  return {
    weights,
    logLoss: logLossForWeights(samples, weights),
  };
}

import { applyExponent, deriveMarkets } from './poisson.js';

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

function evaluateSamples(samples, exponent) {
  const buckets = {
    match_result: emptyBucket(),
    double_chance: emptyBucket(),
    over_under_2_5: emptyBucket(),
    both_teams_score: emptyBucket(),
  };

  for (const sample of samples) {
    const markets = deriveMarkets(applyExponent(sample.matrix, exponent));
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
    const { match_result: metrics } = evaluateSamples(samples, rounded);
    if (metrics.logLoss < best.logLoss) {
      best = { exponent: rounded, logLoss: metrics.logLoss };
    }
  }

  return best;
}

export function evaluateCalibration(samples, exponent) {
  return evaluateSamples(samples, exponent);
}

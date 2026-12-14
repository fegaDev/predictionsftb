import { evaluateMarkets } from './calibration.service.js';
import { applyDixonColes } from './poisson.js';

/**
 * Ajuste del parámetro de dependencia `rho` de Dixon-Coles.
 *
 * Cada muestra debe incluir `matrix` (Poisson sin corregir), `homeGoals`,
 * `awayGoals`, `lambdaHome` y `lambdaAway`. Se elige `rho` minimizando el log
 * loss de 1X2 en las muestras recibidas; la validación fuera de muestra la hace
 * quien llama, con otra ventana temporal.
 */

export function fitRho(samples, { min = -0.2, max = 0.2, step = 0.005 } = {}) {
  if (samples.length === 0) {
    throw new Error('No hay muestras de entrenamiento para ajustar rho');
  }

  let best = { rho: 0, logLoss: Infinity };
  let evaluated = 0;

  for (let rho = min; rho <= max + 1e-9; rho += step) {
    const candidate = Number(rho.toFixed(4));
    let metrics;

    try {
      metrics = evaluateMarkets(samples, (sample) =>
        applyDixonColes(sample.matrix, {
          lambdaHome: sample.lambdaHome,
          lambdaAway: sample.lambdaAway,
          rho: candidate,
        }),
      ).match_result;
    } catch {
      // rho fuera del rango que mantiene probabilidades positivas: se descarta.
      continue;
    }

    evaluated += 1;
    if (metrics.logLoss < best.logLoss) {
      best = { rho: candidate, logLoss: metrics.logLoss };
    }
  }

  if (evaluated === 0) {
    throw new Error('Ningún rho del rango produce una matriz válida');
  }

  return best;
}

export function evaluateRho(samples, rho) {
  return evaluateMarkets(samples, (sample) =>
    applyDixonColes(sample.matrix, {
      lambdaHome: sample.lambdaHome,
      lambdaAway: sample.lambdaAway,
      rho,
    }),
  );
}

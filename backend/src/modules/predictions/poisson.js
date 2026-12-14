/**
 * Núcleo probabilístico: Poisson independiente para los goles de cada equipo.
 * Funciones puras, sin acceso a base de datos ni a la UI.
 */

const LOG_FACTORIALS = (() => {
  const values = [0];
  for (let k = 1; k <= 64; k += 1) {
    values[k] = values[k - 1] + Math.log(k);
  }
  return values;
})();

/** P(X = k) para X ~ Poisson(lambda). */
export function poissonPmf(k, lambda) {
  if (!Number.isInteger(k) || k < 0) return 0;
  if (!Number.isFinite(lambda) || lambda <= 0) return 0;
  if (k >= LOG_FACTORIALS.length) return 0;
  return Math.exp(-lambda + k * Math.log(lambda) - LOG_FACTORIALS[k]);
}

/**
 * Matriz de probabilidades de marcador P(local = i, visitante = j) para
 * i, j en [0, maxGoals]. Se normaliza para que la masa total sea exactamente 1;
 * la masa descartada por el truncamiento se devuelve en `truncationMass`.
 */
export function buildScoreMatrix(lambdaHome, lambdaAway, { maxGoals = 10 } = {}) {
  const raw = [];
  let rawMass = 0;

  for (let home = 0; home <= maxGoals; home += 1) {
    const row = [];
    for (let away = 0; away <= maxGoals; away += 1) {
      const probability = poissonPmf(home, lambdaHome) * poissonPmf(away, lambdaAway);
      row.push(probability);
      rawMass += probability;
    }
    raw.push(row);
  }

  if (rawMass <= 0) {
    throw new Error('La matriz de marcadores no tiene masa de probabilidad');
  }

  const matrix = raw.map((row) => row.map((probability) => probability / rawMass));

  return {
    matrix,
    maxGoals,
    rawMass,
    truncationMass: Math.max(0, 1 - rawMass),
  };
}

/**
 * Calibración post-hoc sobre la matriz de marcadores: eleva cada probabilidad a
 * `exponent` y renormaliza. Con `exponent < 1` la distribución se aplana
 * (menos confianza en los marcadores favoritos); con `exponent > 1` se agudiza.
 * Al aplicarse a la matriz completa, todos los mercados derivados siguen siendo
 * coherentes entre sí (no se recalibra 1X2 por separado).
 */
export function applyExponent(matrix, exponent) {
  if (typeof exponent !== 'number' || !Number.isFinite(exponent) || exponent <= 0) {
    throw new Error('El exponente de calibración debe ser un número positivo');
  }
  if (exponent === 1) return matrix;

  let mass = 0;
  const powered = matrix.map((row) =>
    row.map((probability) => {
      const value = Math.pow(probability, exponent);
      mass += value;
      return value;
    }),
  );

  if (!(mass > 0) || !Number.isFinite(mass)) {
    throw new Error('La matriz calibrada no tiene masa de probabilidad válida');
  }

  return powered.map((row) => row.map((value) => value / mass));
}

/**
 * Calibración por selección/resultado: multiplica cada celda de la matriz por
 * el peso de su resultado (victoria local, empate o victoria visitante) y
 * renormaliza. Es equivalente a recalibrar las tres probabilidades de 1X2 con
 * pesos y renormalizar, pero al aplicarse sobre toda la matriz los demás
 * mercados derivados siguen siendo coherentes con 1X2.
 */
export function applyOutcomeWeights(matrix, weights) {
  for (const key of ['home', 'draw', 'away']) {
    const value = weights?.[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new Error('Cada peso de resultado debe ser un número positivo');
    }
  }

  let mass = 0;
  const weighted = matrix.map((row, homeGoals) =>
    row.map((probability, awayGoals) => {
      const key = homeGoals > awayGoals ? 'home' : homeGoals === awayGoals ? 'draw' : 'away';
      const value = probability * weights[key];
      mass += value;
      return value;
    }),
  );

  if (!(mass > 0) || !Number.isFinite(mass)) {
    throw new Error('La matriz ponderada no tiene masa de probabilidad válida');
  }

  return weighted.map((row) => row.map((value) => value / mass));
}

/**
 * Corrección Dixon-Coles: ajusta la dependencia entre los goles de ambos equipos
 * en los marcadores bajos (0-0, 1-0, 0-1, 1-1), que un Poisson independiente
 * infravalora. `rho` es el parámetro de dependencia; `rho = 0` devuelve la
 * matriz sin cambios. Tras aplicar los factores se renormaliza la matriz.
 *
 * Referencia: Dixon & Coles (1997). El factor τ se aplica solo a esas cuatro
 * celdas; el resto de la distribución queda igual salvo la normalización.
 */
export function applyDixonColes(matrix, { lambdaHome, lambdaAway, rho } = {}) {
  if (typeof rho !== 'number' || !Number.isFinite(rho)) {
    throw new Error('El parámetro rho de Dixon-Coles debe ser un número finito');
  }
  if (
    typeof lambdaHome !== 'number' ||
    typeof lambdaAway !== 'number' ||
    !(lambdaHome > 0) ||
    !(lambdaAway > 0)
  ) {
    throw new Error('Dixon-Coles necesita goles esperados positivos');
  }
  if (rho === 0) return matrix;

  const factors = {
    '0,0': 1 - lambdaHome * lambdaAway * rho,
    '0,1': 1 + lambdaHome * rho,
    '1,0': 1 + lambdaAway * rho,
    '1,1': 1 - rho,
  };

  for (const [key, factor] of Object.entries(factors)) {
    if (!(factor > 0)) {
      throw new Error(`rho = ${rho} produce una probabilidad negativa en la celda ${key}`);
    }
  }

  let mass = 0;
  const adjusted = matrix.map((row, homeGoals) =>
    row.map((probability, awayGoals) => {
      const factor = factors[`${homeGoals},${awayGoals}`] ?? 1;
      const value = probability * factor;
      mass += value;
      return value;
    }),
  );

  return adjusted.map((row) => row.map((value) => value / mass));
}

/** Deriva los mercados del MVP a partir de la matriz de marcadores. */export function deriveMarkets(matrix) {
  let home = 0;
  let draw = 0;
  let away = 0;
  let over25 = 0;
  let bothScore = 0;

  matrix.forEach((row, homeGoals) => {
    row.forEach((probability, awayGoals) => {
      if (homeGoals > awayGoals) home += probability;
      else if (homeGoals === awayGoals) draw += probability;
      else away += probability;

      if (homeGoals + awayGoals >= 3) over25 += probability;
      if (homeGoals >= 1 && awayGoals >= 1) bothScore += probability;
    });
  });

  return {
    matchResult: { home, draw, away },
    doubleChance: {
      homeOrDraw: home + draw,
      homeOrAway: home + away,
      drawOrAway: draw + away,
    },
    overUnder25: { over: over25, under: 1 - over25 },
    bothTeamsScore: { yes: bothScore, no: 1 - bothScore },
  };
}

/** Marcadores más probables, útil para la UI. */
export function topScores(matrix, limit = 5) {
  const scores = [];

  matrix.forEach((row, home) => {
    row.forEach((probability, away) => {
      scores.push({ home, away, probability });
    });
  });

  return scores.sort((a, b) => b.probability - a.probability).slice(0, limit);
}

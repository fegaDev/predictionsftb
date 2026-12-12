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

/** Deriva los mercados del MVP a partir de la matriz de marcadores. */
export function deriveMarkets(matrix) {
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

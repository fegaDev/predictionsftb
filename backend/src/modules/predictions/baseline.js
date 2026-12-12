/**
 * Línea base: frecuencias históricas de resultados de la competición.
 * Se usa como referencia para comprobar si el Poisson aporta algo (Fase 4).
 * Suavizado de Laplace para evitar probabilidades de 0 en muestras pequeñas.
 */
export const BASELINE_MODEL = {
  id: 'baseline-frequencies',
  version: '0.1.0',
  config: { method: 'laplace', smoothing: 3, markets: ['match_result'] },
};

export function frequencyBaseline(matches) {
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;

  for (const match of matches) {
    if (match.homeGoals > match.awayGoals) homeWins += 1;
    else if (match.homeGoals === match.awayGoals) draws += 1;
    else awayWins += 1;
  }

  const sampleSize = matches.length;
  const denominator = sampleSize + 3;

  return {
    matchResult: {
      home: (homeWins + 1) / denominator,
      draw: (draws + 1) / denominator,
      away: (awayWins + 1) / denominator,
    },
    sampleSize,
    counts: { homeWins, draws, awayWins },
  };
}

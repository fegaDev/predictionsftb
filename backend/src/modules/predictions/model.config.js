/**
 * Configuración explícita del modelo. Cambiar cualquiera de estos valores
 * obliga a subir `version` y a documentarlo en docs/MODEL_CARD.md, porque las
 * predicciones deben poder reproducirse con la misma configuración.
 */
export const MODEL = {
  id: 'poisson-1x2',
  version: '0.1.0',
  /** Máximo de goles por equipo en la matriz de marcadores. */
  maxGoals: 10,
  /** "Partidos equivalentes" de regularización hacia la media de la liga. */
  shrinkageMatches: 3,
  /** Mínimo de partidos finalizados de la competición para predecir. */
  minCompetitionMatches: 20,
  /** Mínimo de partidos finalizados por equipo para predecir. */
  minTeamMatches: 4,
  /** Límites de goles esperados para evitar valores absurdos. */
  minLambda: 0.15,
  maxLambda: 5,
  /** Masa de probabilidad truncada a partir de la cual se emite un aviso. */
  truncationWarnThreshold: 0.01,
  /**
   * Parámetro de dependencia de Dixon-Coles (ver `applyDixonColes`). 0 = sin
   * corrección. Se ajusta con `npm run fit:rho` y se valida fuera de muestra.
   */
  rho: 0,
  /**
   * Exponente de calibración sobre la matriz de marcadores (ver
   * `applyExponent` en poisson.js). 1 = sin calibrar. Se ajusta fuera de
   * muestra con `npm run calibrate` y se documenta en docs/MODEL_CARD.md.
   */
  calibrationExponent: 1,
};

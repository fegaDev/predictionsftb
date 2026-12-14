import { env } from '../../config/env.js';
import { createFootballDataProvider } from './adapter.js';

/** Convierte "PL, PD, SA" en ["PL", "PD", "SA"], sin entradas vacías. */
export function parseCompetitionIds(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Construye el proveedor a partir del entorno. No se ejecuta al importar: sin
 * clave o sin competiciones falla con un mensaje explícito.
 */
export function createFootballDataProviderFromEnv({ fetchImpl, sleepImpl } = {}) {
  return createFootballDataProvider({
    apiKey: env.FOOTBALL_DATA_KEY,
    baseUrl: env.FOOTBALL_DATA_BASE_URL,
    competitionIds: parseCompetitionIds(env.FOOTBALL_DATA_COMPETITION_IDS),
    season: env.FOOTBALL_DATA_SEASON,
    minIntervalMs: env.FOOTBALL_DATA_MIN_INTERVAL_MS,
    fetchImpl,
    sleepImpl,
  });
}

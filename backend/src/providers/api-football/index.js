import { env } from '../../config/env.js';
import { createApiFootballProvider } from './adapter.js';

/** Convierte "281, 140" en [281, 140], ignorando entradas vacías. */
export function parseLeagueIds(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
}

/**
 * Construye el proveedor real a partir de variables de entorno. Falla con un
 * mensaje explícito si falta configuración; no se ejecuta al importar.
 */
export function createApiFootballProviderFromEnv({ fetchImpl } = {}) {
  return createApiFootballProvider({
    apiKey: env.API_FOOTBALL_KEY,
    baseUrl: env.API_FOOTBALL_BASE_URL,
    leagueIds: parseLeagueIds(env.API_FOOTBALL_LEAGUE_IDS),
    season: env.API_FOOTBALL_SEASON,
    fetchImpl,
  });
}

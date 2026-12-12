import { SYNTHETIC_LEAGUES, SYNTHETIC_MATCHES, SYNTHETIC_SOURCE } from './fixtures.js';

function uniqueBy(items, key) {
  const seen = new Map();
  for (const item of items) {
    const value = key(item);
    if (!seen.has(value)) seen.set(value, item);
  }
  return [...seen.values()];
}

/**
 * Adaptador del proveedor sintético. Cumple el mismo contrato que un proveedor
 * real: devuelve datos en su formato y la normalización se hace aparte.
 * Se declara `async` para poder sustituirlo por un adaptador HTTP sin cambiar
 * el resto del sistema.
 */
export const syntheticProvider = {
  name: SYNTHETIC_SOURCE,

  async fetchCompetitions() {
    return SYNTHETIC_LEAGUES.map((league) => ({ ...league }));
  },

  async fetchTeams() {
    const teams = SYNTHETIC_MATCHES.flatMap((item) => [item.teams.home, item.teams.away]);
    return uniqueBy(teams, (team) => team.id).map((team) => ({ ...team }));
  },

  async fetchMatches() {
    return SYNTHETIC_MATCHES.map((item) => structuredClone(item));
  },
};

import { DEFAULT_API_FOOTBALL_BASE_URL, createApiFootballClient } from './client.js';

/**
 * Adaptador de API-Football al contrato interno de proveedores.
 *
 * Devuelve datos en el mismo formato que el proveedor sintético, de modo que
 * `modules/ingest/normalize.js` valide y normalice ambos por igual. Los
 * identificadores numéricos del proveedor se convierten a string porque el
 * esquema interno los trata como referencias opacas.
 *
 * Nada de esto se ejecuta al importar el módulo: la clave solo se exige al
 * construir el proveedor. Así el resto de la aplicación sigue funcionando sin
 * proveedor real.
 */

export const API_FOOTBALL_SOURCE = 'api-football';

/**
 * Códigos de API-Football que el normalizador interno no reconoce.
 * Se mapean al estado interno más cercano y se documenta el criterio.
 */
const STATUS_FALLBACK = {
  LIVE: '1H', // marcador en vivo sin minuto fiable
  BT: 'HT', // descanso
  SUSP: 'PST',
  INT: 'PST',
  AWD: 'FT', // adjudicado: se usa el marcador oficial si existe
  WO: 'FT', // walkover
};

function mapStatusShort(short, goals) {
  const code = String(short ?? '').toUpperCase();
  const mapped = STATUS_FALLBACK[code] ?? code;

  // Un "adjudicado/walkover" sin marcador no puede tratarse como finalizado.
  if ((code === 'AWD' || code === 'WO') && (goals?.home === null || goals?.away === null)) {
    return 'CANC';
  }

  return mapped;
}

function toCompetition(raw) {
  return {
    id: String(raw.league.id),
    name: raw.league.name,
    country: raw.league.country ?? null,
  };
}

function toTeam(raw) {
  return {
    id: String(raw.team.id),
    name: raw.team.name,
  };
}

function toMatch(raw) {
  const goals = {
    home: raw.goals?.home ?? null,
    away: raw.goals?.away ?? null,
  };

  return {
    fixture: {
      id: String(raw.fixture.id),
      date: raw.fixture.date,
      status: { short: mapStatusShort(raw.fixture.status?.short, goals) },
    },
    league: {
      id: String(raw.league.id),
      season: raw.league.season ?? undefined,
    },
    teams: {
      home: toTeam({ team: raw.teams.home }),
      away: toTeam({ team: raw.teams.away }),
    },
    goals,
  };
}

export function createApiFootballProvider({
  apiKey,
  baseUrl = DEFAULT_API_FOOTBALL_BASE_URL,
  leagueIds,
  season,
  fetchImpl,
  timeoutMs,
  maxRetries,
  retryDelayMs,
} = {}) {
  const ids = (leagueIds ?? []).map(Number).filter((id) => Number.isInteger(id) && id > 0);

  if (ids.length === 0) {
    throw new Error(
      'Configura al menos una liga en API_FOOTBALL_LEAGUE_IDS (por ejemplo "281,140").',
    );
  }
  if (!Number.isInteger(season) || season < 1900) {
    throw new Error('Configura API_FOOTBALL_SEASON con un año válido (por ejemplo 2026).');
  }

  const client = createApiFootballClient({
    apiKey,
    baseUrl,
    fetchImpl,
    timeoutMs,
    maxRetries,
    retryDelayMs,
  });

  return {
    name: API_FOOTBALL_SOURCE,

    async fetchCompetitions() {
      const competitions = [];
      for (const leagueId of ids) {
        const body = await client.request('/leagues', { id: leagueId });
        for (const item of body?.response ?? []) {
          competitions.push(toCompetition(item));
        }
      }
      return competitions;
    },

    async fetchTeams() {
      const teams = [];
      for (const leagueId of ids) {
        const body = await client.request('/teams', { league: leagueId, season });
        for (const item of body?.response ?? []) {
          teams.push(toTeam(item));
        }
      }
      return teams;
    },

    async fetchMatches() {
      const matches = [];
      for (const leagueId of ids) {
        const body = await client.request('/fixtures', { league: leagueId, season });
        for (const item of body?.response ?? []) {
          matches.push(toMatch(item));
        }
      }
      return matches;
    },
  };
}

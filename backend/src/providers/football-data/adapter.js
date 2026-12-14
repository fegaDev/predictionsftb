import {
  DEFAULT_FOOTBALL_DATA_BASE_URL,
  createFootballDataClient,
} from './client.js';

/**
 * Adaptador de football-data.org (API v4) al contrato interno de proveedores.
 *
 * Estrategia: una petición de partidos por competición y temporada. A partir de
 * ella se derivan competiciones y equipos, de modo que sus identificadores
 * coinciden exactamente con los que referencian los partidos y la ingesta no
 * falla por equipos que no aparecen en una lista aparte.
 *
 * El plan gratuito limita a 12 competiciones y 10 peticiones/minuto; el cliente
 * espacia las llamadas. No se hacen llamadas al importar el módulo.
 */

export const FOOTBALL_DATA_SOURCE = 'football-data';

/** Códigos de estado de football-data.org → códigos que entiende el normalizador. */
const STATUS_MAP = {
  SCHEDULED: 'NS',
  TIMED: 'NS',
  IN_PLAY: '1H',
  PAUSED: 'HT',
  FINISHED: 'FT',
  POSTPONED: 'PST',
  SUSPENDED: 'PST',
  CANCELLED: 'CANC',
  AWARDED: 'FT',
};

function mapStatus(status, score) {
  const code = STATUS_MAP[String(status).toUpperCase()];
  if (!code) {
    throw new Error(`Estado de football-data.org desconocido: "${status}"`);
  }

  // Un partido adjudicado sin marcador no puede tratarse como finalizado.
  if (code === 'FT' && String(status).toUpperCase() === 'AWARDED') {
    if (score.home === null || score.away === null) return 'CANC';
  }

  return code;
}

function fullTimeScore(raw) {
  const fullTime = raw.score?.fullTime ?? {};
  return {
    home: Number.isInteger(fullTime.home) ? fullTime.home : null,
    away: Number.isInteger(fullTime.away) ? fullTime.away : null,
  };
}

function validTeam(team) {
  return team && team.id !== undefined && team.id !== null && typeof team.name === 'string';
}

function toMatch(raw, skipped) {
  if (!validTeam(raw.homeTeam) || !validTeam(raw.awayTeam)) {
    skipped.count += 1;
    return null;
  }

  const score = fullTimeScore(raw);

  return {
    fixture: {
      id: String(raw.id),
      date: raw.utcDate,
      status: { short: mapStatus(raw.status, score) },
    },
    league: {
      id: String(raw.competition.id),
      season: raw.season?.startDate
        ? Number(String(raw.season.startDate).slice(0, 4))
        : undefined,
    },
    teams: {
      home: { id: String(raw.homeTeam.id), name: raw.homeTeam.name },
      away: { id: String(raw.awayTeam.id), name: raw.awayTeam.name },
    },
    goals: score,
  };
}

function uniqueBy(items, key) {
  const seen = new Map();
  for (const item of items) {
    if (!seen.has(key(item))) seen.set(key(item), item);
  }
  return [...seen.values()];
}

export function createFootballDataProvider({
  apiKey,
  baseUrl = DEFAULT_FOOTBALL_DATA_BASE_URL,
  competitionIds,
  season,
  fetchImpl,
  timeoutMs,
  maxRetries,
  retryDelayMs,
  minIntervalMs,
  sleepImpl,
} = {}) {
  const ids = (competitionIds ?? [])
    .map((id) => String(id).trim())
    .filter(Boolean);

  if (ids.length === 0) {
    throw new Error(
      'Configura al menos una competición en FOOTBALL_DATA_COMPETITION_IDS (por ejemplo "PL,PD,SA").',
    );
  }

  let seasonYear = season;
  if (seasonYear !== undefined && seasonYear !== null) {
    const parsed = Number(seasonYear);
    if (!Number.isInteger(parsed) || parsed < 1900) {
      throw new Error('FOOTBALL_DATA_SEASON debe ser un año válido (por ejemplo 2026).');
    }
    seasonYear = parsed;
  }

  const client = createFootballDataClient({
    apiKey,
    baseUrl,
    fetchImpl,
    timeoutMs,
    maxRetries,
    retryDelayMs,
    minIntervalMs,
    sleepImpl,
  });

  const seasonCache = new Map();
  const competitionMeta = new Map();
  const skipped = { count: 0 };
  let matchesPromise = null;

  async function resolveSeason(competitionId) {
    if (seasonYear) return seasonYear;
    if (seasonCache.has(competitionId)) return seasonCache.get(competitionId);

    const body = await client.request(`/competitions/${competitionId}`);
    const startDate = body?.currentSeason?.startDate;
    const year = startDate ? Number(String(startDate).slice(0, 4)) : null;

    if (!Number.isInteger(year)) {
      throw new Error(
        `football-data.org no informó una temporada actual para "${competitionId}". ` +
          'Configura FOOTBALL_DATA_SEASON.',
      );
    }

    seasonCache.set(competitionId, year);
    return year;
  }

  async function loadMatches() {
    if (matchesPromise) return matchesPromise;

    matchesPromise = (async () => {
      const matches = [];

      for (const competitionId of ids) {
        const year = await resolveSeason(competitionId);
        const body = await client.request(`/competitions/${competitionId}/matches`, {
          season: year,
        });

        for (const raw of body?.matches ?? []) {
          const competitionIdValue = String(raw.competition.id);
          if (!competitionMeta.has(competitionIdValue)) {
            competitionMeta.set(competitionIdValue, {
              id: competitionIdValue,
              name: raw.competition.name ?? raw.competition.code ?? competitionIdValue,
              country: raw.area?.name ?? null,
            });
          }

          const match = toMatch(raw, skipped);
          if (match) matches.push(match);
        }
      }

      return matches;
    })().catch((error) => {
      matchesPromise = null;
      throw error;
    });

    return matchesPromise;
  }

  return {
    name: FOOTBALL_DATA_SOURCE,

    /** Partidos incompletos (equipos TBD) descartados durante la última carga. */
    get skippedMatches() {
      return skipped.count;
    },

    async fetchCompetitions() {
      await loadMatches();
      return [...competitionMeta.values()].map((competition) => ({ ...competition }));
    },

    async fetchTeams() {
      const matches = await loadMatches();
      const teams = matches.flatMap((match) => [match.teams.home, match.teams.away]);
      return uniqueBy(teams, (team) => team.id);
    },

    async fetchMatches() {
      return loadMatches();
    },
  };
}

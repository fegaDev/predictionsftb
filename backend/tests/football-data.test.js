import { describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { createFootballDataClient } from '../src/providers/football-data/client.js';
import { createFootballDataProvider } from '../src/providers/football-data/adapter.js';
import { normalizeMatch } from '../src/modules/ingest/normalize.js';
import { runMigrations } from '../src/database/migrate.js';
import { ingestProvider } from '../src/modules/ingest/ingest.service.js';

function jsonResponse(body, { ok = true, status = 200, statusText = 'OK' } = {}) {
  return { ok, status, statusText, json: async () => body };
}

const RAW_MATCH = {
  id: 123456,
  utcDate: '2026-12-12T15:00:00Z',
  status: 'FINISHED',
  competition: { id: 2014, code: 'PD', name: 'Primera Division' },
  area: { id: 2224, name: 'Spain' },
  season: { startDate: '2026-08-14', endDate: '2027-05-23' },
  homeTeam: { id: 86, name: 'Real Madrid' },
  awayTeam: { id: 81, name: 'FC Barcelona' },
  score: { fullTime: { home: 2, away: 1 } },
};

function matchesBody(matches = [RAW_MATCH]) {
  return jsonResponse({ matches });
}

function providerWith(fetchImpl, overrides = {}) {
  return createFootballDataProvider({
    apiKey: 'test-key',
    competitionIds: ['PD'],
    season: 2026,
    fetchImpl,
    retryDelayMs: 0,
    minIntervalMs: 0,
    ...overrides,
  });
}

describe('cliente de football-data.org', () => {
  it('envía la clave en X-Auth-Token y los parámetros en la URL', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ matches: [] }));
    const client = createFootballDataClient({ apiKey: 'secret', fetchImpl });

    await client.request('/competitions/PD/matches', { season: 2026 });

    const [url, options] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('https://api.football-data.org/v4/competitions/PD/matches?season=2026');
    expect(options.headers['X-Auth-Token']).toBe('secret');
    expect(options.headers.Accept).toBe('application/json');
  });

  it('conserva el prefijo de la URL base aunque cambie', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}));
    const client = createFootballDataClient({
      apiKey: 'k',
      baseUrl: 'https://ejemplo.test/api/v4/',
      fetchImpl,
    });

    await client.request('/competitions/PL/matches', { season: 2026 });

    expect(String(fetchImpl.mock.calls[0][0])).toBe(
      'https://ejemplo.test/api/v4/competitions/PL/matches?season=2026',
    );
  });

  it('exige clave al construir el cliente', () => {
    expect(() => createFootballDataClient({ apiKey: '' })).toThrow(/FOOTBALL_DATA_KEY/);
  });

  it('respeta el intervalo mínimo entre peticiones', async () => {
    let clock = 0;
    const waits = [];
    const fetchImpl = vi.fn(async () => jsonResponse({ matches: [] }));
    const client = createFootballDataClient({
      apiKey: 'k',
      fetchImpl,
      minIntervalMs: 6_000,
      now: () => clock,
      sleepImpl: async (ms) => {
        waits.push(ms);
        clock += ms;
      },
    });

    await client.request('/a');
    await client.request('/b');

    expect(waits).toEqual([6_000]);
  });

  it('reintenta 503 y termina con éxito', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { ok: false, status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ matches: [] }));

    const client = createFootballDataClient({
      apiKey: 'k',
      fetchImpl,
      retryDelayMs: 0,
      minIntervalMs: 0,
    });
    const body = await client.request('/x');

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(body).toEqual({ matches: [] });
  });

  it('propaga el mensaje de error del proveedor', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        { message: 'You do not have access to this competition.' },
        { ok: false, status: 403, statusText: 'Forbidden' },
      ),
    );
    const client = createFootballDataClient({ apiKey: 'k', fetchImpl });

    await expect(client.request('/x')).rejects.toThrow(/do not have access/);
  });
});

describe('adaptador de football-data.org', () => {
  it('exige competiciones y valida la temporada', () => {
    expect(() => createFootballDataProvider({ apiKey: 'k', competitionIds: [] })).toThrow(
      /FOOTBALL_DATA_COMPETITION_IDS/,
    );
    expect(() =>
      createFootballDataProvider({ apiKey: 'k', competitionIds: ['PD'], season: 'ayer' }),
    ).toThrow(/FOOTBALL_DATA_SEASON/);
  });

  it('mapea un partido y el normalizador lo acepta', async () => {
    const fetchImpl = vi.fn(async () => matchesBody());
    const provider = providerWith(fetchImpl);

    const [match] = await provider.fetchMatches();
    const normalized = normalizeMatch(match, { source: 'football-data' });

    expect(normalized).toMatchObject({
      externalRef: '123456',
      competitionRef: '2014',
      homeTeamRef: '86',
      awayTeamRef: '81',
      status: 'finished',
      homeGoals: 2,
      awayGoals: 1,
      season: '2026',
    });
    expect(normalized.kickoffAt).toBe('2026-12-12T15:00:00.000Z');
  });

  it('deriva competiciones y equipos de los partidos sin llamadas extra', async () => {
    const fetchImpl = vi.fn(async () => matchesBody());
    const provider = providerWith(fetchImpl);

    const [competition] = await provider.fetchCompetitions();
    const teams = await provider.fetchTeams();
    await provider.fetchMatches();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(competition).toEqual({ id: '2014', name: 'Primera Division', country: 'Spain' });
    expect(teams).toEqual([
      { id: '86', name: 'Real Madrid' },
      { id: '81', name: 'FC Barcelona' },
    ]);
  });

  it('resuelve la temporada actual si no está configurada', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (String(url).includes('/competitions/PD/matches')) return matchesBody();
      return jsonResponse({
        id: 2014,
        currentSeason: { startDate: '2026-08-14', endDate: '2027-05-23' },
      });
    });

    const provider = providerWith(fetchImpl, { season: undefined });
    await provider.fetchMatches();

    const urls = fetchImpl.mock.calls.map(([url]) => String(url));
    expect(urls[0]).toContain('/competitions/PD');
    expect(urls[0]).not.toContain('/matches');
    expect(urls[1]).toContain('/competitions/PD/matches?season=2026');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('traduce estados y protege adjudicados sin marcador', () => {
    const cases = [
      ['SCHEDULED', null, null, 'scheduled'],
      ['TIMED', null, null, 'scheduled'],
      ['IN_PLAY', 1, 0, 'live'],
      ['PAUSED', 1, 0, 'live'],
      ['FINISHED', 2, 1, 'finished'],
      ['POSTPONED', null, null, 'postponed'],
      ['SUSPENDED', null, null, 'postponed'],
      ['CANCELLED', null, null, 'cancelled'],
      ['AWARDED', 3, 0, 'finished'],
      ['AWARDED', null, null, 'cancelled'],
    ];

    return Promise.all(
      cases.map(async ([status, home, away, expected]) => {
        const raw = {
          ...RAW_MATCH,
          status,
          score: { fullTime: { home, away } },
        };
        const fetchImpl = vi.fn(async () => matchesBody([raw]));
        const [match] = await providerWith(fetchImpl).fetchMatches();
        const normalized = normalizeMatch(match, { source: 'football-data' });
        expect(normalized.status).toBe(expected);
      }),
    );
  });

  it('descarta partidos con equipos TBD y lo contabiliza', async () => {
    const tbd = {
      ...RAW_MATCH,
      id: 999,
      homeTeam: { id: null, name: null },
      awayTeam: { id: null, name: null },
    };
    const fetchImpl = vi.fn(async () => matchesBody([RAW_MATCH, tbd]));
    const provider = providerWith(fetchImpl);

    const matches = await provider.fetchMatches();

    expect(matches).toHaveLength(1);
    expect(provider.skippedMatches).toBe(1);
  });

  it('es compatible con la ingesta real en SQLite', async () => {
    const fetchImpl = vi.fn(async () => matchesBody());
    const provider = providerWith(fetchImpl);
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    runMigrations(db);

    try {
      const result = await ingestProvider(db, provider);
      expect(result).toEqual({ competitions: 1, teams: 2, matches: 1 });

      const stored = db
        .prepare(
          `SELECT m.home_goals, m.away_goals, m.status, m.season,
                  c.name AS competition, home.name AS home, away.name AS away
           FROM matches m
           JOIN competitions c ON c.id = m.competition_id
           JOIN teams home ON home.id = m.home_team_id
           JOIN teams away ON away.id = m.away_team_id`,
        )
        .get();

      expect(stored).toEqual({
        home_goals: 2,
        away_goals: 1,
        status: 'finished',
        season: '2026',
        competition: 'Primera Division',
        home: 'Real Madrid',
        away: 'FC Barcelona',
      });
    } finally {
      db.close();
    }
  });
});

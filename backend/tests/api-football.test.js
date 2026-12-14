import { describe, expect, it, vi } from 'vitest';
import { createApiFootballClient } from '../src/providers/api-football/client.js';
import { createApiFootballProvider } from '../src/providers/api-football/adapter.js';
import { normalizeMatch } from '../src/modules/ingest/normalize.js';

function jsonResponse(body, { ok = true, status = 200, statusText = 'OK' } = {}) {
  return {
    ok,
    status,
    statusText,
    json: async () => body,
  };
}

const RAW_FIXTURE = {
  fixture: {
    id: 12345,
    date: '2026-12-12T15:00:00+00:00',
    status: { short: 'FT' },
  },
  league: { id: 281, season: 2026 },
  teams: {
    home: { id: 100, name: 'Local FC' },
    away: { id: 200, name: 'Visitante FC' },
  },
  goals: { home: 2, away: 1 },
};

function providerWith(fetchImpl) {
  return createApiFootballProvider({
    apiKey: 'test-key',
    leagueIds: [281],
    season: 2026,
    fetchImpl,
    retryDelayMs: 0,
  });
}

describe('cliente de API-Football', () => {
  it('envía la clave en la cabecera y los parámetros en la URL', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ response: [] }));
    const client = createApiFootballClient({ apiKey: 'secret', fetchImpl });

    await client.request('/fixtures', { league: 281, season: 2026 });

    const [url, options] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain('/fixtures?league=281&season=2026');
    expect(options.headers['x-apisports-key']).toBe('secret');
    expect(options.headers.Accept).toBe('application/json');
  });

  it('no exige clave al importar, pero sí al construir el cliente', () => {
    expect(() => createApiFootballClient({ apiKey: '' })).toThrow(/API_FOOTBALL_KEY/);
  });

  it('reintenta errores transitorios y luego tiene éxito', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, { ok: false, status: 503, statusText: 'Service Unavailable' }))
      .mockResolvedValueOnce(jsonResponse({ response: [{ ok: true }] }));

    const client = createApiFootballClient({ apiKey: 'k', fetchImpl, retryDelayMs: 0 });
    const body = await client.request('/leagues', { id: 281 });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(body.response).toHaveLength(1);
  });

  it('propaga los errores del proveedor', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ errors: { token: 'Invalid API key' } }),
    );
    const client = createApiFootballClient({ apiKey: 'k', fetchImpl });

    await expect(client.request('/leagues', { id: 281 })).rejects.toThrow(/Invalid API key/);
  });

  it('deja de reintentar y falla tras el máximo de intentos', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, { ok: false, status: 503 }));
    const client = createApiFootballClient({ apiKey: 'k', fetchImpl, maxRetries: 1, retryDelayMs: 0 });

    await expect(client.request('/fixtures')).rejects.toThrow(/503/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('adaptador de API-Football', () => {
  it('exige configuración mínima sin hacer llamadas', () => {
    expect(() => createApiFootballProvider({ apiKey: 'k', leagueIds: [], season: 2026 })).toThrow(
      /API_FOOTBALL_LEAGUE_IDS/,
    );
    expect(() =>
      createApiFootballProvider({ apiKey: 'k', leagueIds: [281], season: undefined }),
    ).toThrow(/API_FOOTBALL_SEASON/);
  });

  it('mapea fixtures al formato interno y el normalizador los acepta', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ response: [RAW_FIXTURE] }));
    const provider = providerWith(fetchImpl);

    const [match] = await provider.fetchMatches();
    const normalized = normalizeMatch(match, { source: 'api-football' });

    expect(normalized).toMatchObject({
      externalRef: '12345',
      competitionRef: '281',
      homeTeamRef: '100',
      awayTeamRef: '200',
      status: 'finished',
      homeGoals: 2,
      awayGoals: 1,
    });
    expect(normalized.kickoffAt).toBe('2026-12-12T15:00:00.000Z');
  });

  it('mapea competiciones y equipos con identificadores string', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (String(url).includes('/leagues')) {
        return jsonResponse({
          response: [{ league: { id: 281, name: 'Liga 1', country: 'Perú' } }],
        });
      }
      return jsonResponse({ response: [{ team: { id: 100, name: 'Local FC' } }] });
    });
    const provider = providerWith(fetchImpl);

    expect(await provider.fetchCompetitions()).toEqual([
      { id: '281', name: 'Liga 1', country: 'Perú' },
    ]);
    expect(await provider.fetchTeams()).toEqual([{ id: '100', name: 'Local FC' }]);
  });

  it('traduce estados no reconocidos y protege datos incompletos', async () => {
    const statuses = [
      ['SUSP', { home: null, away: null }, 'postponed'],
      ['LIVE', { home: 1, away: 0 }, 'live'],
      ['AWD', { home: 3, away: 0 }, 'finished'],
      ['WO', { home: null, away: null }, 'cancelled'],
    ];

    for (const [short, goals, expected] of statuses) {
      const raw = {
        ...RAW_FIXTURE,
        fixture: { ...RAW_FIXTURE.fixture, status: { short } },
        goals,
      };
      const fetchImpl = vi.fn(async () => jsonResponse({ response: [raw] }));
      const [match] = await providerWith(fetchImpl).fetchMatches();
      const normalized = normalizeMatch(match, { source: 'api-football' });

      expect(normalized.status).toBe(expected);
    }
  });
});

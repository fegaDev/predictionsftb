import { describe, expect, it } from 'vitest';
import {
  normalizeCompetition,
  normalizeMatch,
  normalizeStatus,
  normalizeTeam,
} from '../src/modules/ingest/normalize.js';

function rawMatch(overrides = {}) {
  return {
    fixture: {
      id: 'ext-1',
      date: '2026-12-12T15:00:00-05:00',
      status: { short: 'FT' },
    },
    league: { id: 'ext-comp', season: 2026 },
    teams: {
      home: { id: 'ext-home', name: 'Local FC' },
      away: { id: 'ext-away', name: 'Visitante FC' },
    },
    goals: { home: 2, away: 1 },
    ...overrides,
  };
}

describe('normalización de proveedor', () => {
  it('mapea los códigos de estado a los estados internos', () => {
    expect(normalizeStatus('NS')).toBe('scheduled');
    expect(normalizeStatus('FT')).toBe('finished');
    expect(normalizeStatus('2H')).toBe('live');
    expect(normalizeStatus('PST')).toBe('postponed');
    expect(normalizeStatus('CANC')).toBe('cancelled');
  });

  it('falla ante un código de estado desconocido', () => {
    expect(() => normalizeStatus('XYZ')).toThrow(/desconocido/i);
  });

  it('normaliza competición y equipo recortando espacios', () => {
    expect(
      normalizeCompetition({ id: 'c1', name: '  Liga  ', country: 'Perú' }, { source: 's' }),
    ).toEqual({ externalRef: 'c1', name: 'Liga', country: 'Perú', source: 's' });

    expect(normalizeTeam({ id: 't1', name: ' Club ' }, { source: 's' })).toEqual({
      externalRef: 't1',
      name: 'Club',
      source: 's',
    });
  });

  it('convierte la fecha del proveedor a ISO UTC', () => {
    const match = normalizeMatch(rawMatch(), { source: 'synthetic' });
    expect(match.kickoffAt).toBe('2026-12-12T20:00:00.000Z');
    expect(match.season).toBe('2026');
  });

  it('exige marcador completo en partidos finalizados', () => {
    expect(() =>
      normalizeMatch(
        rawMatch({ fixture: { id: 'x', date: '2026-12-12T15:00:00Z', status: { short: 'FT' } }, goals: { home: null, away: null } }),
        { source: 'synthetic' },
      ),
    ).toThrow(/sin marcador/i);
  });

  it('descarta el marcador en estados no jugados', () => {
    const match = normalizeMatch(
      rawMatch({ fixture: { id: 'x', date: '2026-12-12T15:00:00Z', status: { short: 'CANC' } }, goals: { home: 3, away: 2 } }),
      { source: 'synthetic' },
    );
    expect(match.status).toBe('cancelled');
    expect(match.homeGoals).toBeNull();
    expect(match.awayGoals).toBeNull();
  });

  it('rechaza un partido con el mismo equipo en ambos lados', () => {
    expect(() =>
      normalizeMatch(
        rawMatch({
          teams: { home: { id: 't', name: 'A' }, away: { id: 't', name: 'A' } },
          fixture: { id: 'x', date: '2026-12-12T15:00:00Z', status: { short: 'NS' } },
        }),
        { source: 'synthetic' },
      ),
    ).toThrow(/mismo equipo/i);
  });
});

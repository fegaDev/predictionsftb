import { z } from 'zod';

/** Códigos de estado habituales de proveedores → estados internos del sistema. */
const STATUS_BY_CODE = {
  NS: 'scheduled',
  TBD: 'scheduled',
  '1H': 'live',
  '2H': 'live',
  HT: 'live',
  ET: 'live',
  P: 'live',
  FT: 'finished',
  AET: 'finished',
  PEN: 'finished',
  PST: 'postponed',
  CANC: 'cancelled',
  ABD: 'cancelled',
};

const rawCompetitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  country: z.string().trim().min(1).nullish(),
});

const rawTeamSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
});

const rawMatchSchema = z.object({
  fixture: z.object({
    id: z.string().min(1),
    date: z.iso.datetime({ offset: true }),
    status: z.object({ short: z.string().min(1) }),
  }),
  league: z.object({
    id: z.string().min(1),
    season: z.number().int().optional(),
  }),
  teams: z.object({
    home: rawTeamSchema,
    away: rawTeamSchema,
  }),
  goals: z
    .object({
      home: z.number().int().min(0).nullable(),
      away: z.number().int().min(0).nullable(),
    })
    .default({ home: null, away: null }),
});

export function normalizeStatus(code) {
  const status = STATUS_BY_CODE[String(code).toUpperCase()];
  if (!status) {
    throw new Error(`Estado de partido desconocido: "${code}"`);
  }
  return status;
}

export function normalizeCompetition(raw, { source }) {
  const parsed = rawCompetitionSchema.parse(raw);
  return {
    externalRef: parsed.id,
    name: parsed.name,
    country: parsed.country ?? null,
    source,
  };
}

export function normalizeTeam(raw, { source }) {
  const parsed = rawTeamSchema.parse(raw);
  return {
    externalRef: parsed.id,
    name: parsed.name,
    source,
  };
}

/**
 * Normaliza un partido del formato del proveedor al formato interno.
 * Reglas de integridad:
 *  - un partido finalizado debe traer ambos marcadores;
 *  - en estados no jugados (programado, aplazado, cancelado) el marcador se
 *    descarta para no arrastrar goles irrelevantes;
 *  - el estado se mapea a un enum explícito y un código desconocido falla.
 */
export function normalizeMatch(raw, { source, capturedAt = new Date() }) {
  const parsed = rawMatchSchema.parse(raw);
  const status = normalizeStatus(parsed.fixture.status.short);

  const homeGoals = parsed.goals.home;
  const awayGoals = parsed.goals.away;
  const keepsScore = status === 'finished' || status === 'live';

  if (status === 'finished' && (homeGoals === null || awayGoals === null)) {
    throw new Error(`Partido finalizado sin marcador completo: "${parsed.fixture.id}"`);
  }

  if (parsed.teams.home.id === parsed.teams.away.id) {
    throw new Error(`Partido con el mismo equipo local y visitante: "${parsed.fixture.id}"`);
  }

  return {
    externalRef: parsed.fixture.id,
    competitionRef: parsed.league.id,
    homeTeamRef: parsed.teams.home.id,
    awayTeamRef: parsed.teams.away.id,
    season: parsed.league.season === undefined ? null : String(parsed.league.season),
    kickoffAt: new Date(parsed.fixture.date).toISOString(),
    status,
    homeGoals: keepsScore ? homeGoals : null,
    awayGoals: keepsScore ? awayGoals : null,
    source,
    capturedAt: capturedAt.toISOString(),
  };
}

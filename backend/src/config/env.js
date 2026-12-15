import { z } from 'zod';
import { fileURLToPath } from 'node:url';

// Raíz del repositorio: permite un único .env en la raíz para todo el proyecto.
const ROOT_ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

try {
  process.loadEnvFile(ROOT_ENV_FILE);
} catch {
  // El .env es opcional: en producción se usan las variables del entorno real.
}

/** Raíz del paquete backend; las rutas relativas de .env se resuelven aquí. */
export const BACKEND_ROOT = fileURLToPath(new URL('../../', import.meta.url));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.string().min(1).default('./data/sports.db'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  DISPLAY_TIMEZONE: z.string().min(1).default('America/Lima'),
  // Proveedor real opcional. Sin clave, la aplicación funciona con fixtures.
  API_FOOTBALL_KEY: z.string().min(1).optional(),
  API_FOOTBALL_BASE_URL: z
    .string()
    .url()
    .default('https://v3.football.api-sports.io'),
  // Lista separada por comas, p. ej. "281,140". Se valida al construir el proveedor.
  API_FOOTBALL_LEAGUE_IDS: z.string().default(''),
  API_FOOTBALL_SEASON: z.coerce.number().int().min(1900).max(2100).optional(),
  // football-data.org (API v4). Plan gratuito: 12 competiciones y 10 req/min.
  FOOTBALL_DATA_KEY: z.string().min(1).optional(),
  FOOTBALL_DATA_BASE_URL: z.string().url().default('https://api.football-data.org/v4'),
  FOOTBALL_DATA_COMPETITION_IDS: z.string().default(''),
  FOOTBALL_DATA_SEASON: z.coerce.number().int().min(1900).max(2100).optional(),
  FOOTBALL_DATA_MIN_INTERVAL_MS: z.coerce.number().int().min(0).max(60_000).default(6_000),
  // Programador interno de refresco (arranque + semanal). Solo en producción.
  REFRESH_SCHEDULER: z.enum(['true', 'false']).default('false'),
  // Snapshot externo de la SQLite para hosts efímeros (Render free): URL de
  // descarga/subida y cabeceras JSON opcionales (p. ej. apikey/Authorization
  // de Supabase Storage). Vacío = sin snapshot.
  SNAPSHOT_URL: z.string().default(''),
  SNAPSHOT_HEADERS_JSON: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Configuración de entorno inválida:');
  for (const issue of parsed.error.issues) {
    console.error(`- ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;

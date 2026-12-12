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

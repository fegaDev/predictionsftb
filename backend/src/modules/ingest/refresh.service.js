import { mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { BACKEND_ROOT } from '../../config/env.js';
import { evaluatePending } from '../evaluation/evaluate.service.js';
import { ingestProvider } from './ingest.service.js';
import { backfillBacktest, freezeUpcomingMatches } from '../predictions/freeze.service.js';

/**
 * Conserva solo las `keep` copias más recientes en `backupDir` para que el
 * volumen no se llene con una copia semanal indefinida.
 */
function pruneBackups(backupDir, keep = 4) {
  try {
    const files = readdirSync(backupDir)
      .filter((name) => name.startsWith('sports-') && name.endsWith('.db'))
      .map((name) => ({ name, path: join(backupDir, name), mtime: statSync(join(backupDir, name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);

    for (const stale of files.slice(keep)) {
      unlinkSync(stale.path);
    }
  } catch {
    // Limpiar copias es una mejora: nunca debe tumbar el refresco.
  }
}

/**
 * Refresco completo y reproducible de la base activa:
 *
 *   1. Copia de seguridad previa (salvo que se desactive).
 *   2. Ingesta del proveedor configurado (temporada actual por competición).
 *   3. Backtest walk-forward incremental: solo se calculan los partidos
 *      finalizados que aún no tienen predicción congelada de esta versión.
 *   4. Congelación de predicciones "live" para los próximos partidos.
 *   5. Evaluación de las predicciones pendientes de partidos ya jugados.
 *
 * Devuelve un resumen de cada paso para CLI o para un job programado.
 */
export async function runRefresh(db, {
  provider,
  now = new Date(),
  backup = true,
  backupDir = join(BACKEND_ROOT, 'data/backups'),
} = {}) {
  if (!provider) {
    throw new Error('runRefresh necesita un proveedor de datos');
  }

  let backupPath = null;
  if (backup) {
    const stamp = now.toISOString().replace(/[:.]/g, '-');
    backupPath = join(backupDir, `sports-${stamp}.db`);
    mkdirSync(backupDir, { recursive: true });
    await db.backup(backupPath);
    pruneBackups(backupDir, 4);
  }

  const ingest = await ingestProvider(db, provider);
  const backtest = backfillBacktest(db, { now });
  const frozen = freezeUpcomingMatches(db, { now });
  const evaluations = evaluatePending(db, { now });

  return {
    backupPath,
    ingest,
    backtest,
    frozen,
    evaluations,
    generatedAt: now.toISOString(),
  };
}

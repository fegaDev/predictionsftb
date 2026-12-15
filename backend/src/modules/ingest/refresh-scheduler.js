import { dirname, join } from 'node:path';
import { resolveDatabaseFile } from '../../database/index.js';
import { runRefresh } from './refresh.service.js';
import { uploadSnapshot } from './snapshot.service.js';

/**
 * Programador interno de refresco para despliegues de un solo proceso
 * (p. ej. Fly.io con auto-stop):
 *
 * - Al arrancar (con un pequeño retraso para no competir con el primer
 *   arranque) y después cada `intervalMs`, comprueba la antigüedad de los
 *   datos mediante el máximo `updated_at` de los partidos.
 * - Si supera `maxAgeDays`, ejecuta `runRefresh` en segundo plano.
 * - Un bloqueo en memoria evita ejecuciones solapadas dentro del proceso.
 *   El despliegue soportado es una sola instancia (la SQLite así lo exige).
 *
 * Con auto-stop, el temporizador no corre mientras la máquina duerme; la
 * comprobación de arranque es la que recupera el refresco al despertar.
 */

export function getLastIngestAt(db) {
  const row = db.prepare('SELECT MAX(updated_at) AS last FROM matches').get();
  return row?.last ?? null;
}

export function isRefreshDue(lastIso, now = new Date(), maxAgeDays = 6) {
  if (!lastIso) return true;
  const last = new Date(lastIso).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last > maxAgeDays * 86_400_000;
}

export function backupDirForDatabase() {
  const databaseFile = resolveDatabaseFile();
  return join(dirname(databaseFile), 'backups');
}

export function startRefreshScheduler({
  db,
  providerFactory,
  backupDir = backupDirForDatabase(),
  snapshotUrl = '',
  snapshotHeaders = {},
  intervalMs = 24 * 60 * 60 * 1000,
  initialDelayMs = 10_000,
  maxAgeDays = 6,
  now = () => new Date(),
  logger = console,
} = {}) {
  if (typeof providerFactory !== 'function') {
    throw new Error('startRefreshScheduler necesita providerFactory');
  }

  let running = false;

  async function checkNow() {
    if (running) return { skipped: 'running' };

    const last = getLastIngestAt(db);
    if (!isRefreshDue(last, now(), maxAgeDays)) {
      return { skipped: 'fresh', last };
    }

    running = true;
    try {
      const result = await runRefresh(db, {
        provider: providerFactory(),
        now: now(),
        backup: true,
        backupDir,
      });
      logger.log(
        `Refresco programado completado: ${result.ingest.matches} partidos ingeridos, ` +
          `${result.backtest.inserted} probabilidades de backtest nuevas, ` +
          `${result.frozen.inserted} en vivo nuevas.`,
      );

      // Persistir el nuevo estado fuera del host efímero: sin esto, el
      // próximo despertar/reinicio partiría de un snapshot antiguo.
      if (snapshotUrl) {
        try {
          result.snapshot = await uploadSnapshot({
            db,
            dbPath: resolveDatabaseFile(),
            url: snapshotUrl,
            headers: snapshotHeaders,
            logger,
          });
        } catch (snapshotError) {
          logger.error(`No se pudo subir el snapshot: ${snapshotError.message}`);
          result.snapshot = { uploaded: false, error: snapshotError.message };
        }
      }

      return result;
    } catch (error) {
      logger.error(`Refresco programado fallido: ${error.message}`);
      return { error };
    } finally {
      running = false;
    }
  }

  const initialTimer = setTimeout(() => {
    void checkNow();
  }, initialDelayMs);
  initialTimer.unref?.();

  const intervalTimer = setInterval(() => {
    void checkNow();
  }, intervalMs);
  intervalTimer.unref?.();

  return {
    checkNow,
    stop() {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    },
  };
}

/**
 * Comprueba que la conexión SQLite responde. Nunca propaga la excepción:
 * el estado de la base de datos forma parte de la respuesta de salud.
 */
export function checkDatabase(db) {
  try {
    const row = db.prepare('SELECT 1 AS ok').get();
    return row?.ok === 1 ? { status: 'ok' } : { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

export function buildHealthReport({ db, version }) {
  const database = checkDatabase(db);
  const ok = database.status === 'ok';

  return {
    status: ok ? 'ok' : 'degraded',
    version,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database,
  };
}

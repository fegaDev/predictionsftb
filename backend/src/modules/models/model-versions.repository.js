/**
 * Registro y consulta de versiones de modelo. Una versión queda fijada por
 * `(model_id, version)`; si se cambia la configuración hay que subir versión.
 */
export function ensureModelVersion(db, { modelId, version, config, now = new Date() }) {
  const existing = db
    .prepare('SELECT id FROM model_versions WHERE model_id = ? AND version = ?')
    .get(modelId, version);

  if (existing) return existing.id;

  const { id } = db
    .prepare(
      `INSERT INTO model_versions (model_id, version, config_json, created_at)
       VALUES (@modelId, @version, @configJson, @createdAt)
       RETURNING id`,
    )
    .get({
      modelId,
      version,
      configJson: JSON.stringify(config),
      createdAt: now.toISOString(),
    });

  return id;
}

export function listModelVersions(db) {
  const rows = db
    .prepare(
      `SELECT id, model_id, version, config_json, created_at
       FROM model_versions
       ORDER BY model_id ASC, created_at ASC`,
    )
    .all();

  return rows.map((row) => ({
    id: row.id,
    modelId: row.model_id,
    version: row.version,
    config: JSON.parse(row.config_json),
    createdAt: row.created_at,
  }));
}

export function getModelVersion(db, id) {
  const row = db
    .prepare(
      `SELECT id, model_id, version, config_json, created_at
       FROM model_versions WHERE id = ?`,
    )
    .get(id);

  if (!row) return null;

  return {
    id: row.id,
    modelId: row.model_id,
    version: row.version,
    config: JSON.parse(row.config_json),
    createdAt: row.created_at,
  };
}

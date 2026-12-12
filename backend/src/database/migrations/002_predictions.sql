-- Fase 4: predicciones congeladas, evaluación y versionado de modelos.
-- Las predicciones son append-only: los triggers impiden modificarlas o
-- borrarlas. Cualquier corrección debe registrarse como una evaluación nueva.

CREATE TABLE model_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_id TEXT NOT NULL,
  version TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (model_id, version)
);

CREATE TABLE predictions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  model_version_id INTEGER NOT NULL REFERENCES model_versions (id) ON DELETE RESTRICT,
  match_id INTEGER NOT NULL REFERENCES matches (id) ON DELETE RESTRICT,
  mode TEXT NOT NULL CHECK (mode IN ('live', 'backtest')),
  market TEXT NOT NULL CHECK (
    market IN ('match_result', 'double_chance', 'over_under_2_5', 'both_teams_score')
  ),
  selection TEXT NOT NULL,
  line REAL,
  probability REAL NOT NULL CHECK (probability >= 0 AND probability <= 1),
  generated_at TEXT NOT NULL,
  data_cutoff_at TEXT NOT NULL,
  inputs_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- `line` puede ser NULL; COALESCE evita que SQLite trate cada NULL como distinto.
CREATE UNIQUE INDEX idx_predictions_unique
  ON predictions (
    model_version_id, match_id, mode, market, selection, COALESCE(line, -1)
  );

CREATE INDEX idx_predictions_match ON predictions (match_id);
CREATE INDEX idx_predictions_model ON predictions (model_version_id, market);

CREATE TRIGGER predictions_no_update
BEFORE UPDATE ON predictions
BEGIN
  SELECT RAISE(ABORT, 'Las predicciones congeladas son inmutables');
END;

CREATE TRIGGER predictions_no_delete
BEFORE DELETE ON predictions
BEGIN
  SELECT RAISE(ABORT, 'Las predicciones congeladas son inmutables');
END;

CREATE TABLE prediction_evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prediction_id INTEGER NOT NULL UNIQUE REFERENCES predictions (id) ON DELETE RESTRICT,
  match_id INTEGER NOT NULL REFERENCES matches (id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('evaluated', 'void')),
  outcome TEXT,
  won INTEGER CHECK (won IS NULL OR won IN (0, 1)),
  brier REAL,
  log_loss REAL,
  evaluated_at TEXT NOT NULL,
  note TEXT
);

CREATE INDEX idx_evaluations_match ON prediction_evaluations (match_id);

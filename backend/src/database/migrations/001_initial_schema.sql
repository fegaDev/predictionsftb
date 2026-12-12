-- Esquema inicial (Fase 1): entidades mínimas para partidos de fútbol.
-- Timestamps en ISO 8601 UTC. Estados explícitos por CHECK constraints.

CREATE TABLE competitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  country TEXT,
  source TEXT NOT NULL,
  external_ref TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (source, external_ref)
);

CREATE TABLE teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  source TEXT NOT NULL,
  external_ref TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (source, external_ref)
);

CREATE TABLE matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  competition_id INTEGER NOT NULL REFERENCES competitions (id) ON DELETE RESTRICT,
  season TEXT,
  home_team_id INTEGER NOT NULL REFERENCES teams (id) ON DELETE RESTRICT,
  away_team_id INTEGER NOT NULL REFERENCES teams (id) ON DELETE RESTRICT,
  kickoff_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('scheduled', 'live', 'finished', 'postponed', 'cancelled')
  ),
  home_goals INTEGER CHECK (home_goals IS NULL OR home_goals >= 0),
  away_goals INTEGER CHECK (away_goals IS NULL OR away_goals >= 0),
  source TEXT NOT NULL,
  external_ref TEXT,
  captured_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (source, external_ref),
  CHECK (home_team_id <> away_team_id),
  CHECK (
    status <> 'finished'
    OR (home_goals IS NOT NULL AND away_goals IS NOT NULL)
  )
);

CREATE INDEX idx_matches_kickoff_at ON matches (kickoff_at);
CREATE INDEX idx_matches_competition_id ON matches (competition_id);
CREATE INDEX idx_matches_status ON matches (status);

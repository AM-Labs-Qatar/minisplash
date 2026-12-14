CREATE TABLE IF NOT EXISTS meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL CHECK (version >= 1)
);

CREATE TABLE IF NOT EXISTS club_document (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  body TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_session (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  secret_tag TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_login_failure (
  subject TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  window_started INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS booking_photo (
  booking_id TEXT NOT NULL,
  id TEXT NOT NULL,
  jpeg TEXT NOT NULL,
  PRIMARY KEY (booking_id, id)
);

CREATE TABLE IF NOT EXISTS inventory_photo (
  id TEXT PRIMARY KEY NOT NULL,
  jpeg TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS env_marker (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  environment TEXT NOT NULL CHECK (environment IN ('dev', 'prod'))
);

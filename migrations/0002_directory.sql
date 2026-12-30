CREATE TABLE IF NOT EXISTS agency_directory (
  domain TEXT PRIMARY KEY,
  agency_name TEXT NOT NULL UNIQUE,
  directory_name TEXT NOT NULL,
  category TEXT NOT NULL,
  region TEXT NOT NULL,
  kind TEXT NOT NULL,
  last_attempt INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS agency_rotation ON agency_directory(last_attempt);

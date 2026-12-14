-- ChargeCompare – private Benutzerverwaltung (Cloudflare D1). Keine Standort-, Such- oder Ladedaten.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,                 -- zufällige ID (auch Speicherbereich der App auf dem Gerät)
  name TEXT NOT NULL,                  -- frei wählbare Bezeichnung
  email TEXT,                          -- optional, nur zur eigenen Übersicht
  role TEXT NOT NULL DEFAULT 'user',   -- 'admin' | 'user'
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'blocked' | 'revoked'
  expires_at INTEGER,                  -- optional: Zugang endet (ms)
  created_at INTEGER NOT NULL,
  last_seen INTEGER
);
CREATE TABLE IF NOT EXISTS tokens (
  hash TEXT PRIMARY KEY,               -- SHA-256(Token + Pepper); der Token selbst wird nie gespeichert
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,                  -- 'invite' (Link) | 'device' (Kurzcode)
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tokens_user ON tokens(user_id);
CREATE TABLE IF NOT EXISTS sessions (
  hash TEXT PRIMARY KEY,               -- SHA-256(Sitzungs-ID + Pepper)
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  touched_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS attempts (
  key TEXT PRIMARY KEY,                -- z. B. 'login:<IP-Hash>'
  n INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS setup_used (
  hash TEXT PRIMARY KEY,               -- verbrauchte Administrator-Einrichtungscodes (einmalig nutzbar)
  used_at INTEGER NOT NULL
);

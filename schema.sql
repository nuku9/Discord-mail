CREATE TABLE IF NOT EXISTS addresses (
  addr TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mails (
  id TEXT PRIMARY KEY,
  addr TEXT NOT NULL,
  from_name TEXT,
  from_addr TEXT,
  subject TEXT,
  text TEXT,
  html TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mails_addr ON mails(addr, created_at DESC);

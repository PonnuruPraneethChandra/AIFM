// db.js — SQLite connection + schema bootstrap.
// Using better-sqlite3: synchronous, zero-config, single-file DB.
// Swap this file out if you later migrate to Postgres/MySQL — every
// route talks to the `db` object exported here, nothing else.

const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || './data/first_signal.db';
const resolvedPath = path.resolve(__dirname, '..', DB_PATH);

fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

const db = new Database(resolvedPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('employee','coordinator')) DEFAULT 'employee',
  consent_given INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS checkins (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood_score      INTEGER NOT NULL,          -- 1 (very low) .. 5 (very good)
  phq_interest    INTEGER NOT NULL,          -- 0..3, PHQ-2 item 1
  phq_mood        INTEGER NOT NULL,          -- 0..3, PHQ-2 item 2
  free_text       TEXT,                      -- optional free-text mood note
  sentiment_score REAL NOT NULL,             -- -1..1, higher = more positive
  risk_score      REAL NOT NULL,             -- 0..1, higher = more risk
  risk_level      TEXT NOT NULL CHECK (risk_level IN ('low','moderate','high')),
  crisis_flag     INTEGER NOT NULL DEFAULT 0,-- 1 if a crisis keyword was detected
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS alerts (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  checkin_id         INTEGER NOT NULL REFERENCES checkins(id) ON DELETE CASCADE,
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status             TEXT NOT NULL CHECK (status IN ('open','reviewed','resolved')) DEFAULT 'open',
  coordinator_notes  TEXT,
  reviewed_by        INTEGER REFERENCES users(id),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at        TEXT
);

CREATE INDEX IF NOT EXISTS idx_checkins_user ON checkins(user_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
`);

module.exports = db;

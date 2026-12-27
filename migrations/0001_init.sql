CREATE TABLE books (
  id          TEXT PRIMARY KEY,
  ol_key      TEXT,
  title       TEXT NOT NULL,
  author      TEXT NOT NULL DEFAULT '',
  pages       INTEGER,
  year        INTEGER,
  cover_id    INTEGER,            -- Open Library cover, until our own copy is saved
  cover       TEXT,               -- version of the saved copy in covers
  shelf       TEXT NOT NULL CHECK (shelf IN ('reading', 'want', 'read')),
  page        INTEGER NOT NULL DEFAULT 0,
  paused      INTEGER NOT NULL DEFAULT 0,
  started_at  INTEGER,
  finished_at INTEGER,
  moved_at    INTEGER NOT NULL,
  added_at    INTEGER NOT NULL,
  deleted_at  INTEGER
);
CREATE UNIQUE INDEX books_one_per_work ON books (ol_key) WHERE deleted_at IS NULL AND ol_key IS NOT NULL;

CREATE TABLE covers (
  book_id TEXT PRIMARY KEY REFERENCES books (id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  type    TEXT NOT NULL,
  data    BLOB NOT NULL
);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE login_attempts (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX login_attempts_at ON login_attempts (at);

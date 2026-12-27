-- One shelf per reader. A row without a hash is an open place: the next person to set up a shelf gets it.
CREATE TABLE readers (
  id       INTEGER PRIMARY KEY,
  name     TEXT NOT NULL DEFAULT '',
  salt     TEXT,
  hash     TEXT,                  -- the scrambled passcode
  tip_seen INTEGER NOT NULL DEFAULT 0
);
INSERT INTO readers (id, tip_seen) SELECT 1, EXISTS (SELECT 1 FROM settings WHERE key = 'tip_seen');
DELETE FROM settings WHERE key <> 'session_secret';

-- Each reader has their own copy of a book, so progress and edits stay theirs.
ALTER TABLE books ADD COLUMN reader_id INTEGER NOT NULL DEFAULT 1;
DROP INDEX books_one_per_work;
CREATE UNIQUE INDEX books_one_per_work ON books (reader_id, ol_key) WHERE deleted_at IS NULL AND ol_key IS NOT NULL;
CREATE INDEX books_of_reader ON books (reader_id);

-- Pictures by ID. "ol-<cover id>" is an Open Library cover shared by everyone; any other ID is a reader's own photo.
CREATE TABLE pictures (id TEXT PRIMARY KEY, type TEXT NOT NULL, data BLOB NOT NULL);
INSERT INTO pictures (id, type, data) SELECT book_id || '-' || version, type, data FROM covers;
UPDATE books SET cover = id || '-' || cover WHERE cover IS NOT NULL;
DROP TABLE covers;

-- What Open Library told us about each book anyone has added, so nobody has to ask it again.
CREATE TABLE works (
  ol_key   TEXT PRIMARY KEY,
  title    TEXT NOT NULL,
  author   TEXT NOT NULL,
  pages    INTEGER,
  year     INTEGER,
  cover_id INTEGER,
  search   TEXT NOT NULL          -- " title author" in plain lower-case words
);
INSERT OR IGNORE INTO works (ol_key, title, author, pages, year, cover_id, search)
  SELECT ol_key, title, author, pages, year, cover_id, ' ' || lower(title || ' ' || author) FROM books WHERE ol_key IS NOT NULL;

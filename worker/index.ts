import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { applyPatch, MAX_COVER_BYTES, moves, type Book, type LibraryData } from '../shared/books'
import { InputError, readNewBook, readPatch } from './input'
import { checkPasscode, isValidSession, makeSession, sessionAge } from './session'

interface Env {
  DB: D1Database
  PASSCODE?: string
}
type App = { Bindings: Env }

const DAY = 86_400_000
const SESSION_DAYS = 365
const MIN_PASSCODE = 6
const WINDOW = 15 * 60_000
const TRIES_PER_IP = 10
const TRIES_TOTAL = 60

interface Row {
  id: string; ol_key: string | null; title: string; author: string; pages: number | null; year: number | null
  cover_id: number | null; cover: string | null; shelf: Book['shelf']; page: number; paused: number
  started_at: number | null; finished_at: number | null; moved_at: number; added_at: number
}
const toBook = (r: Row): Book => ({
  id: r.id, olKey: r.ol_key, title: r.title, author: r.author, pages: r.pages, year: r.year,
  coverId: r.cover_id, cover: r.cover, shelf: r.shelf, page: r.page, paused: !!r.paused,
  startedAt: r.started_at, finishedAt: r.finished_at, movedAt: r.moved_at, addedAt: r.added_at,
})

const app = new Hono<App>().basePath('/api')

app.onError((err, c) => {
  if (err instanceof InputError) return c.json({ error: err.message }, 400)
  if (/UNIQUE constraint failed: books\.ol_key/.test(String(err))) return c.json({ error: 'That book is already on your shelf.' }, 409)
  console.error(err)
  return c.json({ error: 'Something went wrong. Please try again.' }, 500)
})
app.notFound((c) => c.json({ error: 'Not found' }, 404))

app.use(async (c, next) => {
  // Changes are only accepted from the app's own pages.
  if (c.req.method !== 'GET' && c.req.header('origin') !== new URL(c.req.url).origin) return c.json({ error: 'Not allowed' }, 403)
  await next()
  if (!c.res.headers.has('cache-control')) c.header('cache-control', 'no-store')
  c.header('x-content-type-options', 'nosniff')
})

// --- signing in

const isHttps = (c: Context<App>) => new URL(c.req.url).protocol === 'https:'
const cookieName = (c: Context<App>) => (isHttps(c) ? '__Host-bookshelf' : 'bookshelf')

async function signIn(c: Context<App>, passcode: string) {
  setCookie(c, cookieName(c), await makeSession(c.env.DB, passcode, Date.now() + SESSION_DAYS * DAY), {
    httpOnly: true, sameSite: 'Lax', secure: isHttps(c), path: '/', maxAge: SESSION_DAYS * 86_400,
  })
}

/** One address; for IPv6, one household. */
function caller(c: Context<App>): string {
  const ip = c.req.header('cf-connecting-ip') ?? 'local'
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip
}

app.post('/login', async (c) => {
  const secret = c.env.PASSCODE ?? ''
  if (secret.length < MIN_PASSCODE) return c.json({ error: 'The passcode isn’t set up yet. See the README.' }, 503)
  const body = await c.req.json<{ passcode?: unknown }>().catch(() => null)
  const given = typeof body?.passcode === 'string' ? body.passcode.trim().slice(0, 200) : ''
  const db = c.env.DB
  const now = Date.now()
  const ip = caller(c)
  // The attempt is recorded before checking, so parallel guesses can't slip past the limit.
  const [, , count] = await db.batch<{ mine: number; everyone: number }>([
    db.prepare('DELETE FROM login_attempts WHERE at < ?').bind(now - WINDOW),
    db.prepare('INSERT INTO login_attempts (ip, at) VALUES (?, ?)').bind(ip, now),
    db.prepare('SELECT COUNT(*) AS everyone, COALESCE(SUM(ip = ?), 0) AS mine FROM login_attempts').bind(ip),
  ])
  const tries = count!.results[0]!
  if (tries.mine > TRIES_PER_IP || tries.everyone > TRIES_TOTAL) return c.json({ error: 'Too many tries. Wait 15 minutes and try again.' }, 429)
  if (!(await checkPasscode(given, secret.trim()))) return c.json({ error: 'That passcode isn’t right.' }, 401)
  await db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run()
  await signIn(c, secret)
  return c.json({ ok: true })
})

const signedIn: MiddlewareHandler<App> = async (c, next) => {
  const secret = c.env.PASSCODE ?? ''
  const cookie = getCookie(c, cookieName(c)) ?? ''
  if (secret.length < MIN_PASSCODE || !(await isValidSession(c.env.DB, secret, cookie))) return c.json({ error: 'Please enter your passcode.' }, 401)
  // Keep a regular reader signed in without ever asking again.
  if (sessionAge(cookie, SESSION_DAYS * DAY) > 30 * DAY) await signIn(c, secret)
  await next()
}
app.use('/library', signedIn)
app.use('/tip', signedIn)
app.use('/books/*', signedIn)
app.use('/books', signedIn)

// --- books

async function find(db: D1Database, id: string): Promise<Book | null> {
  const row = await db.prepare('SELECT * FROM books WHERE id = ? AND deleted_at IS NULL').bind(id).first<Row>()
  return row && toBook(row)
}
const missing = (c: Context<App>) => c.json({ error: 'That book isn’t on your shelf any more.' }, 404)

app.get('/library', async (c) => {
  const [books, tip] = await c.env.DB.batch<Row>([
    c.env.DB.prepare('SELECT * FROM books WHERE deleted_at IS NULL ORDER BY moved_at DESC'),
    c.env.DB.prepare("SELECT value FROM settings WHERE key = 'tip_seen'"),
  ])
  return c.json({ books: books!.results.map(toBook), tipSeen: tip!.results.length > 0 } satisfies LibraryData)
})

app.post('/tip', async (c) => {
  await c.env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('tip_seen', '1')").run()
  return c.json({ ok: true })
})

app.post('/books', async (c) => {
  const b = readNewBook(await c.req.json().catch(() => null))
  const now = Date.now()
  const fresh = applyPatch(
    { ...b, cover: null, page: 0, paused: false, startedAt: null, finishedAt: null, movedAt: now, addedAt: now },
    b.shelf === 'reading' ? moves.start(now) : {},
  )
  // Sending the same book twice (a retry on a bad connection) adds it once.
  await c.env.DB.prepare(
    `INSERT INTO books (id, ol_key, title, author, pages, year, cover_id, shelf, page, started_at, moved_at, added_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
  ).bind(fresh.id, fresh.olKey, fresh.title, fresh.author, fresh.pages, fresh.year, fresh.coverId, fresh.shelf, fresh.page, fresh.startedAt, now, now).run()
  const saved = await find(c.env.DB, b.id)
  return saved ? c.json(saved, 201) : missing(c)
})

app.patch('/books/:id', async (c) => {
  const patch = readPatch(await c.req.json().catch(() => null))
  const book = await find(c.env.DB, c.req.param('id'))
  if (!book) return missing(c)
  const b = applyPatch(book, patch)
  await c.env.DB.prepare(
    `UPDATE books SET title = ?, author = ?, pages = ?, cover_id = ?, shelf = ?, page = ?, paused = ?, started_at = ?, finished_at = ?, moved_at = ? WHERE id = ?`,
  ).bind(b.title, b.author, b.pages, b.coverId, b.shelf, b.page, Number(b.paused), b.startedAt, b.finishedAt, b.movedAt, b.id).run()
  return c.json(b)
})

app.delete('/books/:id', async (c) => {
  const now = Date.now()
  await c.env.DB.batch([
    // Deleted books are kept for 30 days, then cleared out for good.
    c.env.DB.prepare('DELETE FROM covers WHERE book_id IN (SELECT id FROM books WHERE deleted_at < ?)').bind(now - 30 * DAY),
    c.env.DB.prepare('DELETE FROM books WHERE deleted_at < ?').bind(now - 30 * DAY),
    c.env.DB.prepare('UPDATE books SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').bind(now, c.req.param('id')),
  ])
  return c.json({ ok: true })
})

app.post('/books/:id/restore', async (c) => {
  await c.env.DB.prepare('UPDATE books SET deleted_at = NULL WHERE id = ?').bind(c.req.param('id')).run()
  const book = await find(c.env.DB, c.req.param('id'))
  return book ? c.json(book) : missing(c)
})

// --- covers

function imageType(d: Uint8Array): string | null {
  const starts = (bytes: number[], at = 0) => bytes.every((b, i) => d[at + i] === b)
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (starts([0x89, 0x50, 0x4e, 0x47])) return 'image/png'
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp'
  return null
}

app.put('/books/:id/cover', async (c) => {
  const id = c.req.param('id')
  if (Number(c.req.header('content-length') ?? 0) > MAX_COVER_BYTES) throw new InputError('That picture is too large.')
  const book = await find(c.env.DB, id)
  if (!book) return missing(c)
  if (book.cover && c.req.query('auto')) return c.json(book)
  const data = new Uint8Array(await c.req.arrayBuffer())
  if (data.byteLength > MAX_COVER_BYTES) throw new InputError('That picture is too large.')
  const type = imageType(data)
  if (!type) throw new InputError('That file isn’t a picture we can use.')
  const version = crypto.randomUUID().slice(0, 8)
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT OR REPLACE INTO covers (book_id, version, type, data) VALUES (?, ?, ?, ?)').bind(id, version, type, data),
    c.env.DB.prepare('UPDATE books SET cover = ? WHERE id = ?').bind(version, id),
  ])
  return c.json(await find(c.env.DB, id))
})

app.get('/books/:id/cover/:version', async (c) => {
  const row = await c.env.DB.prepare('SELECT type, data FROM covers WHERE book_id = ? AND version = ?')
    .bind(c.req.param('id'), c.req.param('version')).first<{ type: string; data: number[] | ArrayBuffer }>()
  if (!row) return missing(c)
  return c.body(new Uint8Array(row.data).buffer as ArrayBuffer, 200, { 'content-type': row.type, 'cache-control': 'private, max-age=31536000, immutable' })
})

export default app

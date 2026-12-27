import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { applyPatch, MAX_COVER_BYTES, moves, words, type Book, type Found, type LibraryData } from '../shared/books'
import { InputError, readNewBook, readPasscode, readPatch, readSetup } from './input'
import { claimShelf, getDoor, isNameTaken, whoIs, type Reader } from './reader'
import { makeSession, readSession } from './session'

interface Env {
  DB: D1Database
}
type App = { Bindings: Env; Variables: { reader: Reader } }

const DAY = 86_400_000
const SESSION_DAYS = 365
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
  if (/UNIQUE constraint failed: books\.reader_id/.test(String(err))) return c.json({ error: 'That book is already on your shelf.' }, 409)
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

async function signIn(c: Context<App>, reader: Reader) {
  setCookie(c, cookieName(c), await makeSession(c.env.DB, reader, Date.now() + SESSION_DAYS * DAY), {
    httpOnly: true, sameSite: 'Lax', secure: isHttps(c), path: '/', maxAge: SESSION_DAYS * 86_400,
  })
}

/** One address; for IPv6, one household. */
function caller(c: Context<App>): string {
  const ip = c.req.header('cf-connecting-ip') ?? 'local'
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip
}

/** `door` tells the app which way in to show: the welcome screen, or the passcode one. */
const signedOut = async (c: Context<App>, error: string) => c.json({ error, door: await getDoor(c.env.DB) }, 401)

app.post('/setup', async (c) => {
  const taken = () => c.json({ error: 'This shelf is already set up. Enter its passcode.' }, 409)
  const door = await getDoor(c.env.DB)
  if (!door.isNew && !door.canJoin) return taken()
  const { name, passcode } = readSetup(await c.req.json().catch(() => null))
  if (await isNameTaken(c.env.DB, name)) throw new InputError('Someone already has a shelf with that name. Add a surname or nickname.')
  const reader = await claimShelf(c.env.DB, name, passcode)
  if (!reader) return taken()
  await signIn(c, reader)
  return c.json({ ok: true }, 201)
})

app.post('/login', async (c) => {
  const body = await c.req.json<{ name?: unknown; passcode?: unknown }>().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.slice(0, 200) : ''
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
  const reader = await whoIs(db, name, readPasscode(body?.passcode))
  if (!reader) {
    const { askName } = await getDoor(db)
    return c.json({ error: askName ? 'That name or passcode isn’t right.' : 'That passcode isn’t right.' }, 401)
  }
  await db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run()
  await signIn(c, reader)
  return c.json({ ok: true })
})

const signedIn: MiddlewareHandler<App> = async (c, next) => {
  const session = await readSession(c.env.DB, getCookie(c, cookieName(c)) ?? '')
  if (!session) return signedOut(c, 'Please enter your passcode.')
  const { reader, expires } = session
  // Keep a regular reader signed in without ever asking again.
  if (expires - Date.now() < (SESSION_DAYS - 30) * DAY) await signIn(c, reader)
  c.set('reader', reader)
  await next()
}
app.use('/library', signedIn)
app.use('/tip', signedIn)
app.use('/known', signedIn)
app.use('/pictures/*', signedIn)
app.use('/books/*', signedIn)
app.use('/books', signedIn)

// --- books

/** A book on the signed-in reader's own shelf. Nobody can reach anyone else's. */
async function find(c: Context<App>, id: string): Promise<Book | null> {
  const row = await c.env.DB.prepare('SELECT * FROM books WHERE id = ? AND reader_id = ? AND deleted_at IS NULL').bind(id, c.get('reader').id).first<Row>()
  return row && toBook(row)
}
const missing = (c: Context<App>) => c.json({ error: 'That book isn’t on your shelf any more.' }, 404)

app.get('/library', async (c) => {
  const reader = c.get('reader')
  const { results } = await c.env.DB.prepare('SELECT * FROM books WHERE reader_id = ? AND deleted_at IS NULL ORDER BY moved_at DESC').bind(reader.id).all<Row>()
  return c.json({ name: reader.name, books: results.map(toBook), tipSeen: !!reader.tip_seen } satisfies LibraryData)
})

app.post('/tip', async (c) => {
  await c.env.DB.prepare('UPDATE readers SET tip_seen = 1 WHERE id = ?').bind(c.get('reader').id).run()
  return c.json({ ok: true })
})

/** Books anyone here has added before, as Open Library described them. */
app.get('/known', async (c) => {
  const query = words((c.req.query('q') ?? '').slice(0, 200)).slice(0, 8)
  if (!query.length) return c.json([])
  const { results } = await c.env.DB.prepare(
    `SELECT ol_key AS olKey, title, author, pages, year, cover_id AS coverId, (SELECT id FROM pictures WHERE id = 'ol-' || cover_id) AS cover
     FROM works WHERE ${query.map(() => 'search LIKE ?').join(' AND ')} ORDER BY length(title), title LIMIT 20`,
  ).bind(...query.map((w) => `% ${w}%`)).all<Found>()
  return c.json(results)
})

app.post('/books', async (c) => {
  const b = readNewBook(await c.req.json().catch(() => null))
  const now = Date.now()
  const fresh = applyPatch(
    { ...b, cover: null, page: 0, paused: false, startedAt: null, finishedAt: null, movedAt: now, addedAt: now },
    b.shelf === 'reading' ? moves.start(now) : {},
  )
  await c.env.DB.batch([
    // Sending the same book twice (a retry on a bad connection) adds it once. A cover we already have is used at once.
    c.env.DB.prepare(
      `INSERT INTO books (id, reader_id, ol_key, title, author, pages, year, cover_id, cover, shelf, page, started_at, moved_at, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM pictures WHERE id = ?), ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
    ).bind(fresh.id, c.get('reader').id, fresh.olKey, fresh.title, fresh.author, fresh.pages, fresh.year, fresh.coverId, `ol-${fresh.coverId}`, fresh.shelf, fresh.page, fresh.startedAt, now, now),
    ...(b.olKey ? [c.env.DB.prepare('INSERT OR IGNORE INTO works (ol_key, title, author, pages, year, cover_id, search) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(b.olKey, b.title, b.author, b.pages, b.year, b.coverId, ` ${words(`${b.title} ${b.author}`).join(' ')}`)] : []),
  ])
  const saved = await find(c, b.id)
  return saved ? c.json(saved, 201) : missing(c)
})

app.patch('/books/:id', async (c) => {
  const patch = readPatch(await c.req.json().catch(() => null))
  const book = await find(c, c.req.param('id'))
  if (!book) return missing(c)
  const b = applyPatch(book, patch)
  await c.env.DB.prepare(
    `UPDATE books SET title = ?, author = ?, pages = ?, cover_id = ?, shelf = ?, page = ?, paused = ?, started_at = ?, finished_at = ?, moved_at = ? WHERE id = ?`,
  ).bind(b.title, b.author, b.pages, b.coverId, b.shelf, b.page, Number(b.paused), b.startedAt, b.finishedAt, b.movedAt, b.id).run()
  // Open Library's picture turned out not to be a cover, so don't offer it to anyone else.
  if (book.coverId && !b.coverId && !book.cover) await c.env.DB.prepare('UPDATE works SET cover_id = NULL WHERE ol_key = ? AND cover_id = ?').bind(book.olKey, book.coverId).run()
  return c.json(b)
})

app.delete('/books/:id', async (c) => {
  const now = Date.now()
  await c.env.DB.batch([
    // Deleted books and their photos are kept for 30 days, then cleared out for good. Shared covers stay.
    c.env.DB.prepare("DELETE FROM pictures WHERE id NOT LIKE 'ol-%' AND id IN (SELECT cover FROM books WHERE deleted_at < ?)").bind(now - 30 * DAY),
    c.env.DB.prepare('DELETE FROM books WHERE deleted_at < ?').bind(now - 30 * DAY),
    c.env.DB.prepare('UPDATE books SET deleted_at = ? WHERE id = ? AND reader_id = ? AND deleted_at IS NULL').bind(now, c.req.param('id'), c.get('reader').id),
  ])
  return c.json({ ok: true })
})

app.post('/books/:id/restore', async (c) => {
  await c.env.DB.prepare('UPDATE books SET deleted_at = NULL WHERE id = ? AND reader_id = ?').bind(c.req.param('id'), c.get('reader').id).run()
  const book = await find(c, c.req.param('id'))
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
  const book = await find(c, id)
  if (!book) return missing(c)
  const auto = !!c.req.query('auto')
  if (auto && (book.cover || !book.coverId)) return c.json(book)
  const data = new Uint8Array(await c.req.arrayBuffer())
  if (data.byteLength > MAX_COVER_BYTES) throw new InputError('That picture is too large.')
  const type = imageType(data)
  if (!type) throw new InputError('That file isn’t a picture we can use.')
  const picture = auto ? `ol-${book.coverId}` : crypto.randomUUID()
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT OR IGNORE INTO pictures (id, type, data) VALUES (?, ?, ?)').bind(picture, type, data),
    c.env.DB.prepare('UPDATE books SET cover = ? WHERE id = ?').bind(picture, id),
    c.env.DB.prepare("DELETE FROM pictures WHERE id = ? AND id NOT LIKE 'ol-%'").bind(book.cover ?? ''), // the photo it replaces
  ])
  return c.json(await find(c, id))
})

app.get('/pictures/:id', async (c) => {
  const row = await c.env.DB.prepare("SELECT type, data FROM pictures WHERE id = ?1 AND (id LIKE 'ol-%' OR EXISTS (SELECT 1 FROM books WHERE reader_id = ?2 AND cover = ?1))")
    .bind(c.req.param('id'), c.get('reader').id).first<{ type: string; data: number[] | ArrayBuffer }>()
  if (!row) return missing(c)
  return c.body(new Uint8Array(row.data).buffer as ArrayBuffer, 200, { 'content-type': row.type, 'cache-control': 'private, max-age=31536000, immutable' })
})

export default app

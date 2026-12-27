import { words, type Door } from '../shared/books'

export interface Reader { id: number; name: string; salt: string; hash: string; tip_seen: number }
type Place = Omit<Reader, 'salt' | 'hash'> & { salt: string | null; hash: string | null }

// Enough to slow down guessing from a stolen database, within the free plan's CPU time per request.
const ROUNDS = 20_000

const utf8 = new TextEncoder()
const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16))
const sameName = (a: string, b: string) => words(a).join(' ') === words(b).join(' ')
const taken = (p: Place): p is Reader => p.hash !== null

async function scramble(passcode: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', utf8.encode(passcode), 'PBKDF2', false, ['deriveBits'])
  return toHex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(salt), iterations: ROUNDS }, key, 256)))
}

const places = async (db: D1Database) => (await db.prepare('SELECT * FROM readers ORDER BY id').all<Place>()).results

export async function getReader(db: D1Database, id: number): Promise<Reader | null> {
  return db.prepare('SELECT * FROM readers WHERE id = ? AND hash IS NOT NULL').bind(id).first<Reader>()
}

/** What someone who isn't signed in may do. Never gives away anyone's name. */
export async function getDoor(db: D1Database): Promise<Door> {
  const all = await places(db), readers = all.filter(taken).length
  return { isNew: readers === 0, askName: readers > 1, canJoin: readers > 0 && all.length > readers }
}

export async function isNameTaken(db: D1Database, name: string): Promise<boolean> {
  return (await places(db)).some((p) => taken(p) && sameName(p.name, name))
}

/** Takes the open place. Null when there isn't one, or someone else took it a moment ago. */
export async function claimShelf(db: D1Database, name: string, passcode: string): Promise<Reader | null> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
  return db.prepare('UPDATE readers SET name = ?, salt = ?, hash = ? WHERE id = (SELECT MIN(id) FROM readers WHERE hash IS NULL) RETURNING *')
    .bind(name, salt, await scramble(passcode, salt)).first<Reader>()
}

/** The reader with this passcode. The name only matters once there's more than one shelf. */
export async function whoIs(db: D1Database, name: string, passcode: string): Promise<Reader | null> {
  const readers = (await places(db)).filter(taken)
  const reader = readers.length === 1 ? readers[0] : readers.find((r) => sameName(r.name, name))
  const hash = await scramble(passcode, reader?.salt ?? '00') // an unknown name takes just as long
  return reader && crypto.subtle.timingSafeEqual(fromHex(hash), fromHex(reader.hash)) ? reader : null
}

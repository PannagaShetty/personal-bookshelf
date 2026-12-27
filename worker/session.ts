import { getReader, type Reader } from './reader'

/**
 * Signed cookies: "<reader>.<expiry>.<signature>". The signing key mixes a random secret kept in the
 * database with the scrambled passcode, so resetting a passcode signs that reader out everywhere.
 */
const utf8 = new TextEncoder()
const hmac = (key: string) => crypto.subtle.importKey('raw', utf8.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

let cached: { db: D1Database; secret: string } | null = null
async function secretFor(db: D1Database): Promise<string> {
  if (cached?.db === db) return cached.secret
  const random = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')
  await db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('session_secret', ?)").bind(random).run()
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'session_secret'").first<{ value: string }>()
  cached = { db, secret: row!.value }
  return row!.value
}

const keyFor = async (db: D1Database, reader: Reader) => hmac(`${await secretFor(db)}:${reader.hash}`)

export async function makeSession(db: D1Database, reader: Reader, expires: number): Promise<string> {
  const claim = `${reader.id}.${expires}`
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await keyFor(db, reader), utf8.encode(claim)))
  return `${claim}.${btoa(String.fromCharCode(...sig)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`
}

export async function readSession(db: D1Database, cookie: string): Promise<{ reader: Reader; expires: number } | null> {
  const [id, expires, sig] = cookie.split('.')
  if (!id || !expires || !sig || !/^\d{1,9}$/.test(id) || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return null
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = Uint8Array.from(atob(sig.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0))
  } catch {
    return null
  }
  const reader = await getReader(db, Number(id))
  if (!reader || !(await crypto.subtle.verify('HMAC', await keyFor(db, reader), bytes, utf8.encode(`${id}.${expires}`)))) return null
  return { reader, expires: Number(expires) }
}

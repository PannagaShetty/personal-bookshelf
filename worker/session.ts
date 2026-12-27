/**
 * Signed cookies: "<expiry>.<signature>". The signing key mixes a random secret kept in the
 * database with the passcode, so changing the passcode signs every device out.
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

export async function makeSession(db: D1Database, passcode: string, expires: number): Promise<string> {
  const key = await hmac(`${await secretFor(db)}:${passcode}`)
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, utf8.encode(String(expires))))
  return `${expires}.${btoa(String.fromCharCode(...sig)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}`
}

export async function isValidSession(db: D1Database, passcode: string, cookie: string): Promise<boolean> {
  const [expires, sig] = cookie.split('.')
  if (!expires || !sig || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = Uint8Array.from(atob(sig.replaceAll('-', '+').replaceAll('_', '/')), (ch) => ch.charCodeAt(0))
  } catch {
    return false
  }
  const key = await hmac(`${await secretFor(db)}:${passcode}`)
  return crypto.subtle.verify('HMAC', key, bytes, utf8.encode(expires))
}

export function sessionAge(cookie: string, lifetime: number): number {
  return Date.now() - (Number(cookie.split('.')[0]) - lifetime)
}

/** Compares in constant time, so response speed gives nothing away. */
export async function checkPasscode(given: string, actual: string): Promise<boolean> {
  const key = await hmac('passcode')
  return crypto.subtle.verify('HMAC', key, await crypto.subtle.sign('HMAC', key, utf8.encode(given)), utf8.encode(actual))
}

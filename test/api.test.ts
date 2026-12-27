import { env, exports } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Book, LibraryData } from '../shared/books'

const ORIGIN = 'https://shelf.test'
const worker = (exports as unknown as { default: { fetch(r: Request): Promise<Response> } }).default
let cookie = ''

function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const raw = body instanceof Uint8Array
  return worker.fetch(new Request(`${ORIGIN}/api${path}`, {
    method,
    headers: { origin: ORIGIN, cookie, 'cf-connecting-ip': '1.2.3.4', ...headers },
    body: body === undefined ? undefined : raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body),
  }))
}
async function signIn(passcode = 'open-sesame', ip = '1.2.3.4') {
  const res = await call('POST', '/login', { passcode }, { 'cf-connecting-ip': ip })
  if (res.ok) cookie = res.headers.get('set-cookie')!.split(';')[0]!
  return res
}
const dune = (over: object = {}) => ({ id: crypto.randomUUID(), olKey: '/works/OL893415W', title: 'Dune', author: 'Frank Herbert', pages: 604, year: 1965, coverId: 11481354, shelf: 'want', ...over })
const add = async (over: object = {}) => (await (await call('POST', '/books', dune(over))).json()) as Book
const library = async () => (await (await call('GET', '/library')).json()) as LibraryData

beforeEach(() => { cookie = '' })

describe('signing in', () => {
  it('keeps everything private without a passcode', async () => {
    for (const [m, p] of [['GET', '/library'], ['POST', '/books'], ['PATCH', '/books/x'], ['DELETE', '/books/x'], ['POST', '/books/x/restore'], ['PUT', '/books/x/cover'], ['GET', '/books/x/cover/y'], ['POST', '/tip']] as const) {
      expect((await call(m, p, m === 'GET' ? undefined : {})).status, `${m} ${p}`).toBe(401)
    }
  })
  it('accepts the right passcode with a safe cookie, and rejects the wrong one', async () => {
    expect((await signIn('nope-nope')).status).toBe(401)
    const res = await signIn()
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toMatch(/^__Host-bookshelf=.*HttpOnly.*Secure.*SameSite=Lax/)
    expect((await call('GET', '/library')).status).toBe(200)
  })
  it('rejects forged and expired cookies', async () => {
    await signIn()
    const [name, value] = cookie.split('=') as [string, string]
    const [expires, sig] = value.split('.') as [string, string]
    for (const bad of [`${Number(expires) + 1}.${sig}`, `${expires}.AAAA`, `1.${sig}`, `${expires}`, '.', '%%%.%%%']) {
      cookie = `${name}=${bad}`
      expect((await call('GET', '/library')).status, bad).toBe(401)
    }
  })
  it('locks out guessing, even when guesses arrive together, without locking out others', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, () => signIn('wrong-one')))
    expect(all.filter((r) => r.status === 401).length).toBe(10)
    expect((await signIn()).status).toBe(429)
    expect((await signIn('open-sesame', '9.9.9.9')).status).toBe(200)
  })
  it('refuses changes that come from other websites', async () => {
    await signIn()
    expect((await call('POST', '/books', dune(), { origin: 'https://evil.test' })).status).toBe(403)
  })
})

describe('books', () => {
  beforeEach(async () => { await signIn() })

  it('adds a book once, even if the request is repeated', async () => {
    const same = dune()
    expect((await call('POST', '/books', same)).status).toBe(201)
    expect((await call('POST', '/books', same)).status).toBe(201)
    expect((await call('POST', '/books', dune())).status).toBe(409)
    expect((await library()).books).toHaveLength(1)
  })
  it('starts, tracks, pauses and finishes', async () => {
    const b = await add({ shelf: 'reading' })
    expect(b).toMatchObject({ shelf: 'reading', page: 0 })
    expect(b.startedAt).toBeGreaterThan(0)
    expect(await (await call('PATCH', `/books/${b.id}`, { page: 9000 })).json()).toMatchObject({ page: 604 })
    expect(await (await call('PATCH', `/books/${b.id}`, { page: 45, paused: true })).json()).toMatchObject({ page: 45, paused: true })
    expect(await (await call('PATCH', `/books/${b.id}`, { shelf: 'read', finishedAt: 5 })).json()).toMatchObject({ page: 604, paused: false, shelf: 'read' })
    expect((await library()).books[0]).toMatchObject({ shelf: 'read', finishedAt: 5, title: 'Dune' })
  })
  it('deletes, restores, and lets a deleted book be added again', async () => {
    const b = await add()
    await call('DELETE', `/books/${b.id}`)
    expect((await library()).books).toHaveLength(0)
    expect((await call('PATCH', `/books/${b.id}`, { page: 1 })).status).toBe(404)
    expect((await call('POST', `/books/${b.id}/restore`)).status).toBe(200)
    await call('DELETE', `/books/${b.id}`)
    await add()
    expect((await call('POST', `/books/${b.id}/restore`)).status).toBe(409)
    expect((await library()).books).toHaveLength(1)
  })
  it('clears out books deleted over 30 days ago', async () => {
    const DB = (env as unknown as { DB: D1Database }).DB
    const old = await add()
    await call('PUT', `/books/${old.id}/cover`, new Uint8Array([0xff, 0xd8, 0xff, 1]))
    await call('DELETE', `/books/${old.id}`)
    await DB.prepare('UPDATE books SET deleted_at = 1').run()
    const next = await add()
    await call('DELETE', `/books/${next.id}`)
    expect((await DB.prepare('SELECT id FROM books').all()).results).toEqual([{ id: next.id }])
    expect((await DB.prepare('SELECT * FROM covers').all()).results).toHaveLength(0)
  })
  it('rejects bad input', async () => {
    const b = await add()
    for (const bad of [{ title: ' ' }, { pages: 0 }, { pages: 1.5 }, { page: '5' }, { shelf: 'attic' }, { title: 'x'.repeat(301) }]) {
      expect((await call('PATCH', `/books/${b.id}`, bad)).status, JSON.stringify(bad)).toBe(400)
    }
    for (const bad of [dune({ id: 'short' }), dune({ olKey: 'x' }), dune({ title: undefined }), null]) {
      expect((await call('POST', '/books', bad)).status).toBe(400)
    }
  })
  it('stores a cover and serves it back', async () => {
    const b = await add()
    const jpeg = new Uint8Array(5000).fill(7)
    jpeg.set([0xff, 0xd8, 0xff])
    const saved = (await (await call('PUT', `/books/${b.id}/cover`, jpeg)).json()) as Book
    const res = await call('GET', `/books/${b.id}/cover/${saved.cover}`)
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(res.headers.get('cache-control')).toContain('immutable')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(jpeg)
    const auto = (await (await call('PUT', `/books/${b.id}/cover?auto=1`, new Uint8Array([0xff, 0xd8, 0xff, 9]))).json()) as Book
    expect(auto.cover, 'an automatic cover never replaces one already there').toBe(saved.cover)
    expect((await call('PUT', `/books/${b.id}/cover`, new TextEncoder().encode('<svg onload=alert(1)>'))).status).toBe(400)
    const huge = new Uint8Array(1_000_001)
    huge.set([0xff, 0xd8, 0xff])
    expect((await call('PUT', `/books/${b.id}/cover`, huge)).status).toBe(400)
  })
  it('remembers that the tip was seen', async () => {
    expect((await library()).tipSeen).toBe(false)
    await call('POST', '/tip')
    expect((await library()).tipSeen).toBe(true)
  })
})

import { env, exports } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Book, LibraryData } from '../shared/books'

const ORIGIN = 'https://shelf.test'
const worker = (exports as unknown as { default: { fetch(r: Request): Promise<Response> } }).default
const db = (env as unknown as { DB: D1Database }).DB
let cookie = ''

function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const raw = body instanceof Uint8Array
  return worker.fetch(new Request(`${ORIGIN}/api${path}`, {
    method,
    headers: { origin: ORIGIN, cookie, 'cf-connecting-ip': '1.2.3.4', ...headers },
    body: body === undefined ? undefined : raw ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body),
  }))
}
async function signIn(passcode = 'open-sesame', ip = '1.2.3.4', name = '') {
  const res = await call('POST', '/login', { name, passcode }, { 'cf-connecting-ip': ip })
  if (res.ok) cookie = res.headers.get('set-cookie')!.split(';')[0]!
  return res
}
const dune = (over: object = {}) => ({ id: crypto.randomUUID(), olKey: '/works/OL893415W', title: 'Dune', author: 'Frank Herbert', pages: 604, year: 1965, coverId: 11481354, shelf: 'want', ...over })
const add = async (over: object = {}) => (await (await call('POST', '/books', dune(over))).json()) as Book
const library = async () => (await (await call('GET', '/library')).json()) as LibraryData

const setUp = (name = 'Asha', passcode = 'open-sesame') => call('POST', '/setup', { name, passcode })
beforeEach(async () => { await setUp(); cookie = '' })

describe('the first visit', () => {
  beforeEach(async () => { await db.prepare('UPDATE readers SET hash = NULL').run() })

  it('says the shelf is new, then belongs to whoever sets it up', async () => {
    const before = await call('GET', '/library')
    expect(before.status).toBe(401)
    expect(await before.json()).toMatchObject({ door: { isNew: true, askName: false, canJoin: false } })
    expect((await signIn()).status, 'no passcode works yet').toBe(401)
    const res = await setUp('  Asha ')
    expect(res.status).toBe(201)
    cookie = res.headers.get('set-cookie')!.split(';')[0]!
    expect((await library()).name).toBe('Asha')
    cookie = ''
    expect(await (await call('GET', '/library')).json()).toMatchObject({ door: { isNew: false, askName: false, canJoin: false } })
    expect((await setUp('Thief', 'other-words')).status).toBe(409)
    expect((await signIn('other-words')).status).toBe(401)
    expect((await signIn()).status).toBe(200)
  })
  it('lets only one of many people in at the same moment', async () => {
    const all = await Promise.all(['one', 'two', 'three', 'four'].map((n) => setUp(n, `${n}-passcode`)))
    expect(all.map((r) => r.status).sort()).toEqual([201, 409, 409, 409])
  })
  it('refuses a missing name and weak passcodes, and keeps the shelf unclaimed', async () => {
    for (const [name, passcode] of [['', 'open-sesame'], ['x'.repeat(41), 'open-sesame'], ['Asha', ''], ['Asha', '12345'], ['Asha', '123456'], ['Asha', 'aaaaaaaa'], ['Asha Rao', 'asha rao']] as const) {
      expect((await setUp(name, passcode)).status, `${name} / ${passcode}`).toBe(400)
    }
    expect((await setUp()).status).toBe(201)
  })
  it('never stores the passcode as typed, and forgives curly quotes', async () => {
    await setUp('Asha', 'don’t tell—anyone')
    const { results } = await db.prepare('SELECT * FROM readers').all()
    expect(JSON.stringify(results)).not.toMatch(/tell/)
    expect((await signIn("don't tell--anyone")).status).toBe(200)
  })
  it('signs every device out after a passcode reset, and keeps the books', async () => {
    await setUp(); await signIn(); await add()
    await db.prepare('UPDATE readers SET hash = NULL').run()
    expect((await call('GET', '/library')).status).toBe(401)
    const old = cookie
    await setUp('Asha', 'open-sesame')
    expect((await call('GET', '/library')).status, 'the old cookie, even with the same passcode').toBe(401)
    expect(cookie).toBe(old)
    await signIn()
    expect((await library()).books).toHaveLength(1)
  })
})

describe('signing in', () => {
  it('keeps everything private without a passcode', async () => {
    for (const [m, p] of [['GET', '/library'], ['POST', '/books'], ['PATCH', '/books/x'], ['DELETE', '/books/x'], ['POST', '/books/x/restore'], ['PUT', '/books/x/cover'], ['GET', '/pictures/ol-1'], ['GET', '/known?q=dune'], ['POST', '/tip']] as const) {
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
    const [id, expires, sig] = value.split('.') as [string, string, string]
    for (const bad of [`${id}.${Number(expires) + 1}.${sig}`, `2.${expires}.${sig}`, `${id}.${expires}.AAAA`, `${id}.1.${sig}`, `${expires}.${sig}`, `${id}.${expires}`, '..', '%%%.%%%.%%%']) {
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
    expect((await DB.prepare('SELECT * FROM pictures').all()).results).toHaveLength(0)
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
    const res = await call('GET', `/pictures/${saved.cover}`)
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

describe('several shelves', () => {
  const jpeg = (n: number) => new Uint8Array([0xff, 0xd8, 0xff, n])
  const openPlace = () => db.prepare('INSERT INTO readers DEFAULT VALUES').run()
  const door = async () => { cookie = ''; return ((await (await call('GET', '/library')).json()) as { door: object }).door }
  const as = async (name: string) => { expect((await signIn(name === 'Asha' ? 'open-sesame' : 'quiet-river', '1.2.3.4', name)).status).toBe(200) }

  it('lets one more person in only while a place is open, then asks for names', async () => {
    expect((await setUp('Ravi', 'quiet-river')).status).toBe(409)
    await openPlace()
    expect(await door()).toEqual({ isNew: false, askName: false, canJoin: true })
    expect((await setUp('ASHA', 'quiet-river')).status, 'names must differ').toBe(400)
    expect((await setUp('Ravi', 'quiet-river')).status).toBe(201)
    expect((await setUp('Meena', 'third-person')).status).toBe(409)
    expect(await door()).toEqual({ isNew: false, askName: true, canJoin: false })
    expect((await signIn('quiet-river', '1.2.3.4', 'Asha')).status, 'someone else’s passcode').toBe(401)
    expect((await signIn('quiet-river')).status, 'no name').toBe(401)
    await as('ravi')
    expect((await library()).name).toBe('Ravi')
  })

  it('shares book details and covers, but never progress, edits or photos', async () => {
    await openPlace(); await setUp('Ravi', 'quiet-river')
    await as('Asha')
    const hers = await add({ shelf: 'reading' })
    expect(await (await call('GET', '/known?q=dun')).json()).toMatchObject([{ olKey: hers.olKey, cover: null }])
    const shared = (await (await call('PUT', `/books/${hers.id}/cover?auto=1`, jpeg(1))).json()) as Book
    await call('PATCH', `/books/${hers.id}`, { title: 'My Dune', page: 50 })

    await as('Ravi')
    expect((await library()).books).toEqual([])
    expect(await (await call('GET', '/known?q=herbert%20dune')).json()).toMatchObject([{ title: 'Dune', pages: 604, cover: shared.cover }])
    const his = await add()
    expect(his).toMatchObject({ title: 'Dune', page: 0, cover: shared.cover })
    expect((await call('GET', `/pictures/${shared.cover}`)).status).toBe(200)
    for (const [m, p] of [['PATCH', ''], ['PUT', '/cover'], ['POST', '/restore']] as const) {
      expect((await call(m, `/books/${hers.id}${p}`, m === 'PUT' ? jpeg(9) : { page: 1 })).status, `${m} on her book`).toBe(404)
    }
    await call('DELETE', `/books/${hers.id}`)
    const photo = (await (await call('PUT', `/books/${his.id}/cover`, jpeg(2))).json()) as Book

    await as('Asha')
    expect((await library()).books).toMatchObject([{ title: 'My Dune', page: 50, cover: shared.cover }])
    expect((await call('GET', `/pictures/${photo.cover}`)).status, 'his own photo').toBe(404)
    expect((await call('GET', `/pictures/${shared.cover}`)).status, 'still there after he changed his').toBe(200)
  })
})

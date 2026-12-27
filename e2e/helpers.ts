import { crc32, deflateSync } from 'node:zlib'
import { execSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'

export const PASSCODE = 'open-sesame'

/** A plain one-colour PNG, standing in for a cover. */
export function png(width: number, height: number, rgb = [40, 90, 94]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4)
    len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 2, 0, 0, 0], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => rgb).flat())])
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(height).fill(row)))), chunk('IEND', Buffer.alloc(0))])
}

const work = (n: number, title: string, author: string, pages?: number, cover?: number) => ({ key: `/works/OL${n}W`, title, author_name: [author], number_of_pages_median: pages, cover_i: cover, first_publish_year: 1950 + n })
const SHELF = [
  work(1, 'The Guide', 'R. K. Narayan', 223, 101), work(2, 'Swami and Friends', 'R. K. Narayan', 184, 102),
  work(3, 'The Financial Expert', 'R. K. Narayan', 232, 999), work(4, 'The Bachelor of Arts', 'R. K. Narayan', 227),
  work(5, 'Ponniyin Selvan', 'Kalki', undefined, 103), work(6, 'Piranesi', 'Susanna Clarke', 272, 104),
]

/** Open Library, without the internet. Cover 999 is the wide logo it sometimes serves. */
export async function fakeOpenLibrary(page: Page) {
  const open = { 'access-control-allow-origin': '*' }
  await page.route('https://openlibrary.org/search.json*', (r) => {
    const q = new URL(r.request().url()).searchParams.get('q')!.toLowerCase()
    if (q === 'broken') return r.fulfill({ status: 503, headers: open })
    const docs = q.startsWith('isbn:') ? [SHELF[5]] : SHELF.filter((d) => `${d.title} ${d.author_name[0]}`.toLowerCase().includes(q))
    return r.fulfill({ json: { docs }, headers: open })
  })
  await page.route('https://openlibrary.org/search/authors.json*', (r) => r.fulfill({ json: { docs: [] }, headers: open }))
  await page.route('https://openlibrary.org/isbn/*', (r) => r.fulfill({ json: { number_of_pages: 245, covers: [104] }, headers: open }))
  await page.route('https://covers.openlibrary.org/**', (r) => r.fulfill({ body: r.request().url().includes('/999-') ? png(320, 220, [0, 0, 0]) : png(200, 300), contentType: 'image/png', headers: open }))
}

export async function openShelf(page: Page) {
  await fakeOpenLibrary(page)
  const headers = { origin: site() }
  await page.request.post('/api/setup', { data: { name: 'Asha', passcode: PASSCODE }, headers }) // does nothing if it's set up already
  expect((await page.request.post('/api/login', { data: { passcode: PASSCODE }, headers })).ok()).toBe(true)
  const { books } = (await (await page.request.get('/api/library')).json()) as { books: { id: string }[] }
  for (const b of books) await page.request.delete(`/api/books/${b.id}`, { headers })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Asha’s Bookshelf' })).toBeVisible()
}
const site = () => test.info().project.use.baseURL!

function sql(command: string) {
  execSync(`npx wrangler d1 execute DB --local --persist-to .wrangler/e2e-${new URL(site()).port} --command "${command}"`, { stdio: 'pipe', env: { ...process.env, CI: '1' } })
}
/** Back to one shelf that nobody has set up, and no known books. */
export const startOver = () => sql('DELETE FROM pictures; DELETE FROM books; DELETE FROM works; DELETE FROM login_attempts; DELETE FROM readers; INSERT INTO readers (id) VALUES (1)')
export const openPlace = () => sql('INSERT INTO readers DEFAULT VALUES')

export async function addBook(page: Page, search: string, title: string, button: string) {
  if (!(await page.getByRole('heading', { name: 'Add a book' }).isVisible())) await page.getByRole('button', { name: /^Add( your first book)?$/ }).first().click()
  await page.getByLabel('Search for a book to add').fill(search)
  await page.getByRole('button', { name: `Add ${title}`, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: button }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Added to' })).toBeVisible()
}
export const seeShelf = (page: Page) => page.getByRole('button', { name: 'See shelf' }).click()
export const row = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

export async function hold(page: Page, title: string) {
  const box = (await page.getByRole('button', { name: `Open ${title}` }).boundingBox())!
  await page.mouse.move(box.x + 30, box.y + 40)
  await page.mouse.down()
  await expect(page.getByRole('dialog', { name: `Options for ${title}` })).toBeVisible()
  await page.mouse.up()
}

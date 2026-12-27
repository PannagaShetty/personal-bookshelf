/** Book rules used by both the app and the API, so they can never disagree. */

export const SHELVES = ['reading', 'want', 'read'] as const
export type Shelf = (typeof SHELVES)[number]
export const SHELF_NAMES: Record<Shelf, string> = { reading: 'Reading', want: 'Wishlist', read: 'Read' }

export const MAX_PAGES = 9999
export const MAX_NAME = 40
export const MIN_PASSCODE = 6
export const MAX_COVER_BYTES = 1_000_000

export interface Book {
  id: string
  olKey: string | null
  title: string
  author: string
  pages: number | null
  year: number | null
  coverId: number | null
  cover: string | null
  shelf: Shelf
  page: number
  paused: boolean
  startedAt: number | null
  finishedAt: number | null
  movedAt: number
  addedAt: number
}

export type Patch = Partial<
  Pick<Book, 'title' | 'author' | 'pages' | 'coverId' | 'shelf' | 'page' | 'paused' | 'startedAt' | 'finishedAt' | 'movedAt'>
>
export type NewBook = Pick<Book, 'id' | 'olKey' | 'title' | 'author' | 'pages' | 'year' | 'coverId' | 'shelf'>

/** A book as Open Library describes it; `cover` is our saved picture, if we have one. */
export interface Found {
  olKey: string
  title: string
  author: string
  pages: number | null
  year: number | null
  coverId: number | null
  cover?: string | null
}

/** What the app shows someone who isn't signed in. */
export interface Door {
  /** Nobody has set up a shelf yet. */
  isNew: boolean
  /** Several people have shelves, so a passcode alone isn't enough. */
  askName: boolean
  /** A place is open for one more person. */
  canJoin: boolean
}

/** Plain lower-case words, without accents, for matching. */
export const words = (s: string) => s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)

export interface LibraryData {
  name: string
  books: Book[]
  tipSeen: boolean
}

/** Applies a change and keeps page, pause and shelf consistent with each other. */
export function applyPatch(book: Book, patch: Patch): Book {
  const next = { ...book, ...patch }
  if (next.shelf !== 'reading') next.paused = false
  if (next.shelf === 'want') next.page = 0
  if (next.shelf === 'read') next.page = next.pages ?? next.page
  next.page = Math.max(0, Math.min(next.pages ?? MAX_PAGES, next.page))
  return next
}

export const moves = {
  start: (now: number): Patch => ({ shelf: 'reading', page: 0, paused: false, startedAt: now, movedAt: now }),
  finish: (now: number): Patch => ({ shelf: 'read', finishedAt: now, movedAt: now }),
  alreadyRead: (now: number): Patch => ({ shelf: 'read', movedAt: now }),
}

/** Everything a move can change, for Undo. */
export function whereItWas(b: Book): Patch {
  return { shelf: b.shelf, page: b.page, paused: b.paused, startedAt: b.startedAt, finishedAt: b.finishedAt, movedAt: b.movedAt }
}

export function onShelf(books: Book[], shelf: Shelf, find = ''): Book[] {
  const q = find.trim().toLowerCase()
  return books
    .filter((b) => b.shelf === shelf && `${b.title} ${b.author}`.toLowerCase().includes(q))
    .sort((a, b) => Number(a.paused) - Number(b.paused) || b.movedAt - a.movedAt)
}

function day(at: number, now: number): string {
  const d = new Date(at)
  const n = new Date(now)
  if (d.toDateString() === n.toDateString()) return 'today'
  const sameYear = d.getFullYear() === n.getFullYear()
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
}

function month(at: number, now: number): string {
  const d = new Date(at)
  const n = new Date(now)
  if (d.toDateString() === n.toDateString()) return 'today'
  const sameYear = d.getFullYear() === n.getFullYear()
  return 'in ' + d.toLocaleDateString('en-GB', { month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
}

/** The small line under a book's author, such as "272 pages. Started 12 December". */
export function describe(b: Book, now = Date.now()): string {
  const size = b.pages ? `${b.pages} ${b.pages === 1 ? 'page' : 'pages'}. ` : ''
  if (b.shelf === 'want') return `${size}Added ${month(b.addedAt, now)}`
  if (b.shelf === 'read') return size + (b.finishedAt ? `Finished ${month(b.finishedAt, now)}` : 'Already read')
  if (b.paused) return `${size}Paused`
  if (!b.startedAt) return `${size}Reading`
  return size + (b.finishedAt ? 'Reading again since ' : 'Started ') + day(b.startedAt, now)
}

export function pagesLeft(b: Book): string {
  if (!b.pages) return 'To add the total pages, hold the book on the shelf'
  const left = b.pages - b.page
  if (left <= 0) return 'You’re on the last page'
  return left === 1 ? '1 page left' : `${left} pages left`
}

import { MAX_PAGES, SHELVES, type NewBook, type Patch, type Shelf } from '../shared/books'

export class InputError extends Error {}

type Raw = Record<string, unknown>
function object(v: unknown): Raw {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new InputError('That didn’t look right. Please try again.')
  return v as Raw
}
function text(v: unknown, name: string, max: number, required = false): string {
  const s = typeof v === 'string' ? v.trim() : ''
  if (typeof v !== 'string' || (required && !s)) throw new InputError(`Please add the ${name}.`)
  if (s.length > max) throw new InputError(`The ${name} is too long.`)
  return s
}
function whole(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new InputError(`The ${name} doesn’t look right.`)
  return v
}
const orNull = <T>(v: unknown, read: () => T): T | null => (v === null || v === undefined ? null : read())
function shelf(v: unknown): Shelf {
  if (!SHELVES.includes(v as Shelf)) throw new InputError('That shelf doesn’t exist.')
  return v as Shelf
}
const time = (v: unknown) => whole(v, 'date', 0, 8.64e15)
const pages = (v: unknown) => orNull(v, () => whole(v, 'number of pages', 1, MAX_PAGES))
const coverId = (v: unknown) => orNull(v, () => whole(v, 'cover', 1, 1e12))

export function readNewBook(input: unknown): NewBook {
  const b = object(input)
  const id = text(b.id, 'id', 36, true)
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new InputError('That didn’t look right. Please try again.')
  const olKey = orNull(b.olKey, () => text(b.olKey, 'book key', 40, true))
  if (olKey && !/^\/works\/OL\d+W$/.test(olKey)) throw new InputError('That didn’t look right. Please try again.')
  return {
    id, olKey,
    title: text(b.title, 'title', 300, true),
    author: text(b.author ?? '', 'author', 200),
    pages: pages(b.pages),
    year: orNull(b.year, () => whole(b.year, 'year', -5000, 3000)),
    coverId: coverId(b.coverId),
    shelf: shelf(b.shelf),
  }
}

export function readPatch(input: unknown): Patch {
  const b = object(input)
  const p: Patch = {}
  if ('title' in b) p.title = text(b.title, 'title', 300, true)
  if ('author' in b) p.author = text(b.author, 'author', 200)
  if ('pages' in b) p.pages = pages(b.pages)
  if ('coverId' in b) p.coverId = coverId(b.coverId)
  if ('shelf' in b) p.shelf = shelf(b.shelf)
  if ('page' in b) p.page = whole(b.page, 'page', 0, MAX_PAGES)
  if ('paused' in b) p.paused = b.paused === true
  if ('startedAt' in b) p.startedAt = orNull(b.startedAt, () => time(b.startedAt))
  if ('finishedAt' in b) p.finishedAt = orNull(b.finishedAt, () => time(b.finishedAt))
  if ('movedAt' in b) p.movedAt = time(b.movedAt)
  return p
}

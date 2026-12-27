import { MAX_PAGES, words, type Found } from '../shared/books'

export interface Doc {
  key: string; title?: string; author_name?: string[]; author_alternative_name?: string[]; cover_i?: number
  number_of_pages_median?: number; first_publish_year?: number; readinglog_count?: number
  editions?: { docs?: { title?: string; language?: string[]; cover_i?: number }[] }
}
export interface Author { key: string; name: string; alternate_names?: string[]; readinglog_count?: number }
interface Edition { number_of_pages?: number; covers?: number[] }

const OL = 'https://openlibrary.org'
const FIELDS = 'key,title,author_name,author_alternative_name,cover_i,number_of_pages_median,first_publish_year,readinglog_count,editions,editions.title,editions.language,editions.cover_i'

const isLatin = (s: string) => !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(s)
const pagesOf = (n?: number) => (n && Number.isInteger(n) && n > 0 && n <= MAX_PAGES ? n : null)
const coverOf = (n?: number) => (n && n > 0 ? n : null)

export function asIsbn(text: string): string | null {
  const s = text.replace(/[\s-]/g, '').toUpperCase()
  return /^(97[89]\d{10}|\d{9}[\dX])$/.test(s) ? s : null
}

/** "村上春樹" as "Haruki Murakami": the spelling most of Open Library's alternatives agree on. */
function readable(name: string, alternatives: string[]): string {
  if (isLatin(name)) return name
  const votes = new Map<string, number>()
  for (const alt of alternatives) if (isLatin(alt) && !alt.includes(',') && alt.trim().includes(' ')) votes.set(alt.trim().toLowerCase(), (votes.get(alt.trim().toLowerCase()) ?? 0) + 1)
  const best = [...votes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
  return best ? best.replace(/(^|[\s.-])\p{L}/gu, (c) => c.toUpperCase()) : name
}

/** Open Library files a work under its first title, so "O Alquimista" becomes "The Alchemist". */
export function toFound(d: Doc): Found {
  const title = d.title ?? ''
  const english = d.editions?.docs?.find((e) => e.title && e.language?.includes('eng'))
  const [a, b] = [words(title).join(' '), words(english?.title ?? '').join(' ')]
  const translated = english && !a.includes(b) && !b.includes(a)
  const names = d.author_name ?? []
  return {
    olKey: d.key,
    title: (translated ? english.title! : title).slice(0, 300),
    author: names.slice(0, 2).map((n) => readable(n, names.length === 1 ? (d.author_alternative_name ?? []) : [])).join(', ').slice(0, 200),
    pages: pagesOf(d.number_of_pages_median),
    year: d.first_publish_year ?? null,
    coverId: (translated ? coverOf(english.cover_i) : null) ?? coverOf(d.cover_i),
  }
}

/**
 * The author a search names, if it clearly names one. Open Library ranks titles well, but puts
 * books about an author before books by them. A well-read book with that exact title wins, so
 * "dune" and "emma" stay title searches. One author can have several entries; the main ones count.
 */
export function authorsNamed(text: string, authors: Author[], docs: Doc[]): string[] {
  const query = words(text)
  if (!query.length) return []
  const matches = (name: string) => {
    const left = words(name)
    return query.every((q) => { const i = left.findIndex((w) => w.startsWith(q)); if (i >= 0) left.splice(i, 1); return i >= 0 })
  }
  const found = authors
    .filter((a) => (a.readinglog_count ?? 0) > 0 && [a.name, ...(a.alternate_names ?? [])].some(matches))
    .sort((a, b) => b.readinglog_count! - a.readinglog_count!)
  const top = found[0]?.readinglog_count ?? 0
  const titled = Math.max(0, ...docs.filter((d) => words(d.title ?? '').join(' ') === query.join(' ')).map((d) => d.readinglog_count ?? 0))
  if (!top || titled * 10 >= top) return []
  return found.filter((a) => a.readinglog_count! * 10 >= top).slice(0, 3).map((a) => a.key).filter((k) => /^OL\d+A$/.test(k))
}

async function get<T>(path: string, params: Record<string, string>, signal: AbortSignal): Promise<T> {
  const res = await fetch(`${OL}/${path}?${new URLSearchParams(params)}`, { signal })
  if (!res.ok) throw new Error(`Open Library: ${res.status}`)
  return (await res.json()) as T
}

async function ask(q: string, signal: AbortSignal, extra: Record<string, string> = {}): Promise<Doc[]> {
  const { docs } = await get<{ docs: Doc[] }>('search.json', { q, fields: FIELDS, lang: 'en', limit: '20', ...extra }, signal)
  return docs.filter((d) => d.title && /^\/works\/OL\d+W$/.test(d.key))
}

export async function searchBooks(text: string, stop: AbortSignal): Promise<Found[]> {
  const signal = AbortSignal.any([stop, AbortSignal.timeout(20_000)])
  const isbn = asIsbn(text)
  if (isbn) {
    // An ISBN is one exact edition, so use that edition's own page count and cover.
    const [docs, edition] = await Promise.all([
      ask(`isbn:${isbn}`, signal),
      get<Edition>(`isbn/${isbn}.json`, {}, signal).catch(() => null),
    ])
    return docs.map(toFound).map((b, i) => (i || !edition ? b : { ...b, pages: pagesOf(edition.number_of_pages) ?? b.pages, coverId: coverOf(edition.covers?.find((c) => c > 0)) ?? b.coverId }))
  }
  // Symbols such as ":" and "(" have a special meaning in Open Library searches.
  const plain = text.replace(/[^\p{L}\p{N}\p{M}'’.-]+/gu, ' ').trim()
  if (!plain) return []
  const [docs, authors] = await Promise.all([
    ask(plain, signal),
    get<{ docs?: Author[] }>('search/authors.json', { q: plain, limit: '10' }, signal).then((r) => r.docs ?? []).catch(() => []),
  ])
  const keys = authorsNamed(plain, authors, docs)
  const theirs = keys.length ? await ask(`author_key:(${keys.join(' OR ')})`, signal, { sort: 'readinglog' }).catch(() => []) : []
  const known = new Set(theirs.map((d) => d.key))
  return [...theirs, ...docs.filter((d) => !known.has(d.key))].slice(0, 30).map(toFound)
}

/** True when this is plainly the book being searched for, so there's no need to ask Open Library. */
export function isExactly(b: Found, text: string): boolean {
  const query = words(text).join(' '), title = words(b.title).join(' '), author = words(b.author).join(' ')
  return !!query && [title, `${title} ${author}`, `${author} ${title}`].includes(query)
}

/**
 * Looks in our own database first. Open Library is asked only when the book isn't there, or when
 * the reader wants more; if it can't be reached, whatever we have is still shown.
 */
export async function search(text: string, wide: boolean, stop: AbortSignal, ours: (text: string) => Promise<Found[]>, theirs = searchBooks): Promise<{ found: Found[]; more: boolean }> {
  const known = await ours(text).catch(() => [])
  if (!wide && known.some((b) => isExactly(b, text))) return { found: known, more: true }
  try {
    const saved = new Map(known.map((b) => [b.olKey, b]))
    return { found: (await theirs(text, stop)).map((b) => ({ ...b, cover: saved.get(b.olKey)?.coverId === b.coverId ? saved.get(b.olKey)?.cover : null })), more: false }
  } catch (err) {
    if (stop.aborted || !known.length) throw err
    return { found: known, more: true }
  }
}

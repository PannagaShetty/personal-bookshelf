import { describe, expect, it } from 'vitest'
import { applyPatch, describe as line, moves, onShelf, pagesLeft, whereItWas, type Book } from '../shared/books'

const NOW = new Date(2026, 11, 27, 12).getTime()
const book: Book = {
  id: 'a', olKey: null, title: 'Piranesi', author: 'Susanna Clarke', pages: 272, year: 2020, coverId: null, cover: null,
  shelf: 'reading', page: 148, paused: false, startedAt: new Date(2026, 11, 12).getTime(), finishedAt: null, movedAt: 5, addedAt: 1,
}

describe('book rules', () => {
  it('keeps the page inside the book', () => {
    expect(applyPatch(book, { page: 999 }).page).toBe(272)
    expect(applyPatch(book, { page: -4 }).page).toBe(0)
    expect(applyPatch(book, { pages: 100 }).page).toBe(100)
    expect(applyPatch({ ...book, pages: null }, { page: 800 }).page).toBe(800)
  })
  it('finishing fills the page and clears a pause, and undo puts it all back', () => {
    const paused = { ...book, paused: true }
    const done = applyPatch(paused, moves.finish(NOW))
    expect(done).toMatchObject({ shelf: 'read', page: 272, paused: false, finishedAt: NOW })
    expect(applyPatch(done, whereItWas(paused))).toEqual(paused)
  })
  it('puts paused books last and the newest move first', () => {
    const books = [{ ...book, id: 'p', paused: true, movedAt: 9 }, { ...book, id: 'old', movedAt: 1 }, { ...book, id: 'new', movedAt: 3 }]
    expect(onShelf(books, 'reading').map((b) => b.id)).toEqual(['new', 'old', 'p'])
    expect(onShelf(books, 'reading', 'CLARKE')).toHaveLength(3)
    expect(onShelf(books, 'reading', 'dune')).toHaveLength(0)
  })
  it('describes each book in plain words', () => {
    expect(line(book, NOW)).toBe('272 pages. Started 12 December')
    expect(line({ ...book, paused: true }, NOW)).toBe('272 pages. Paused')
    expect(line({ ...book, shelf: 'want', addedAt: NOW }, NOW)).toBe('272 pages. Added today')
    expect(line({ ...book, shelf: 'read', finishedAt: new Date(2025, 4, 2).getTime() }, NOW)).toBe('272 pages. Finished in May 2025')
    expect(line({ ...book, shelf: 'read', pages: null }, NOW)).toBe('Already read')
    expect(pagesLeft(book)).toBe('124 pages left')
    expect(pagesLeft({ ...book, page: 271 })).toBe('1 page left')
  })
})

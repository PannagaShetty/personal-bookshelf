import { describe, expect, it, vi } from 'vitest'
import type { Found } from '../shared/books'
import { asIsbn, authorsNamed, search, toFound } from '../src/openlibrary'

const titled = (title: string, readinglog_count: number) => [{ key: '/works/OL1W', title, readinglog_count }]

describe('search', () => {
  it('knows when a search names an author, whatever name they are filed under', () => {
    const narayan = [{ key: 'OL2A', name: 'R. K. Narayan', readinglog_count: 21 }, { key: 'OL1A', name: 'Rasipuram Krishnaswamy Narayan', readinglog_count: 1395 }]
    expect(authorsNamed('r k narayan', narayan, titled('R.K. Narayan', 6))).toEqual(['OL1A'])
    const murakami = [{ key: 'OL3A', name: '村上春樹', alternate_names: ['HARUKI MURAKAMI'], readinglog_count: 6248 }]
    expect(authorsNamed('murakami', murakami, titled('Murakami', 8))).toEqual(['OL3A'])
  })
  it('leaves title searches alone', () => {
    expect(authorsNamed('dune', [{ key: 'OL4A', name: 'Heather Dune Macadam', readinglog_count: 17 }], titled('Dune', 4863))).toEqual([])
    expect(authorsNamed('emma', [{ key: 'OL5A', name: 'Emma Donoghue', readinglog_count: 6000 }], titled('Emma', 4000))).toEqual([])
    expect(authorsNamed('the guide', [{ key: 'OL6A', name: 'Someone Else', readinglog_count: 9000 }], [])).toEqual([])
  })
  it('shows translated books in English, but keeps clean titles', () => {
    const edition = (title: string, cover_i: number) => ({ editions: { docs: [{ title, language: ['eng'], cover_i }] } })
    expect(toFound({ key: 'k', title: '海辺のカフカ', cover_i: 1, author_name: ['村上春樹'], author_alternative_name: ['HARUKI MURAKAMI', 'Haruki Murakami', 'Murakami Kharuki', 'הרוקי'], ...edition('Kafka on the Shore', 2) }))
      .toMatchObject({ title: 'Kafka on the Shore', author: 'Haruki Murakami', coverId: 2 })
    expect(toFound({ key: 'k', title: 'Children of Dune', cover_i: 1, ...edition('Children of Dune (Dune Chronicles, Book 3)', 2) })).toMatchObject({ title: 'Children of Dune', coverId: 1 })
  })
  it('recognises ISBNs with or without dashes', () => {
    expect(asIsbn('978-1-63557-563-3')).toBe('9781635575633')
    expect(asIsbn('043942089X')).toBe('043942089X')
    expect(asIsbn('1984')).toBeNull()
  })
})

describe('our own books first', () => {
  const dune: Found = { olKey: '/works/OL1W', title: 'Dune', author: 'Frank Herbert', pages: 604, year: 1965, coverId: 7, cover: 'ol-7' }
  const run = (text: string, { wide = false, known = [dune], theirs = async () => [{ ...dune, cover: undefined }, { ...dune, olKey: '/works/OL2W', title: 'Dune Messiah' }] as Found[] } = {}) => {
    const asked = vi.fn(theirs)
    return { asked, result: search(text, wide, new AbortController().signal, async () => known, asked) }
  }
  it('doesn’t ask Open Library for a book we have', async () => {
    for (const text of ['dune', 'Dune Frank Herbert', 'frank herbert, dune']) {
      const { asked, result } = run(text)
      expect(await result).toEqual({ found: [dune], more: true })
      expect(asked).not.toHaveBeenCalled()
    }
  })
  it('asks when the match isn’t exact or the reader wants more, still using our saved cover', async () => {
    for (const r of [run('herbert'), run('dune', { wide: true })]) {
      expect((await r.result).found.map((b) => [b.title, b.cover])).toEqual([['Dune', 'ol-7'], ['Dune Messiah', null]])
      expect(r.asked).toHaveBeenCalledOnce()
    }
  })
  it('shows what we have when Open Library is down', async () => {
    const down = async () => { throw new Error('503') }
    expect(await run('herbert', { theirs: down }).result).toEqual({ found: [dune], more: true })
    await expect(run('herbert', { theirs: down, known: [] }).result).rejects.toThrow()
  })
})

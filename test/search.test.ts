import { describe, expect, it } from 'vitest'
import { asIsbn, authorsNamed, toFound } from '../src/openlibrary'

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

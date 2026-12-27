import { useEffect, useState } from 'react'
import { SHELF_NAMES, type Book, type Found, type Shelf } from '../shared/books'
import { api } from './api'
import { About } from './BookSheets'
import { nav } from './nav'
import { search as searchFor } from './openlibrary'
import { coverOf } from './pictures'
import { Cover, Icon, RoundButton, Sheet } from './ui'

const facts = (b: Found) => [b.year, b.pages ? `${b.pages} pages` : b.year ? 'page count missing' : 'Page count missing'].filter(Boolean).join(', ')

/** One clear main action, then two alternatives that each look different. */
export function AddButtons({ add, busy }: { add: (shelf: Shelf) => void; busy: boolean }) {
  return (
    <div className="add-buttons">
      <button type="button" className="big main" disabled={busy} onClick={() => add('want')}><Icon name="heart" />Add to Wishlist</button>
      <div className="pair">
        <button type="button" className="big sun" disabled={busy} onClick={() => add('reading')}><Icon name="book" />Start Reading</button>
        <button type="button" className="big outline" disabled={busy} onClick={() => add('read')}><Icon name="tick" />Already Read</button>
      </div>
    </div>
  )
}

export interface Search { text: string; state: 'idle' | 'busy' | 'done' | 'failed'; found: Found[]; more: boolean; wide: boolean }
export const EMPTY_SEARCH: Search = { text: '', state: 'idle', found: [], more: false, wide: false }

interface Props {
  books: Book[]
  search: Search
  setSearch: React.Dispatch<React.SetStateAction<Search>>
  picked: (Found & { id: string }) | null
  pick: (f: Found) => void
  picking: boolean
  add: (f: Found & { id: string }, shelf: Shelf) => Promise<void>
}

export function AddBook({ books, search, setSearch, picked, pick, picking, add }: Props) {
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const text = search.text.trim()

  useEffect(() => {
    if (text.length < 2) { setSearch((s) => ({ ...s, state: 'idle', found: [] })); return }
    if (search.state === 'done') return // coming back to results already here
    const stop = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const { found, more } = await searchFor(text, search.wide, stop.signal, api.known)
        setSearch((s) => (s.text.trim() === text ? { ...s, state: 'done', found, more } : s))
      } catch {
        if (!stop.signal.aborted) setSearch((s) => ({ ...s, state: 'failed', found: [] }))
      }
    }, search.wide ? 0 : 450)
    return () => { clearTimeout(timer); stop.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, retry])

  const hand = (label: string) => <button type="button" className="pill" onClick={() => nav.go({ at: 'hand' })}>{label}</button>
  return (
    <main className="screen adding">
      <header><RoundButton icon="back" label="Back to your shelves" onClick={nav.home} /><h1>Add a book</h1></header>
      <label className="look">
        <Icon name="lens" />
        <input id="look" type="search" aria-label="Search for a book to add" placeholder="Title, author or ISBN" autoComplete="off" enterKeyHint="search"
          autoFocus={!search.text} value={search.text} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          onChange={(e) => setSearch((s) => ({ ...s, wide: e.target.value.trim() === s.text.trim() && s.wide, text: e.target.value, state: e.target.value.trim() === s.text.trim() ? s.state : 'busy' }))} />
      </label>
      <p className="count" role="status">
        {search.state === 'busy' && 'Looking…'}
        {search.state === 'done' && search.found.length > 0 && (search.found.length === 1 ? '1 book' : `${search.found.length} books`)}
      </p>
      {search.found.length > 0 && (
        <>
          <ul className={search.state === 'busy' ? 'results old' : 'results'}>
            {search.found.map((b) => {
              const mine = books.find((m) => m.olKey === b.olKey)
              return (
                <li key={b.olKey}>
                  <div>
                    <div className="thumb"><Cover src={coverOf(b, 'M')} title={b.title} author={b.author} height={112} lazy /></div>
                    <div className="words"><h2>{b.title}</h2><p>{b.author}</p><p className="facts">{facts(b)}</p></div>
                    {mine
                      ? <span className="mine"><Icon name="tick" />{SHELF_NAMES[mine.shelf]}</span>
                      : <button type="button" className="add-one" aria-label={`Add ${b.title}`} onClick={() => { pick(b); nav.go({ at: 'pick' }) }}>Add</button>}
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="stack"><p><b>Not the one?</b></p>
            {search.more && search.state === 'done' && <button type="button" className="pill" onClick={() => { setSearch((s) => ({ ...s, state: 'busy', wide: true })); setRetry((n) => n + 1) }}>Search for more books</button>}
            {hand('Add it by hand')}</div>
        </>
      )}
      {search.state === 'idle' && <div className="stack"><p>Start typing and matching books will stand here.</p>{hand('Add one by hand')}</div>}
      {search.state === 'done' && !search.found.length && (
        <div className="stack"><h2>No match for “{text}”</h2><p>Try the author’s name or a shorter title. You can also add the book yourself.</p>{hand('Add it by hand')}</div>
      )}
      {search.state === 'failed' && (
        <div className="stack">
          <h2>Couldn’t search just now</h2>
          <p>{navigator.onLine ? 'Open Library isn’t answering. It usually comes back quickly.' : 'You’re offline. Search works again once you’re connected.'}</p>
          <button type="button" className="pill" onClick={() => { setSearch((s) => ({ ...s, state: 'busy' })); setRetry((n) => n + 1) }}>Try again</button>
          {hand('Add it by hand')}
        </div>
      )}
      <p className="credit">Book details from <a href="https://openlibrary.org" target="_blank" rel="noreferrer">Open Library</a></p>
      {picking && picked && (
        <Sheet label={`Add ${picked.title}`} onClose={nav.back}>
          <About title={picked.title} author={picked.author} line={facts(picked)} src={coverOf(picked, 'M')} />
          <AddButtons busy={busy} add={async (shelf) => { setBusy(true); await add(picked, shelf); setBusy(false) }} />
          <button type="button" className="plain" onClick={nav.back}>Cancel</button>
        </Sheet>
      )}
    </main>
  )
}

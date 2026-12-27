import { useEffect, useRef, useState } from 'react'
import { onShelf, SHELF_NAMES, SHELVES, type Book } from '../shared/books'
import { library } from './library'
import { nav } from './nav'
import { coverOf } from './pictures'
import { Cover, Icon, RoundButton, Wood } from './ui'

const HOLD_FOR = 500

/** Tap to open; hold for half a second, or right-click, for the menu. Swiping does neither. */
function BookOnShelf({ book }: { book: Book }) {
  const press = useRef<{ timer?: ReturnType<typeof setTimeout>; x: number; y: number; held: boolean }>({ x: 0, y: 0, held: false })
  const stop = () => clearTimeout(press.current.timer)
  const hold = () => {
    stop()
    if (press.current.held) return
    press.current.held = true
    navigator.vibrate?.(10)
    library.seeTip()
    nav.go({ at: 'hold', id: book.id })
  }
  const pct = book.pages ? (book.page / book.pages) * 100 : 0
  return (
    <button
      type="button" className="on-shelf" aria-label={`Open ${book.title}${book.paused ? ', paused' : ''}`}
      onPointerDown={(e) => { stop(); press.current = { x: e.clientX, y: e.clientY, held: false, timer: e.button ? undefined : setTimeout(hold, HOLD_FOR) } }}
      onPointerMove={(e) => { if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10) stop() }}
      onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
      onContextMenu={(e) => { e.preventDefault(); hold() }}
      onKeyDown={() => { press.current.held = false }}
      onClick={() => { stop(); if (press.current.held) press.current.held = false; else nav.go({ at: 'book', id: book.id }) }}
    >
      <Cover src={coverOf(book)} title={book.title} author={book.author} lazy={book.shelf !== 'reading'} />
      {book.paused ? <span className="paused"><Icon name="pause" />Paused</span>
        : book.shelf === 'reading' && <span className="progress"><span style={{ width: `${pct}%` }} /></span>}
    </button>
  )
}

export function Shelf({ name, books, loading }: { name: string; books: Book[]; loading: boolean }) {
  const [find, setFind] = useState('')
  const [finding, setFinding] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => { if (finding) box.current?.focus() }, [finding])
  const empty = !loading && !books.length
  const stopFinding = () => { setFinding(false); setFind('') }
  return (
    <main className="screen shelf">
      <header>
        <h1 className={`${name ? 'named' : ''} ${finding ? 'while-finding' : ''}`}>{name ? <><span>{name}’s</span> Bookshelf</> : import.meta.env.VITE_APP_NAME}</h1>
        {!empty && (
          <>
            <label className={`find ${finding ? 'open' : ''}`}>
              <Icon name="lens" />
              <input id="find" type="search" aria-label="Find a book on your shelf" placeholder="Find a book" value={find} onChange={(e) => setFind(e.target.value)} ref={box} />
            </label>
            <span className="phone-only">{finding ? <RoundButton icon="cross" label="Stop searching" onClick={stopFinding} /> : <RoundButton icon="lens" label="Find a book on your shelf" onClick={() => setFinding(true)} />}</span>
          </>
        )}
        <button type="button" className={`add ${finding ? 'while-finding' : ''}`} onClick={() => nav.go({ at: 'add' })}><Icon name="plus" />Add</button>
      </header>
      {SHELVES.map((shelf) => {
        const row = onShelf(books, shelf, find)
        return (
          <section key={shelf} className={shelf} aria-label={SHELF_NAMES[shelf]}>
            <h2>{SHELF_NAMES[shelf]} {!empty && <span>{row.length}</span>}</h2>
            <div className="row">
              {row.map((b) => <BookOnShelf key={b.id} book={b} />)}
              {!row.length && !loading && (
                empty && shelf === 'reading'
                  ? <div className="welcome"><p>Your shelves are ready.</p><button type="button" className="big main" onClick={() => nav.go({ at: 'add' })}><Icon name="plus" />Add your first book</button></div>
                  : <p className="none">{find.trim() ? 'No match on this shelf.' : EMPTY[shelf]}</p>
              )}
            </div>
            <Wood />
          </section>
        )
      })}
    </main>
  )
}
const EMPTY = {
  reading: 'Nothing on the go right now.',
  want: 'Books you want to read will stand here.',
  read: 'Books you finish will stand here.',
}

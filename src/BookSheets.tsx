import { useRef, useState } from 'react'
import { describe, MAX_PAGES, moves, pagesLeft, whereItWas, type Book, type Patch } from '../shared/books'
import { library } from './library'
import { nav } from './nav'
import { coverOf } from './pictures'
import { Cover, Icon, RoundButton, Sheet, type Message } from './ui'

type Say = (m: Message | null) => void

export const About = ({ title, author, line, src }: { title: string; author: string; line: string; src: string | null }) => (
  <div className="about">
    <Cover src={src} title={title} author={author} height={168} />
    <div><h2>{title}</h2><p>{author}</p><p className="facts">{line}</p></div>
  </div>
)

const SETTLE = 600

export function BookSheet({ book, say }: { book: Book; say: Say }) {
  const started = useRef<{ at: number; before: Patch } | null>(null)
  /** Finish and Pause appear right where Start was, so the second half of a double tap is ignored. */
  const settled = () => !started.current || Date.now() - started.current.at > SETTLE
  /** Moves the book off this shelf, closes the sheet and offers Undo. */
  const leave = (patch: Patch, text: string) => {
    const before = whereItWas(book)
    library.change(book.id, patch, true)
    nav.back()
    say({ text, icon: 'tick', actions: [{ label: 'Undo', run: () => { library.change(book.id, before, true); say(null) } }] })
  }
  const start = () => {
    started.current = { at: Date.now(), before: whereItWas(book) }
    library.change(book.id, moves.start(Date.now()), true)
  }
  const close = () => {
    nav.back()
    const before = started.current?.before
    if (before) say({ text: `Started ${book.title}`, icon: 'book', actions: [{ label: 'Undo', run: () => { library.change(book.id, before, true); say(null) } }] })
  }
  return (
    <Sheet label={book.shelf === 'reading' ? 'Reading tracker' : 'Book details'} onClose={close}>
      <About title={book.title} author={book.author} line={describe(book)} src={coverOf(book)} />
      {book.shelf === 'reading' && (
        <>
          <Tracker book={book} />
          <div className="pair">
            {book.paused
              ? <button type="button" className="big outline" onClick={() => library.change(book.id, { paused: false }, true)}><Icon name="play" />Resume Reading</button>
              : <button type="button" className="big outline" onClick={() => { if (settled()) { library.change(book.id, { paused: true }, true); nav.back() } }}><Icon name="pause" />Pause Reading</button>}
            <button type="button" className="big main" onClick={() => { if (settled()) leave(moves.finish(Date.now()), `Finished ${book.title}`) }}><Icon name="tick" />Finish Reading</button>
          </div>
        </>
      )}
      {book.shelf === 'want' && (
        <div className="pair">
          <button type="button" className="big outline" onClick={() => leave(moves.alreadyRead(Date.now()), `Moved ${book.title} to Read`)}><Icon name="tick" />Already Read</button>
          <button type="button" className="big sun" onClick={start}><Icon name="book" />Start Reading</button>
        </div>
      )}
      {book.shelf === 'read' && <button type="button" className="big sun" onClick={start}><Icon name="again" />Read Again</button>}
      <div className="shut"><RoundButton icon="cross" label="Close" onClick={close} tone="clear" /></div>
    </Sheet>
  )
}

function Tracker({ book }: { book: Book }) {
  const [typed, setTyped] = useState<string | null>(null)
  const turn = (page: number) => { setTyped(null); library.change(book.id, { page: Math.max(0, Math.min(book.pages ?? MAX_PAGES, page)) }) }
  const pct = book.pages ? book.page / book.pages : 0
  return (
    <div className="tracker">
      <div className="page">
        <RoundButton icon="minus" label="Back one page" onClick={() => turn(book.page - 1)} />
        <div>
          <label htmlFor="page">Page</label>
          <input
            id="page" type="text" inputMode="numeric" autoComplete="off" value={typed ?? book.page}
            onFocus={(e) => e.currentTarget.select()} onBlur={() => setTyped(null)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 4)
              const page = Math.min(book.pages ?? MAX_PAGES, Number(digits))
              if (digits) turn(page)
              setTyped(digits ? String(page) : '')
            }}
          />
          {book.pages && <span>of {book.pages}</span>}
        </div>
        <RoundButton icon="plus" label="Forward one page" onClick={() => turn(book.page + 1)} />
      </div>
      {book.pages && (
        <input className="slide" type="range" aria-label="Drag to your page" min={0} max={book.pages} value={book.page}
          onChange={(e) => turn(Number(e.target.value))} style={{ '--fill': `calc(15px + (100% - 30px) * ${pct})` } as React.CSSProperties} />
      )}
      <p>{pagesLeft(book)}</p>
    </div>
  )
}

export function HoldMenu({ book, say }: { book: Book; say: Say }) {
  const remove = async () => {
    nav.back()
    if (await library.remove(book.id)) say({ text: `Deleted ${book.title}`, icon: 'tick', actions: [{ label: 'Undo', run: () => { void library.restore(book.id); say(null) } }] })
  }
  return (
    <Sheet label={`Options for ${book.title}`} onClose={nav.back} className="lifted">
      <Cover src={coverOf(book)} title={book.title} author={book.author} />
      <div className="menu">
        <button type="button" className="danger" onClick={() => void remove()}>Delete from shelf<Icon name="bin" /></button>
        <button type="button" onClick={() => nav.swap({ at: 'edit', id: book.id })}>Edit book details<Icon name="pencil" /></button>
      </div>
    </Sheet>
  )
}

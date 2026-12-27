import { useCallback, useEffect, useRef, useState } from 'react'
import { SHELF_NAMES, type Found, type NewBook, type Shelf as ShelfName } from '../shared/books'
import { AddBook, AddButtons, EMPTY_SEARCH, type Search } from './AddBook'
import { BookForm, type Details } from './BookForm'
import { BookSheet, HoldMenu } from './BookSheets'
import { library, useLibrary } from './library'
import { nav, usePlace } from './nav'
import { Passcode, Welcome } from './Passcode'
import { coverOf } from './pictures'
import { Shelf } from './Shelf'
import { Icon, Toast, type Message } from './ui'

const MESSAGE_FOR = 10_000

export function App() {
  const { status, door, name, books, tipSeen } = useLibrary()
  const place = usePlace()
  const [message, setMessage] = useState<Message | null>(null)
  const [search, setSearch] = useState<Search>(EMPTY_SEARCH)
  const [picked, setPicked] = useState<(Found & { id: string }) | null>(null)
  const [added, setAdded] = useState<string | null>(null)
  const say = useCallback((m: Message | null) => setMessage(m), [])

  useEffect(() => {
    library.onProblem = (text) => say({ text })
    void library.refresh()
  }, [say])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => setMessage(null), MESSAGE_FOR)
    return () => clearTimeout(t)
  }, [message])

  const book = 'id' in place ? books.find((b) => b.id === place.id) : undefined
  // An address for a book or result that's gone (a reload, or deleted elsewhere) falls back a step.
  const lost = status === 'ready' && (('id' in place && !book) || (place.at === 'pick' && !picked))
  useEffect(() => { if (lost) nav.swap({ at: place.at === 'pick' ? 'add' : 'shelf' }) }, [lost, place.at])

  // Leaving the shelf starts a new search next time, and moving on clears the last message.
  const last = useRef(place.at)
  useEffect(() => {
    if (place.at === last.current) return
    last.current = place.at
    if (place.at === 'shelf') setSearch(EMPTY_SEARCH)
    if (place.at === 'add' || place.at === 'book' || place.at === 'hold') setMessage((m) => (m?.actions?.some((a) => a.label === 'See shelf') && place.at === 'add' ? m : null))
  }, [place.at])

  useEffect(() => { document.title = name ? `${name}’s Bookshelf` : import.meta.env.VITE_APP_NAME }, [name])

  if (status === 'new') return <Welcome />
  if (status === 'locked') return <Passcode door={door} />

  const add = async (f: Omit<NewBook, 'shelf'>, shelf: ShelfName, photo?: Blob | null) => {
    const saved = await library.add({ ...f, shelf })
    if (saved && photo) await library.setCover(saved.id, photo)
    if (saved) setAdded(saved.id)
    return saved
  }
  const addFound = async (f: Found & { id: string }, shelf: ShelfName) => {
    const saved = await add(f, shelf)
    if (!saved) return
    nav.back()
    say({
      text: `Added to ${SHELF_NAMES[shelf]}`,
      actions: [
        { label: 'Undo', quiet: true, run: () => { setAdded(null); say(null); void library.remove(saved.id) } },
        { label: 'See shelf', run: () => { say(null); nav.home() } },
      ],
    })
  }
  const addByHand = async (d: Details, shelf: ShelfName) => {
    const saved = await add({ id: d.id, olKey: null, title: d.title, author: d.author, pages: d.pages, year: null, coverId: null }, shelf, d.photo)
    if (saved) nav.home()
  }
  const saveEdit = async (id: string, d: Details) => {
    library.change(id, { title: d.title, author: d.author, pages: d.pages }, true)
    if (d.photo && !(await library.setCover(id, d.photo))) return
    nav.back()
  }

  const showTip = place.at === 'shelf' && !message && !tipSeen && books.some((b) => b.id === added)
  return (
    <>
      {(place.at === 'add' || place.at === 'pick')
        ? <AddBook books={books} search={search} setSearch={setSearch} picked={picked} pick={(f) => setPicked({ ...f, id: crypto.randomUUID() })} picking={place.at === 'pick'} add={addFound} />
        : place.at === 'hand'
          ? <BookForm heading="Add by hand" backLabel="Back to search" back={nav.back}
              start={{ title: search.state === 'done' && !search.found.length ? search.text.trim() : '', author: '', pages: null, src: null }}
              actions={(submit, busy) => <AddButtons busy={busy} add={(shelf) => submit((d) => addByHand(d, shelf))} />} />
          : place.at === 'edit' && book
            ? <BookForm key={book.id} heading="Edit book details" backLabel="Back without saving" back={nav.back}
                start={{ title: book.title, author: book.author, pages: book.pages, src: coverOf(book) }}
                actions={(submit, busy) => <button type="button" className="big main" disabled={busy} onClick={() => submit((d) => saveEdit(book.id, d))}><Icon name="tick" />Save changes</button>} />
            : <Shelf name={name} books={books} loading={status === 'loading'} />}
      {place.at === 'book' && book && <BookSheet book={book} say={say} />}
      {place.at === 'hold' && book && <HoldMenu book={book} say={say} />}
      {message ? <Toast message={message} />
        : showTip && <Toast message={TIP} />}
    </>
  )
}
const TIP: Message = { tip: true, icon: 'hand', text: 'Hold a book to edit or delete it', actions: [{ label: 'Got it', run: () => library.seeTip() }] }

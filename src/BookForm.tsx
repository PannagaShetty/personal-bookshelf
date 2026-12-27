import { useEffect, useState, type ReactNode } from 'react'
import { shrink } from './pictures'
import { Cover, RoundButton, Wood } from './ui'

export interface Details { id: string; title: string; author: string; pages: number | null; photo: Blob | null }
interface Props {
  heading: string
  backLabel: string
  back: () => void
  start: { title: string; author: string; pages: number | null; src: string | null }
  actions: (submit: (then: (d: Details) => Promise<void>) => void, busy: boolean) => ReactNode
}

/** Shared by "Add by hand" and "Edit book details". */
export function BookForm({ heading, backLabel, back, start, actions }: Props) {
  const [id] = useState(() => crypto.randomUUID()) // the same on every retry, so a book is never added twice
  const [title, setTitle] = useState(start.title)
  const [author, setAuthor] = useState(start.author)
  const [pages, setPages] = useState(start.pages ? String(start.pages) : '')
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  const choose = async (file?: File) => {
    if (!file) return
    try {
      const blob = await shrink(file)
      setPhoto({ blob, url: URL.createObjectURL(blob) })
      setProblem(null)
    } catch { setProblem('That picture couldn’t be opened. Try another one.') }
  }
  const submit = async (then: (d: Details) => Promise<void>) => {
    if (busy) return
    if (!title.trim()) { setProblem('Give the book a title first.'); document.getElementById('title')?.focus(); return }
    setBusy(true)
    await then({ id, title: title.trim(), author: author.trim(), pages: Number(pages) || null, photo: photo?.blob ?? null })
    setBusy(false)
  }
  const src = photo?.url ?? start.src
  return (
    <main className="screen form">
      <header><RoundButton icon="back" label={backLabel} onClick={back} /><h1>{heading}</h1></header>
      <div className="stand">
        <Cover src={src} title={title || 'Book title'} author={author || 'Author'} />
        <label className="pill photo">{src ? 'Change cover' : 'Add a cover photo'}
          <input id="photo" type="file" accept="image/*" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>
      <Wood />
      <div className="fields">
        <div className="field"><label htmlFor="title">Title</label><input id="title" maxLength={300} autoComplete="off" value={title} onChange={(e) => { setTitle(e.target.value); setProblem(null) }} /></div>
        {problem && <p role="alert">{problem}</p>}
        <div className="two">
          <div className="field"><label htmlFor="author">Author</label><input id="author" maxLength={200} autoComplete="off" value={author} onChange={(e) => setAuthor(e.target.value)} /></div>
          <div className="field"><label htmlFor="pages">Total pages</label><input id="pages" inputMode="numeric" autoComplete="off" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, '').slice(0, 4))} /></div>
        </div>
        {actions((then) => void submit(then), busy)}
      </div>
    </main>
  )
}

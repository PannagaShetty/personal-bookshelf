import { useState, type ReactNode } from 'react'
import { MAX_NAME, MIN_PASSCODE, type Door as DoorState } from '../shared/books'
import { api, ApiError } from './api'
import { library } from './library'
import { Cover, Icon, Wood } from './ui'

function Door({ title, button, ready, enter, below, children }: { title: string; button: string; ready: boolean; enter: () => Promise<unknown>; below?: ReactNode; children: ReactNode }) {
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <main className="screen passcode">
      <div className="stand" aria-hidden="true">
        <Cover src={null} title="Reading" author="" height={150} /><Cover src={null} title="Wishlist" author="" height={176} /><Cover src={null} title="Read" author="" height={134} />
      </div>
      <Wood />
      <form onChange={() => setProblem(null)} onSubmit={async (e) => {
        e.preventDefault()
        if (!ready || busy) return
        setBusy(true)
        try { await enter(); await library.refresh() } catch (err) { setProblem((err as Error).message) }
        setBusy(false)
      }}>
        <h1>{title}</h1>
        {children}
        {problem && <p role="alert">{problem}</p>}
        <button type="submit" className="big main" disabled={busy}><Icon name="book" />{button}</button>
        {below}
      </form>
    </main>
  )
}

/** The first visit to an open shelf: the reader names it and chooses its passcode. */
export function Welcome({ back }: { back?: () => void }) {
  const [name, setName] = useState('')
  const [passcode, setPasscode] = useState('')
  const create = () => api.setup(name, passcode).catch((err: unknown) => {
    if (!(err instanceof ApiError && err.status === 409)) throw err // taken on another device meanwhile: go on to signing in
    back?.()
  })
  return (
    <Door title={name.trim() ? `${name.trim()}’s Bookshelf` : 'Welcome to your bookshelf'} button="Create my shelf" ready enter={create}
      below={back && <button type="button" className="plain" onClick={back}>I already have a shelf</button>}>
      <div className="field"><label htmlFor="name">Your name</label><input id="name" autoComplete="given-name" autoCapitalize="words" maxLength={MAX_NAME} required value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field">
        <label htmlFor="passcode">Choose a passcode</label>
        <input id="passcode" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} minLength={MIN_PASSCODE} maxLength={200} required aria-describedby="passcode-help" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        <p id="passcode-help">At least {MIN_PASSCODE} characters. Remember it: you’ll need it on any other phone or tablet.</p>
      </div>
    </Door>
  )
}

export function Passcode({ door }: { door: DoorState }) {
  const [name, setName] = useState('')
  const [passcode, setPasscode] = useState('')
  const [joining, setJoining] = useState(false)
  if (joining) return <Welcome back={() => setJoining(false)} />
  return (
    <Door title={import.meta.env.VITE_APP_NAME} button="Open my shelf" ready={!!passcode.trim() && (!door.askName || !!name.trim())} enter={() => api.login(name, passcode)}
      below={door.canJoin && <button type="button" className="plain" onClick={() => setJoining(true)}>Set up a new shelf</button>}>
      {door.askName && <div className="field"><label htmlFor="name">Your name</label><input id="name" autoComplete="username" autoCapitalize="words" maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} /></div>}
      <div className="field"><label htmlFor="passcode">Passcode</label><input id="passcode" type="password" autoComplete="current-password" autoCapitalize="none" value={passcode} onChange={(e) => setPasscode(e.target.value)} /></div>
    </Door>
  )
}

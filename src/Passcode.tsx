import { useState } from 'react'
import { api } from './api'
import { library } from './library'
import { Cover, Icon, Wood } from './ui'

export function Passcode() {
  const [passcode, setPasscode] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <main className="screen passcode">
      <div className="stand" aria-hidden="true">
        <Cover src={null} title="Reading" author="" height={150} /><Cover src={null} title="Wishlist" author="" height={176} /><Cover src={null} title="Read" author="" height={134} />
      </div>
      <Wood />
      <form onSubmit={async (e) => {
        e.preventDefault()
        if (!passcode.trim() || busy) return
        setBusy(true)
        try { await api.login(passcode); await library.refresh() } catch (err) { setProblem((err as Error).message) }
        setBusy(false)
      }}>
        <h1>{import.meta.env.VITE_APP_NAME}</h1>
        <div className="field"><label htmlFor="passcode">Passcode</label><input id="passcode" type="password" autoComplete="current-password" autoCapitalize="none" value={passcode} onChange={(e) => { setPasscode(e.target.value); setProblem(null) }} /></div>
        {problem && <p role="alert">{problem}</p>}
        <button type="submit" className="big main" disabled={busy}><Icon name="book" />Open my shelf</button>
      </form>
    </main>
  )
}

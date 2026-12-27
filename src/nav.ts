import { useSyncExternalStore } from 'react'

/** Screens live in the address (#add, #book-…), so the phone's Back button closes them. */
export type Place =
  | { at: 'shelf' | 'add' | 'pick' | 'hand' }
  | { at: 'book' | 'hold' | 'edit'; id: string }

function read(): Place {
  const hash = location.hash.slice(1)
  if (hash === 'add' || hash === 'pick' || hash === 'hand') return { at: hash }
  const [, at, id] = /^(book|hold|edit)-([0-9a-f-]{36})$/.exec(hash) ?? []
  return at && id ? { at: at as 'book', id } : { at: 'shelf' }
}

let place = read()
const listeners = new Set<() => void>()
const update = () => { place = read(); for (const fn of listeners) fn() }
addEventListener('popstate', update)

const depth = () => (history.state as { depth?: number } | null)?.depth ?? 0
const address = (p: Place) => (p.at === 'shelf' ? location.pathname : `#${p.at}${'id' in p ? `-${p.id}` : ''}`)

export const nav = {
  go(to: Place) { history.pushState({ depth: depth() + 1 }, '', address(to)); update() },
  swap(to: Place) { history.replaceState({ depth: depth() }, '', address(to)); update() },
  back() { if (depth() > 0) history.back(); else nav.swap({ at: 'shelf' }) },
  home() { if (depth() > 0) history.go(-depth()); else nav.swap({ at: 'shelf' }) },
}
export const usePlace = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => place)

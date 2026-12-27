import { useSyncExternalStore } from 'react'
import { applyPatch, type Book, type Door, type LibraryData, type NewBook, type Patch } from '../shared/books'
import { api, ApiError } from './api'
import { fetchCover } from './pictures'

const SAVED = 'bookshelf:library'
const SAVE_AFTER = 500
const CLOSED: Door = { isNew: false, askName: false, canJoin: false }

export interface View {
  /** 'new' is a shelf nobody has set up yet. */
  status: 'loading' | 'ready' | 'locked' | 'new'
  door: Door
  name: string
  books: Book[]
  tipSeen: boolean
}

/**
 * The shelf as the reader sees it: what the server last confirmed, plus changes still on their
 * way. Changes show at once; if one can't be saved it is dropped and the reader is told.
 */
class Library {
  private confirmed: Book[] = []
  private hidden = new Set<string>()
  private waiting = new Map<string, Patch>()
  private sending = new Map<string, Patch>()
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  private triedCovers = new Set<string>()
  private changes = 0
  private status: View['status'] = 'loading'
  private tipSeen = false
  private name = ''
  private door: Door = CLOSED
  private view: View = { status: 'loading', door: CLOSED, name: '', books: [], tipSeen: false }
  private listeners = new Set<() => void>()
  onProblem: (message: string) => void = () => {}

  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as LibraryData | null
      if (saved) {
        this.confirmed = saved.books
        this.tipSeen = saved.tipSeen
        this.name = saved.name ?? ''
        this.status = 'ready'
      }
    } catch { /* nothing usable saved */ }
    this.publish(false)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') for (const id of [...this.waiting.keys()]) void this.flush(id)
      else if (this.status !== 'locked' && this.status !== 'new') void this.refresh()
    })
  }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  current = () => this.view

  private publish(save = true) {
    const books = this.confirmed
      .filter((b) => !this.hidden.has(b.id))
      .map((b) => {
        const sent = this.sending.get(b.id), next = this.waiting.get(b.id)
        return sent || next ? applyPatch(sent ? applyPatch(b, sent) : b, next ?? {}) : b
      })
    this.view = { status: this.status, door: this.door, name: this.name, books, tipSeen: this.tipSeen }
    if (save && this.status === 'ready') {
      try { localStorage.setItem(SAVED, JSON.stringify({ name: this.name, books: this.confirmed, tipSeen: this.tipSeen })) } catch { /* storage full or off */ }
    }
    for (const fn of this.listeners) fn()
  }

  private put(book: Book) {
    this.changes++
    this.confirmed = [book, ...this.confirmed.filter((b) => b.id !== book.id)]
  }

  private failed(err: unknown) {
    if (err instanceof ApiError && err.status === 401) this.lock(err.door)
    else this.onProblem(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
  }

  private lock(door = this.door) {
    for (const t of this.timers.values()) clearTimeout(t)
    this.timers.clear()
    this.waiting.clear()
    this.confirmed = []
    this.door = door
    this.status = door.isNew ? 'new' : 'locked'
    this.name = ''
    this.tipSeen = false
    try { localStorage.removeItem(SAVED) } catch { /* storage off */ }
    this.publish(false)
  }

  async refresh(): Promise<void> {
    const before = this.changes
    try {
      const data = await api.library()
      if (before !== this.changes) return this.refresh() // something changed while we were asking
      this.confirmed = data.books
      this.name = data.name
      this.tipSeen = data.tipSeen || this.tipSeen
      this.status = 'ready'
      this.publish()
      void this.saveCovers()
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) this.lock(err.door)
      else if (this.status === 'loading') { this.failed(err); setTimeout(() => void this.refresh(), 5000) }
    }
  }

  /** Changes a book now and saves it shortly after, so dragging the slider saves once. */
  change(id: string, patch: Patch, soon = false) {
    this.waiting.set(id, { ...this.waiting.get(id), ...patch })
    this.changes++
    clearTimeout(this.timers.get(id))
    this.timers.set(id, setTimeout(() => void this.flush(id), soon ? 0 : SAVE_AFTER))
    this.publish(false)
  }

  private async flush(id: string): Promise<void> {
    clearTimeout(this.timers.get(id))
    const patch = this.waiting.get(id)
    if (!patch || this.sending.has(id)) return
    this.waiting.delete(id)
    this.sending.set(id, patch)
    try {
      const book = await api.patch(id, patch)
      this.sending.delete(id)
      this.changes++
      this.confirmed = this.confirmed.map((b) => (b.id === id ? book : b))
      this.publish()
      if (this.waiting.has(id)) void this.flush(id)
    } catch (err) {
      this.sending.delete(id)
      this.waiting.delete(id)
      this.changes++
      this.publish()
      this.failed(err)
    }
  }

  async add(book: NewBook): Promise<Book | null> {
    try {
      const saved = await api.add(book)
      this.put(saved)
      this.publish()
      void this.saveCovers()
      return saved
    } catch (err) {
      this.failed(err)
      if (err instanceof ApiError && err.status === 409) void this.refresh()
      return null
    }
  }

  async remove(id: string): Promise<boolean> {
    this.hidden.add(id)
    this.publish(false)
    try {
      await api.remove(id)
      this.changes++
      this.confirmed = this.confirmed.filter((b) => b.id !== id)
      return true
    } catch (err) {
      this.failed(err)
      return false
    } finally {
      this.hidden.delete(id)
      this.publish()
    }
  }

  async restore(id: string) {
    try { this.put(await api.restore(id)); this.publish() } catch (err) { this.failed(err) }
  }

  async setCover(id: string, picture: Blob): Promise<boolean> {
    try { this.put(await api.setCover(id, picture)); this.publish(); return true } catch (err) { this.failed(err); return false }
  }

  /** Keeps our own copy of each Open Library cover, so the shelf works offline and stays fast. */
  private async saveCovers() {
    for (const { id, coverId } of this.confirmed.filter((b) => b.coverId && !b.cover)) {
      if (this.triedCovers.has(id)) continue
      this.triedCovers.add(id)
      try {
        const picture = await fetchCover(coverId!)
        if (this.confirmed.find((b) => b.id === id)?.cover) continue // the reader added a photo meanwhile
        const book = picture ? await api.setCover(id, picture, true) : await api.patch(id, { coverId: null })
        if (!this.confirmed.some((b) => b.id === id)) continue
        this.changes++
        this.confirmed = this.confirmed.map((b) => (b.id === id ? book : b))
        this.publish()
      } catch { /* the Open Library picture still shows; we try again next time */ }
    }
  }

  seeTip() {
    if (this.tipSeen) return
    this.tipSeen = true
    this.changes++
    this.publish()
    api.tipSeen().catch(() => {})
  }
}

export const library = new Library()
export const useLibrary = () => useSyncExternalStore(library.subscribe, library.current)

import type { Book, Door, Found, LibraryData, NewBook, Patch } from '../shared/books'

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly door?: Door) { super(message) }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      keepalive: method !== 'GET' && !(body instanceof Blob), // finishes even if the app is closed straight after
      headers: body && !(body instanceof Blob) ? { 'content-type': 'application/json' } : undefined,
      body: body instanceof Blob ? body : body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('You’re offline. Try again when you’re connected.', 0)
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string; door?: Door }) | null
  if (!res.ok || !data) throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', res.status, data?.door)
  return data
}

const id = encodeURIComponent
export const api = {
  setup: (name: string, passcode: string) => call('POST', '/setup', { name, passcode }),
  login: (name: string, passcode: string) => call('POST', '/login', { name, passcode }),
  /** Books anyone here has added before. */
  known: (text: string) => call<Found[]>('GET', `/known?${new URLSearchParams({ q: text })}`),
  library: () => call<LibraryData>('GET', '/library'),
  add: (book: NewBook) => call<Book>('POST', '/books', book),
  patch: (book: string, patch: Patch) => call<Book>('PATCH', `/books/${id(book)}`, patch),
  remove: (book: string) => call('DELETE', `/books/${id(book)}`),
  restore: (book: string) => call<Book>('POST', `/books/${id(book)}/restore`),
  /** `auto` covers never replace one that's already there, such as the reader's own photo. */
  setCover: (book: string, picture: Blob, auto = false) => call<Book>('PUT', `/books/${id(book)}/cover${auto ? '?auto=1' : ''}`, picture),
  tipSeen: () => call('POST', '/tip'),
}

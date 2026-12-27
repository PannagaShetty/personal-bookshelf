import type { Book, LibraryData, NewBook, Patch } from '../shared/books'

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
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
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || !data) throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', res.status)
  return data
}

const id = encodeURIComponent
export const api = {
  login: (passcode: string) => call('POST', '/login', { passcode }),
  library: () => call<LibraryData>('GET', '/library'),
  add: (book: NewBook) => call<Book>('POST', '/books', book),
  patch: (book: string, patch: Patch) => call<Book>('PATCH', `/books/${id(book)}`, patch),
  remove: (book: string) => call('DELETE', `/books/${id(book)}`),
  restore: (book: string) => call<Book>('POST', `/books/${id(book)}/restore`),
  /** `auto` covers never replace one that's already there, such as the reader's own photo. */
  setCover: (book: string, picture: Blob, auto = false) => call<Book>('PUT', `/books/${id(book)}/cover${auto ? '?auto=1' : ''}`, picture),
  tipSeen: () => call('POST', '/tip'),
}

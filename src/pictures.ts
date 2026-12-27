import type { Book } from '../shared/books'

export const openLibraryCover = (coverId: number, size: 'M' | 'L' = 'L') => `https://covers.openlibrary.org/b/id/${coverId}-${size}.jpg?default=false`

export function coverOf(b: Pick<Book, 'coverId'> & { cover?: string | null }, size: 'M' | 'L' = 'L'): string | null {
  if (b.cover) return `/api/pictures/${b.cover}`
  return b.coverId ? openLibraryCover(b.coverId, size) : null
}

/** Open Library sometimes serves a wide logo or a blank dot in place of a cover. */
export const looksLikeCover = (width: number, height: number) => width >= 40 && height >= 40 && width <= height * 1.2

/** The picture, or null when Open Library has no real cover. Throws if it can't be reached. */
export async function fetchCover(coverId: number): Promise<Blob | null> {
  const res = await fetch(openLibraryCover(coverId))
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Cover: ${res.status}`)
  const blob = await res.blob()
  const size = await createImageBitmap(blob).catch(() => null)
  if (!size || !looksLikeCover(size.width, size.height)) return null
  return blob.size > 400_000 ? shrink(blob) : blob
}

/** Makes a phone photo small enough to store, about 100 KB. */
export async function shrink(picture: Blob): Promise<Blob> {
  const url = URL.createObjectURL(picture)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, 640 / img.naturalWidth, 960 / img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const pen = canvas.getContext('2d')!
    pen.fillStyle = '#fff'
    pen.fillRect(0, 0, canvas.width, canvas.height)
    pen.drawImage(img, 0, 0, canvas.width, canvas.height)
    return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), 'image/jpeg', 0.82))
  } finally {
    URL.revokeObjectURL(url)
  }
}

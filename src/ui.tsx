import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { looksLikeCover } from './pictures'

const PATHS = {
  plus: 'M10 4v12M4 10h12', minus: 'M4 10h12', back: 'M12.5 4l-6 6 6 6', cross: 'M5 5l10 10M15 5L5 15',
  tick: 'M4.500 10.500l4 4 7-8.500', lens: 'M14.500 9a5.500 5.500 0 1 1-11 0 5.500 5.500 0 0 1 11 0zM13.200 13.200L17 17',
  heart: 'M10 16.500S3 12.400 3 7.600A3.700 3.700 0 0 1 10 6a3.700 3.700 0 0 1 7 1.600c0 4.800-7 8.900-7 8.900z',
  book: 'M10 5.500C8 4 5 3.800 2.500 4.200v11C5 14.800 8 15 10 16.500c2-1.500 5-1.700 7.500-1.300v-11C15 3.800 12 4 10 5.500zM10 5.500v11',
  pause: 'M7 4.500v11M13 4.500v11', play: 'M6.500 4v12l9-6z', again: 'M15.800 8a6.200 6.200 0 1 0 .4 3.500M16.500 4v4.300h-4.300',
  pencil: 'M4 16l.8-3.600L13 4.200 15.800 7l-8.200 8.200z', bin: 'M3.500 5.500h13M8 5.500v-2h4v2M5.500 5.500l.7 11h7.600l.7-11M8.500 9v4.500M11.500 9v4.500',
  hand: 'M7.500 11.800V4.300a1.400 1.400 0 0 1 2.800 0V9l4.200.9a2 2 0 0 1 1.500 2.300l-.7 3.300a2.500 2.500 0 0 1-2.400 2H9.800a3 3 0 0 1-2.300-1.100L4 12.300a1.300 1.300 0 0 1 1.900-1.800z',
}
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" aria-hidden="true" viewBox="0 0 20 20"><path d={PATHS[name]} /></svg>
)

export const RoundButton = ({ icon, label, onClick, tone = '' }: { icon: keyof typeof PATHS; label: string; onClick: () => void; tone?: string }) => (
  <button type="button" className={`round ${tone}`} aria-label={label} onClick={onClick}><Icon name={icon} /></button>
)

export const Wood = () => <div className="wood" aria-hidden="true" />

const CLOTH = ['#8C2F22', '#2C5A5E', '#6A2C49', '#7A4A12']
/** The real cover, or a cloth-bound one with the title when there isn't a usable picture. */
export function Cover({ src, title, author, height, className = '', lazy = false }: { src: string | null; title: string; author: string; height?: number; className?: string; lazy?: boolean }) {
  const [bad, setBad] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const size = height ? ({ '--h': `${height}px` } as CSSProperties) : undefined
  if (src && bad !== src) {
    return (
      <img
        className={`cover ${loaded === src ? '' : 'loading'} ${className}`} style={size} src={src} alt={`Cover of ${title}`} draggable={false}
        loading={lazy ? 'lazy' : undefined} onError={() => setBad(src)}
        onLoad={(e) => {
          const { naturalWidth: w, naturalHeight: h } = e.currentTarget
          if (src.startsWith('https:') && !looksLikeCover(w, h)) setBad(src)
          else setLoaded(src)
        }}
      />
    )
  }
  const n = [...(title + author)].reduce((sum, ch) => sum + ch.codePointAt(0)!, 0)
  return (
    <span className={`cover cloth ${className}`} style={{ ...size, '--cloth': CLOTH[n % CLOTH.length] } as CSSProperties} role="img" aria-label={`Cover of ${title}`}>
      <b>{title}</b><small>{author}</small>
    </span>
  )
}

/** A bottom sheet on phones, a centred card on tablets. Esc, Back and tapping outside close it. */
export function Sheet({ label, onClose, className = 'sheet', children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  const openedAt = useRef(0)
  useEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    openedAt.current = Date.now()
    el.focus() // the sheet itself, so Enter can't press Delete by accident
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref} className={className} aria-label={label} tabIndex={-1}
      onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose() } }}
      onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget && Date.now() - openedAt.current > 400 }}
      onClick={(e) => { if (e.target === e.currentTarget && pressedOutside.current) onClose() }}
    >
      <div className="inside">{children}</div>
    </dialog>
  )
}

export interface Message {
  text: string
  icon?: keyof typeof PATHS
  tip?: boolean
  actions?: { label: string; quiet?: boolean; run: () => void }[]
}
export function Toast({ message }: { message: Message }) {
  const ref = useRef<HTMLDivElement>(null)
  // A popover sits above open sheets, so problems are never hidden behind one.
  useEffect(() => { const el = ref.current; el?.showPopover?.(); return () => { if (el?.isConnected) el.hidePopover?.() } }, [message])
  return (
    <div ref={ref} popover="manual" role="status" className={message.tip ? 'toast tip' : 'toast'}>
      {message.icon && <Icon name={message.icon} />}
      <span>{message.text}</span>
      {message.actions?.map((a) => <button key={a.label} type="button" className={a.quiet ? 'quiet' : ''} onClick={a.run}>{a.label}</button>)}
    </div>
  )
}

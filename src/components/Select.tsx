import { Children, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * In-app replacement for <select> (Android's own picker looks out of place).
 * Same use as <select>: <Select value onChange={(e) => e.target.value} className><option value>…</option></Select>.
 * Phone: a sheet from the bottom with big rows. Mouse / wide screens: a dropdown under the field.
 */
type OptionProps = { value?: string | number; children?: ReactNode; disabled?: boolean }
type Props = {
  value: string | number
  onChange: (e: { target: { value: string } }) => void
  children: ReactNode
  className?: string
  disabled?: boolean
  'aria-label'?: string
}

export default function Select({ value, onChange, children, className = '', disabled, 'aria-label': label }: Props) {
  const options = Children.toArray(children)
    .filter((c): c is ReactElement<OptionProps> => isValidElement(c))
    .map((c) => ({ value: String(c.props.value ?? ''), label: c.props.children, disabled: c.props.disabled }))
  const current = options.find((o) => o.value === String(value)) ?? options[0]
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const open = anchor !== null
  const btn = useRef<HTMLButtonElement>(null)
  const close = () => setAnchor(null)

  const pick = (v: string) => {
    close()
    btn.current?.focus()
    if (v !== String(value)) onChange({ target: { value: v } })
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={(e) => setAnchor(open ? null : e.currentTarget)}
        className={`flex items-center justify-between gap-2 text-left disabled:opacity-60 ${className.replace(/(^|\s)block(?=\s|$)/g, ' ')}`}
      >
        <span className="min-w-0 truncate">{current?.label}</span>
        <span aria-hidden className={`shrink-0 text-[0.7em] opacity-60 transition-transform ${open ? 'rotate-180' : ''}`}>▼</span>
      </button>
      {anchor && createPortal(<Picker anchor={anchor} title={label} options={options} value={String(value)} onPick={pick} onClose={close} />, document.body)}
    </>
  )
}

function Picker({ anchor, title, options, value, onPick, onClose }: {
  anchor: HTMLElement
  title?: string
  options: { value: string; label: ReactNode; disabled?: boolean }[]
  value: string
  onPick: (v: string) => void
  onClose: () => void
}) {
  const sheet = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 640
  // Sheet title: the aria-label, or else the caption of the <label> the field sits in.
  const caption = title ?? Array.from(anchor.closest('label')?.childNodes ?? []).find((n) => n.nodeType === Node.TEXT_NODE || (n instanceof HTMLElement && n.tagName === 'SPAN'))?.textContent ?? undefined
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)))
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; maxHeight: number } | null>(null)
  const list = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (sheet) return
    const r = anchor.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - 8
    const above = r.top - 8
    const width = Math.max(r.width, 180)
    const left = Math.min(r.left, window.innerWidth - width - 8)
    setPos(below >= 220 || below >= above
      ? { left, top: r.bottom + 4, width, maxHeight: Math.min(320, below) }
      : { left, bottom: window.innerHeight - r.top + 4, width, maxHeight: Math.min(320, above) })
  }, [anchor, sheet])

  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setActive((i) => Math.min(options.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const o = options[active]
        if (o && !o.disabled) onPick(o.value)
      }
    }
    // the dropdown follows nothing: close it when the page scrolls or resizes
    const close = (e: Event) => !list.current?.contains(e.target as Node) && onClose()
    document.addEventListener('keydown', onKey)
    if (!sheet) {
      window.addEventListener('scroll', close, true)
      window.addEventListener('resize', onClose)
    }
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', onClose)
    }
  }, [options, active, onPick, onClose, sheet])

  const rows = options.map((o, i) => {
    const sel = o.value === value
    return (
      <button
        key={o.value + i}
        type="button"
        role="option"
        aria-selected={sel}
        disabled={o.disabled}
        onMouseEnter={() => setActive(i)}
        onClick={() => onPick(o.value)}
        className={`flex w-full items-center gap-3 rounded-xl text-left transition disabled:opacity-40 ${sheet ? 'min-h-12 px-4 py-3 text-base' : 'px-3 py-2 text-sm'} ${
          sel ? 'bg-brand font-semibold text-white' : i === active && !sheet ? 'bg-neutral-100' : 'text-neutral-900 active:bg-neutral-100'
        }`}
      >
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{o.label}</span>
        {sel && <span aria-hidden>✓</span>}
      </button>
    )
  })

  if (sheet) {
    return (
      <div className="fixed inset-0 z-[60] flex items-end bg-black/50 backdrop-blur-[2px] print:hidden" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div role="listbox" className="max-h-[75vh] w-full animate-[dlg-in_.15s_ease-out] overflow-hidden rounded-t-3xl bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl">
          <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-neutral-200" />
          {caption && <p className="px-5 pt-3 text-sm font-semibold text-neutral-500">{caption}</p>}
          <div ref={list} className="max-h-[calc(75vh-4rem)] space-y-1 overflow-y-auto p-3">{rows}</div>
        </div>
      </div>
    )
  }
  return (
    <div className="fixed inset-0 z-[60] print:hidden" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {pos && (
        <div
          ref={list}
          role="listbox"
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.width, maxHeight: pos.maxHeight }}
          className="absolute animate-[dlg-in_.12s_ease-out] space-y-0.5 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1 shadow-xl"
        >
          {rows}
        </div>
      )}
    </div>
  )
}

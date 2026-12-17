import { useEffect, useState } from 'react'

const typing = (el: Element | null) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'date', 'file'].includes(el.type))

/**
 * True while the on-screen keyboard is (very likely) open on a phone or tablet: a text field has focus
 * on a touch screen, or the visible area shrank a lot. Always false with a mouse (desktop).
 */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    const vv = window.visualViewport
    const check = () => {
      const shrunk = vv ? window.innerHeight - vv.height > 150 : false
      setOpen(typing(document.activeElement) || shrunk)
    }
    // focusout fires before the next field gets focus: look again a moment later
    const later = () => setTimeout(check, 50)
    document.addEventListener('focusin', check)
    document.addEventListener('focusout', later)
    vv?.addEventListener('resize', check)
    return () => {
      document.removeEventListener('focusin', check)
      document.removeEventListener('focusout', later)
      vv?.removeEventListener('resize', check)
    }
  }, [])
  return open
}

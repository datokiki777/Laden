import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { closeDialog, useDialog, type DialogRequest } from '../lib/dialog'

/** Renders the one open confirm/prompt dialog. Phone: sheet at the bottom with big buttons. Wide screens: centered box. */
export default function DialogHost() {
  const req = useDialog()
  if (!req) return null
  return <Dialog key={`${req.kind}:${req.message}`} req={req} />
}

function Dialog({ req }: { req: DialogRequest }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(req.defaultValue ?? '')
  const inputRef = useRef<HTMLInputElement>(null)
  const okRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (req.kind === 'prompt') inputRef.current?.select()
    else okRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDialog(null)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [req.kind])

  const ok = () => closeDialog(req.kind === 'prompt' ? value : '')
  const okClass = req.danger ? 'btn bg-red-600 text-white hover:bg-red-700' : 'btn btn-primary'

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
      onMouseDown={(e) => e.target === e.currentTarget && closeDialog(null)}
    >
      <form
        role="alertdialog"
        aria-modal="true"
        onSubmit={(e) => {
          e.preventDefault()
          ok()
        }}
        className="w-full rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl animate-[dlg-in_.15s_ease-out] sm:max-w-md sm:rounded-2xl sm:pb-5"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-neutral-200 sm:hidden" />
        {req.title && <h2 className="mb-1 text-lg font-bold">{req.title}</h2>}
        <p className="whitespace-pre-line text-base text-neutral-800 [overflow-wrap:anywhere]">{req.message}</p>
        {req.kind === 'prompt' && (
          <input
            ref={inputRef}
            type={req.inputType ?? 'text'}
            inputMode={req.inputMode}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="mt-3 h-12 w-full rounded-xl border border-neutral-300 px-3 text-lg"
          />
        )}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button type="button" onClick={() => closeDialog(null)} className="btn btn-secondary h-12 text-base sm:h-10 sm:px-5">
            {t('dialog.cancel')}
          </button>
          <button ref={okRef} type="submit" className={`${okClass} h-12 text-base font-semibold sm:h-10 sm:px-5`}>
            {req.confirmLabel ?? t('dialog.ok')}
          </button>
        </div>
      </form>
    </div>
  )
}

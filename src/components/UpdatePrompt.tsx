import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useTranslation } from 'react-i18next'
import { hasUnsaved } from '../lib/unsaved'

// One cheap check per opening: a few seconds after start (so startup stays fast) and when the app
// comes back to the foreground, at most once every 15 minutes. No polling while the app is open.
const FIRST_CHECK_DELAY = 5_000
const MIN_GAP = 15 * 60_000
const REMIND_AFTER = 30 * 60_000 // "later" hides the prompt for 30 minutes (or until the app is opened again)

export default function UpdatePrompt() {
  const { t } = useTranslation()
  const [snoozedUntil, setSnoozedUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [warn, setWarn] = useState(false)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return
      let last = 0
      const check = () => {
        if (Date.now() - last < MIN_GAP || !navigator.onLine) return
        last = Date.now()
        void reg.update()
      }
      setTimeout(check, FIRST_CHECK_DELAY)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    const onVisible = () => document.visibilityState === 'visible' && setNow(Date.now())
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!needRefresh || now < snoozedUntil) return null

  const update = () => {
    if (hasUnsaved() && !warn) return setWarn(true)
    void updateServiceWorker(true)
  }

  return (
    <div className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-md rounded-2xl bg-brand p-4 text-white shadow-2xl print:hidden">
      <p className="font-semibold">🔄 {t('update.available')}</p>
      {warn && <p className="mt-1 text-sm text-amber-300">{t('update.unsaved')}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={update} className="flex-1 rounded-lg bg-accent py-2 font-semibold text-neutral-900">
          {warn ? t('update.anyway') : t('update.now')}
        </button>
        <button onClick={() => { setWarn(false); setSnoozedUntil(Date.now() + REMIND_AFTER) }} className="flex-1 rounded-lg bg-white/15 py-2">
          {t('update.later')}
        </button>
      </div>
    </div>
  )
}

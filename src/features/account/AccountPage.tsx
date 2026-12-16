import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { db } from '../../lib/db'
import { MIN_SECRET, toAuthPassword } from '../../lib/password'

/** Staff change their own password (vans get a new PIN from the admin). */
export default function AccountPage() {
  const { t } = useTranslation()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const field = 'w-full rounded-lg border border-neutral-300 px-3 py-3'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.length < MIN_SECRET) return setMsg({ ok: false, text: t('admin.staff.passwordHint') })
    if (pw !== pw2) return setMsg({ ok: false, text: t('account.mismatch') })
    const { error } = await db().auth.updateUser({ password: toAuthPassword(pw) })
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: t('order.savedOk') })
    if (!error) { setPw(''); setPw2('') }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="mx-auto max-w-sm space-y-3 rounded-xl bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold">{t('account.changePassword')}</h1>
      <input type="password" autoComplete="new-password" className={field} placeholder={t('admin.staff.passwordHint')} value={pw} onChange={(e) => setPw(e.target.value)} />
      <input type="password" autoComplete="new-password" className={field} placeholder={t('account.repeat')} value={pw2} onChange={(e) => setPw2(e.target.value)} />
      {msg && <p className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-700'}`}>{msg.text}</p>}
      <button className="w-full rounded-lg bg-brand py-3 font-semibold text-white">{t('order.save')}</button>
    </form>
  )
}

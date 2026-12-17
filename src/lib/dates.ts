export const todayIso = () => new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD in local time

export const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('sv-SE')
}

// Dates are always day/month/year and times 24-hour, in every language (no US order).
const pad = (n: number) => String(n).padStart(2, '0')
const dmy = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** "Do, 17/12/2026": short weekday in the UI language, then day/month/year. */
export const formatDate = (iso: string, lang: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return `${d.toLocaleDateString(lang, { weekday: 'short' })}, ${dmy(d)}`
}

/** "17/12 14:05" */
export const formatDateTime = (ts: string, _lang?: string) => {
  const d = new Date(ts)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm(d)}`
}

/** "17/12/2026" from YYYY-MM-DD, and "17/12/2026 14:05" from a timestamp (Excel, files). */
export const formatDay = (iso: string) => dmy(new Date(`${iso}T12:00:00`))
export const formatStamp = (ts: string) => {
  const d = new Date(ts)
  return `${dmy(d)} ${hm(d)}`
}

/** "17-12-2026": day/month/year for file names (no slashes allowed there). */
export const fileDay = (iso: string) => formatDay(iso).replaceAll('/', '-')

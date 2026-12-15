// Worker names are remembered on the device and copied onto each order.
const KEY = 'laden.workers'

export function loadWorkers(): [string, string] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
    return [v[0] ?? '', v[1] ?? '']
  } catch {
    return ['', '']
  }
}

export const saveWorkers = (w1: string, w2: string) => localStorage.setItem(KEY, JSON.stringify([w1.trim(), w2.trim()]))

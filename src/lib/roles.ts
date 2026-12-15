import type { AppRole } from './types'

export const homeFor = (role: AppRole) => (role === 'van' ? '/van' : '/orders')

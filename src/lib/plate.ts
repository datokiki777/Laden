// Van accounts are Supabase Auth users: email = <plate without spaces/dashes>@van.laden.app, password = 6-digit PIN.
export const VAN_EMAIL_DOMAIN = 'van.laden.app'

export const normalizePlate = (plate: string) => plate.toLowerCase().replace(/[^a-z0-9äöü]/g, '')

export const vanEmail = (plate: string) => `${normalizePlate(plate)}@${VAN_EMAIL_DOMAIN}`

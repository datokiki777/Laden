// Supabase Auth needs at least 6 characters, but the admin wants 4-digit PINs and short passwords.
// What people type is wrapped before it reaches Auth; the admin-users function does the same.
// Keep PREFIX in sync with supabase/functions/admin-users/index.ts.
const PREFIX = 'laden:'

export const toAuthPassword = (typed: string) => `${PREFIX}${typed}`

export const MIN_SECRET = 4

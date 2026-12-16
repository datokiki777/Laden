// Supabase Edge Function "admin-users": account management that needs the service role.
// Only callers whose profile role is 'admin' may use it.
// Deploy: Supabase Dashboard > Edge Functions > Deploy a new function > name "admin-users", paste this file.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const VAN_DOMAIN = 'van.laden.app'
// Same wrapping as src/lib/password.ts: lets admins use 4-digit PINs although Auth needs 6+ characters.
const wrap = (secret: string) => `laden:${secret}`
const okPin = (pin: string) => /^\d{4,8}$/.test(pin)
const okPassword = (pw: string) => pw.length >= 4
const normalizePlate = (p: string) => p.toLowerCase().replace(/[^a-z0-9äöü]/g, '')
const cleanPlate = (p: string) => p.trim().toUpperCase().replace(/\s+/g, ' ')

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

    // Who is calling?
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: caller } = await service.auth.getUser(token)
    if (!caller.user) return json({ error: 'not signed in' }, 401)
    const { data: me } = await service.from('profiles').select('role').eq('id', caller.user.id).single()
    if (me?.role !== 'admin') return json({ error: 'admin only' }, 403)

    const body = await req.json()
    const fail = (msg: string) => json({ error: msg }, 400)

    switch (body.action) {
      case 'list': {
        const { data, error } = await service.auth.admin.listUsers({ perPage: 1000 })
        if (error) return fail(error.message)
        return json({ users: data.users.map((u) => ({ id: u.id, email: u.email, last_sign_in_at: u.last_sign_in_at })) })
      }

      case 'create_van': {
        const plate = cleanPlate(String(body.plate ?? ''))
        const pin = String(body.pin ?? '')
        if (!plate) return fail('plate missing')
        if (!okPin(pin)) return fail('PIN: 4-8 digits')
        const { data: van, error: vErr } = await service.from('vans')
          .upsert({ plate, group_id: body.group_id || null, active: true }, { onConflict: 'plate' })
          .select('id').single()
        if (vErr) return fail(vErr.message)
        const email = `${normalizePlate(plate)}@${VAN_DOMAIN}`
        const { data: created, error } = await service.auth.admin.createUser({ email, password: wrap(pin), email_confirm: true })
        if (error) return fail(error.message)
        await service.from('profiles').upsert({ id: created.user.id, role: 'van', van_id: van.id, display_name: plate })
        return json({ van_id: van.id, user_id: created.user.id })
      }

      case 'set_pin': {
        const pin = String(body.pin ?? '')
        if (!okPin(pin)) return fail('PIN: 4-8 digits')
        const { data: p } = await service.from('profiles').select('id').eq('van_id', body.van_id).single()
        if (!p) return fail('no login for this van')
        const { error } = await service.auth.admin.updateUserById(p.id, { password: wrap(pin) })
        return error ? fail(error.message) : json({ ok: true })
      }

      case 'create_staff': {
        const email = String(body.email ?? '').trim().toLowerCase()
        const password = String(body.password ?? '')
        if (!email.includes('@')) return fail('email missing')
        if (!okPassword(password)) return fail('password: at least 4 characters')
        if (!['leader', 'warehouse', 'admin'].includes(body.role)) return fail('bad role')
        const { data: created, error } = await service.auth.admin.createUser({ email, password: wrap(password), email_confirm: true })
        if (error) return fail(error.message)
        await service.from('profiles').upsert({
          id: created.user.id, role: body.role, display_name: body.name || email, group_id: body.group_id || null,
        })
        if (body.role === 'leader' && body.group_id) await service.from('groups').update({ leader_id: created.user.id }).eq('id', body.group_id)
        return json({ user_id: created.user.id })
      }

      case 'update_staff': {
        if (!['leader', 'warehouse', 'admin'].includes(body.role)) return fail('bad role')
        if (body.user_id === caller.user.id && body.role !== 'admin') return fail('you cannot remove your own admin role')
        const { error } = await service.from('profiles')
          .update({ role: body.role, display_name: body.name, group_id: body.group_id || null })
          .eq('id', body.user_id)
        if (error) return fail(error.message)
        if (body.role === 'leader' && body.group_id) await service.from('groups').update({ leader_id: body.user_id }).eq('id', body.group_id)
        return json({ ok: true })
      }

      case 'set_password': {
        const password = String(body.password ?? '')
        if (!okPassword(password)) return fail('password: at least 4 characters')
        const { error } = await service.auth.admin.updateUserById(body.user_id, { password: wrap(password) })
        return error ? fail(error.message) : json({ ok: true })
      }

      case 'delete_user': {
        if (body.user_id === caller.user.id) return fail('you cannot delete yourself')
        const { error } = await service.auth.admin.deleteUser(body.user_id)
        return error ? fail(error.message) : json({ ok: true })
      }

      default:
        return fail('unknown action')
    }
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})

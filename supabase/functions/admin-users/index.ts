// Supabase Edge Function "admin-users": account management that needs the service role.
// Admins may use every action. Group leaders may add their own vans, set their PINs and delete them.
// Every leader has one hidden group (made by the database), and a van belongs to a leader through it.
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
    const { data: me } = await service.from('profiles').select('role, group_id').eq('id', caller.user.id).single()
    const body = await req.json()
    const fail = (msg: string) => json({ error: msg }, 400)
    const isAdmin = me?.role === 'admin'
    const LEADER_ACTIONS = ['create_van', 'set_pin', 'delete_van']
    if (!isAdmin && !(me?.role === 'leader' && LEADER_ACTIONS.includes(body.action))) return json({ error: 'not allowed' }, 403)

    // Groups a leader may manage: the ones they lead, plus the group on their profile.
    let myGroups: string[] = []
    if (!isAdmin) {
      const { data: led } = await service.from('groups').select('id').eq('leader_id', caller.user.id)
      myGroups = [...(led ?? []).map((g) => g.id as string), ...(me?.group_id ? [me.group_id as string] : [])]
    }
    const mayUseGroup = (groupId: string | null | undefined) => isAdmin || (!!groupId && myGroups.includes(groupId))
    const mayUseVan = async (vanId: string) => {
      if (isAdmin) return true
      const { data: v } = await service.from('vans').select('group_id').eq('id', vanId).single()
      return mayUseGroup(v?.group_id)
    }

    // Guards: a leader with vans keeps the role until the vans have another leader; there is always one admin.
    const leaderVanCount = async (userId: string) => {
      const { data: gs } = await service.from('groups').select('id').eq('leader_id', userId)
      const ids = (gs ?? []).map((g) => g.id)
      if (!ids.length) return 0
      const { count } = await service.from('vans').select('id', { count: 'exact', head: true }).in('group_id', ids)
      return count ?? 0
    }
    const adminCount = async () => {
      const { count } = await service.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin')
      return count ?? 0
    }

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
        // a leader's new van is always their own
        if (!isAdmin) body.group_id = myGroups[0]
        if (!mayUseGroup(body.group_id)) return fail('no leader group')
        if (!isAdmin) {
          const { data: existing } = await service.from('vans').select('group_id').eq('plate', plate).maybeSingle()
          if (existing && !mayUseGroup(existing.group_id)) return fail('this plate belongs to another group')
        }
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
        if (!(await mayUseVan(body.van_id))) return fail('not your van')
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
          id: created.user.id, role: body.role, display_name: body.name || email,
        })
        return json({ user_id: created.user.id })
      }

      case 'update_staff': {
        if (!['leader', 'warehouse', 'admin'].includes(body.role)) return fail('bad role')
        if (body.user_id === caller.user.id && body.role !== 'admin') return fail('you cannot remove your own admin role')
        const { data: target } = await service.from('profiles').select('role').eq('id', body.user_id).single()
        if (target?.role === 'leader' && body.role !== 'leader' && (await leaderVanCount(body.user_id)) > 0)
          return fail('leader_has_vans: move this leader\'s vans to another leader first')
        if (target?.role === 'admin' && body.role !== 'admin' && (await adminCount()) <= 1) return fail('last_admin')
        const { error } = await service.from('profiles')
          .update({ role: body.role, display_name: body.name })
          .eq('id', body.user_id)
        if (error) return fail(error.message)
        return json({ ok: true })
      }

      case 'set_password': {
        const password = String(body.password ?? '')
        if (!okPassword(password)) return fail('password: at least 4 characters')
        const { error } = await service.auth.admin.updateUserById(body.user_id, { password: wrap(password) })
        return error ? fail(error.message) : json({ ok: true })
      }

      case 'delete_van': {
        // Removes the van, its login and (by cascade) its lists.
        if (!(await mayUseVan(body.van_id))) return fail('not your van')
        const { data: users } = await service.from('profiles').select('id').eq('van_id', body.van_id)
        for (const u of users ?? []) {
          const { error } = await service.auth.admin.deleteUser(u.id)
          if (error) return fail(error.message)
        }
        const { error } = await service.from('vans').delete().eq('id', body.van_id)
        return error ? fail(error.message) : json({ ok: true })
      }

      case 'delete_user': {
        if (body.user_id === caller.user.id) return fail('you cannot delete yourself')
        const { data: target } = await service.from('profiles').select('role').eq('id', body.user_id).single()
        if (target?.role === 'leader' && (await leaderVanCount(body.user_id)) > 0)
          return fail('leader_has_vans: move this leader\'s vans to another leader first')
        if (target?.role === 'admin' && (await adminCount()) <= 1) return fail('last_admin')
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

-- Admin helpers to run from the Supabase SQL editor (as postgres) until the in-app admin screens exist.
-- Not callable from the app: execute is revoked from anon/authenticated.

-- Link a van login to a vehicle.
-- First create the Auth user in Authentication > Users: email = plate without spaces/dashes, lowercase,
-- + '@van.laden.app' (e.g. "B-AB 1234" -> bab1234@van.laden.app), password = 6-digit PIN, Auto Confirm on.
create function public.admin_link_van(p_plate text, p_group text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(regexp_replace(p_plate, '[^a-zA-Z0-9äöüÄÖÜ]', '', 'g')) || '@van.laden.app';
  v_user uuid;
  v_group uuid;
  v_van uuid;
begin
  select id into v_user from auth.users where email = v_email;
  if v_user is null then raise exception 'No auth user % - create it first in Authentication > Users', v_email; end if;
  if p_group is not null then
    insert into groups (name) values (p_group) on conflict (name) do nothing;
    select id into v_group from groups where name = p_group;
  end if;
  insert into vans (plate, group_id) values (upper(trim(p_plate)), v_group)
    on conflict (plate) do update set group_id = coalesce(excluded.group_id, vans.group_id), active = true
    returning id into v_van;
  insert into profiles (id) values (v_user) on conflict (id) do nothing;
  update profiles set role = 'van', van_id = v_van, display_name = upper(trim(p_plate)) where id = v_user;
  return v_van;
end $$;

-- Give a staff login its role. For a leader, p_group is the group they lead (created if missing).
create function public.admin_set_staff(p_email text, p_role public.app_role, p_name text default null, p_group text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_group uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(p_email);
  if v_user is null then raise exception 'No auth user %', p_email; end if;
  if p_group is not null then
    insert into groups (name) values (p_group) on conflict (name) do nothing;
    select id into v_group from groups where name = p_group;
  end if;
  insert into profiles (id) values (v_user) on conflict (id) do nothing;
  update profiles set role = p_role, display_name = coalesce(p_name, display_name), group_id = coalesce(v_group, group_id)
   where id = v_user;
  if p_role = 'leader' and v_group is not null then
    update groups set leader_id = v_user where id = v_group;
  end if;
end $$;

revoke execute on function public.admin_link_van(text, text) from public, anon, authenticated;
revoke execute on function public.admin_set_staff(text, public.app_role, text, text) from public, anon, authenticated;

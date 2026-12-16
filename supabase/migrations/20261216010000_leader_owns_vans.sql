-- No visible groups any more: a van belongs to one group leader (Montageleiter).
-- Internally every leader keeps exactly one row in "groups" (named after the leader), so existing
-- filters, views and policies keep working. The app never shows or edits groups directly.
-- Safe to run whether or not 20261216000000_leader_groups.sql was run before.

-- 1. Helpers (same as the previous migration, repeated so this file works on its own).
create or replace function public.my_group_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.groups where leader_id = auth.uid()
  union
  select group_id from public.profiles where id = auth.uid() and group_id is not null
$$;

create or replace function public.is_my_group(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'leader' and p_group in (select public.my_group_ids()), false)
$$;

create or replace function public.can_see_van(p_van uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.my_role()
    when 'admin' then true
    when 'warehouse' then true
    when 'leader' then exists (
      select 1 from public.vans v
      where v.id = p_van and public.is_my_group(v.group_id))
    when 'van' then p_van = public.my_van_id()
    else false
  end
$$;

grant execute on function public.my_group_ids() to authenticated;
grant execute on function public.is_my_group(uuid) to authenticated;

-- 2. One hidden group per leader, kept in step with the leader's name.
-- Two leaders may share a first name, so group names no longer need to be unique.
alter table public.groups drop constraint if exists groups_name_key;

create or replace function public.ensure_leader_group(p_leader uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_group uuid;
  v_name text;
begin
  select coalesce(nullif(trim(display_name), ''), 'Leader') into v_name from profiles where id = p_leader;
  select id into v_group from groups where leader_id = p_leader order by created_at, id limit 1;
  if v_group is null then
    select group_id into v_group from profiles where id = p_leader and group_id is not null;
    if v_group is null then
      -- an old group with the leader's name and nobody leading it (e.g. "Davit") becomes theirs
      select id into v_group from groups where leader_id is null and lower(name) = lower(v_name) order by created_at limit 1;
    end if;
    if v_group is not null then
      update groups set leader_id = p_leader where id = v_group;
    else
      insert into groups (name, leader_id) values (v_name, p_leader) returning id into v_group;
    end if;
  end if;
  -- fold any further groups of this leader into the main one
  update vans set group_id = v_group
   where group_id in (select id from groups where leader_id = p_leader and id <> v_group);
  update profiles set group_id = v_group
   where group_id in (select id from groups where leader_id = p_leader and id <> v_group);
  delete from groups where leader_id = p_leader and id <> v_group;
  update groups set name = v_name where id = v_group and name is distinct from v_name;
  update profiles set group_id = v_group where id = p_leader and group_id is distinct from v_group;
  return v_group;
end $$;
revoke execute on function public.ensure_leader_group(uuid) from public, anon, authenticated;

create or replace function public.trg_leader_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'leader' then
    perform public.ensure_leader_group(new.id);
  elsif tg_op = 'UPDATE' and old.role = 'leader' then
    -- no longer a leader: their vans stay, but without a leader until the admin picks a new one
    update groups set leader_id = null where leader_id = new.id;
  end if;
  return null;
end $$;

drop trigger if exists leader_group on public.profiles;
create trigger leader_group after insert or update of role, display_name on public.profiles
  for each row execute function public.trg_leader_group();

-- 3. Existing data: every current leader gets their one group.
select public.ensure_leader_group(id) from public.profiles where role = 'leader';

-- 4. Permissions. Leaders no longer create or edit groups; they edit and delete their own vans.
drop policy if exists "leader adds own group" on public.groups;
drop policy if exists "leader edits own group" on public.groups;
drop policy if exists "leader deletes own group" on public.groups;

drop policy if exists "see profiles" on public.profiles;
create policy "see profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff()
         or public.is_my_group(group_id)
         or (van_id is not null and public.my_role() = 'leader' and public.can_see_van(van_id)));

drop policy if exists "leader edits own vans" on public.vans;
drop policy if exists "leader deletes own vans" on public.vans;
create policy "leader edits own vans" on public.vans for update to authenticated
  using (public.is_my_group(group_id)) with check (public.is_my_group(group_id));
create policy "leader deletes own vans" on public.vans for delete to authenticated
  using (public.is_my_group(group_id));

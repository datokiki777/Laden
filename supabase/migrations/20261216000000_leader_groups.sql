-- Group leaders manage their own teams: they create groups led by themselves and add / edit / remove vans in them.
-- A leader's groups = groups whose leader_id is them, plus the group on their profile (older setup).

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

-- Leaders also see the login rows of their vans (to know which van has a login).
drop policy if exists "see profiles" on public.profiles;
create policy "see profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff()
         or public.is_my_group(group_id)
         or (van_id is not null and public.my_role() = 'leader' and public.can_see_van(van_id)));

-- Groups: a leader creates, renames and deletes only groups they lead.
create policy "leader adds own group" on public.groups for insert to authenticated
  with check (public.my_role() = 'leader' and leader_id = auth.uid());
create policy "leader edits own group" on public.groups for update to authenticated
  using (public.my_role() = 'leader' and leader_id = auth.uid())
  with check (public.my_role() = 'leader' and leader_id = auth.uid());
create policy "leader deletes own group" on public.groups for delete to authenticated
  using (public.my_role() = 'leader' and leader_id = auth.uid());

-- Vans: a leader edits and deletes vans of their groups and may only move them between their own groups.
-- (New vans and PINs go through the admin-users function, which checks the same rule.)
create policy "leader edits own vans" on public.vans for update to authenticated
  using (public.is_my_group(group_id)) with check (public.is_my_group(group_id));
create policy "leader deletes own vans" on public.vans for delete to authenticated
  using (public.is_my_group(group_id));

grant execute on function public.my_group_ids() to authenticated;
grant execute on function public.is_my_group(uuid) to authenticated;

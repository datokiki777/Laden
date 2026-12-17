-- 1. Each van has its two fitters (Monteure). The leader (or admin) keeps them up to date;
--    a new list starts with these names. The existing "leader edits own vans" policy covers it.
alter table public.vans add column if not exists worker1 text;
alter table public.vans add column if not exists worker2 text;

-- 2. A leader may move lists of their own vans to the trash, like the van itself:
--    only while the warehouse has not started (draft or sent). Restore / delete for good stay admin only.
create or replace function public.trash_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order and deleted_at is null;
  if not found then return; end if;
  if not public.is_admin() then
    if not (coalesce(o.van_id = public.my_van_id(), false)
            or (public.my_role() = 'leader' and coalesce(public.can_see_van(o.van_id), false))) then
      raise exception 'admin only';
    end if;
    if o.status not in ('draft', 'sent') then raise exception 'van_trash_locked'; end if;
  end if;
  update orders set deleted_at = now(), deleted_by = auth.uid() where id = p_order;
  perform public.purge_old_trash();
end $$;

revoke execute on function public.trash_order(uuid) from public, anon;
grant execute on function public.trash_order(uuid) to authenticated;

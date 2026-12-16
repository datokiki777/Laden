-- Vans may move their own list to the trash too, but only while the warehouse has not
-- started on it (status draft or sent). Restoring and deleting for good stay admin only.
-- Run after 20261216020000_order_trash.sql.

create or replace function public.trash_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order and deleted_at is null;
  if not found then return; end if;
  if not public.is_admin() then
    if o.van_id is distinct from public.my_van_id() then raise exception 'admin only'; end if;
    if o.status not in ('draft', 'sent') then raise exception 'van_trash_locked'; end if;
  end if;
  update orders set deleted_at = now(), deleted_by = auth.uid() where id = p_order;
  perform public.purge_old_trash();
end $$;

revoke execute on function public.trash_order(uuid) from public, anon;
grant execute on function public.trash_order(uuid) to authenticated;

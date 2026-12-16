-- Trash for lists (orders): the admin moves a list to the trash, it stays there 30 days
-- (restorable), then it is deleted for good. Only the admin sees trashed lists.

alter table public.orders add column if not exists deleted_at timestamptz;
alter table public.orders add column if not exists deleted_by uuid references public.profiles(id) on delete set null;

-- One live list per van and loading date; a list in the trash does not block a new one.
alter table public.orders drop constraint if exists orders_van_id_load_date_key;
create unique index if not exists orders_van_date_live on public.orders(van_id, load_date) where deleted_at is null;
create index if not exists orders_deleted_idx on public.orders(deleted_at) where deleted_at is not null;

-- Trashed lists are invisible to everyone but the admin.
drop policy if exists "see orders" on public.orders;
create policy "see orders" on public.orders for select to authenticated
  using (public.can_see_van(van_id) and (deleted_at is null or public.is_admin()));

create or replace function public.can_edit_order(p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order and o.deleted_at is null
      and (public.is_staff()
           or (o.van_id = public.my_van_id() and o.status in ('draft', 'sent'))))
$$;

create or replace view public.v_orders_by_date with (security_invoker = true) as
select o.id, o.load_date, o.status, o.version, o.last_sent_at, o.updated_at,
       v.plate, g.name as group_name, o.worker1, o.worker2, o.comment,
       (select count(*) from public.order_lines l where l.order_id = o.id and l.requested_qty > 0) as line_count
from public.orders o
join public.vans v on v.id = o.van_id
left join public.groups g on g.id = v.group_id
where o.deleted_at is null;

create or replace view public.v_item_totals with (security_invoker = true) as
select o.load_date, g.name as group_name, i.id as item_id, i.name_de, i.spec, i.unit,
       sum(l.requested_qty) as requested_total,
       sum(l.issued_qty) as issued_total
from public.order_lines l
join public.orders o on o.id = l.order_id
join public.vans v on v.id = o.van_id
left join public.groups g on g.id = v.group_id
join public.items i on i.id = l.item_id
where o.status <> 'draft' and o.deleted_at is null
group by o.load_date, g.name, i.id, i.name_de, i.spec, i.unit;

-- Deletes lists that have been in the trash for 30 days. Harmless to call often.
create or replace function public.purge_old_trash() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from orders where deleted_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.trash_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update orders set deleted_at = now(), deleted_by = auth.uid() where id = p_order and deleted_at is null;
  perform public.purge_old_trash();
end $$;

create or replace function public.restore_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into o from orders where id = p_order;
  if exists (select 1 from orders where van_id = o.van_id and load_date = o.load_date and deleted_at is null) then
    raise exception 'restore_conflict: this van already has a list for that day';
  end if;
  update orders set deleted_at = null, deleted_by = null where id = p_order;
end $$;

-- Delete for good: one list from the trash, or the whole trash (p_order null).
create or replace function public.delete_trashed(p_order uuid default null) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  delete from orders where deleted_at is not null and (p_order is null or id = p_order);
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.purge_old_trash() from public, anon;
revoke execute on function public.trash_order(uuid) from public, anon;
revoke execute on function public.restore_order(uuid) from public, anon;
revoke execute on function public.delete_trashed(uuid) from public, anon;
grant execute on function public.purge_old_trash() to authenticated;
grant execute on function public.trash_order(uuid) to authenticated;
grant execute on function public.restore_order(uuid) to authenticated;
grant execute on function public.delete_trashed(uuid) to authenticated;

-- Daily clean-up at 03:00 if pg_cron is available (Supabase: Database > Extensions > pg_cron).
-- Without it the trash is still cleaned whenever the admin trashes a list or opens the trash.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'laden-purge-trash';
  perform cron.schedule('laden-purge-trash', '0 3 * * *', 'select public.purge_old_trash()');
exception when others then
  raise notice 'pg_cron not available, trash is cleaned from the app instead (%)', sqlerrm;
end $$;

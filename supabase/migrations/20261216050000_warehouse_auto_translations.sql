-- The warehouse adds catalog rows, so the app writes automatic translations for them.
-- Warehouse may only write rows marked 'auto' and never touch translations a leader or admin
-- has confirmed ('verified'). Run after 20261216030000_warehouse_catalog.sql.

drop policy if exists "warehouse adds auto translations" on public.translations;
drop policy if exists "warehouse updates auto translations" on public.translations;

create policy "warehouse adds auto translations" on public.translations for insert to authenticated
  with check (public.my_role() = 'warehouse' and status = 'auto'
              and entity in ('location', 'container', 'item', 'category'));

create policy "warehouse updates auto translations" on public.translations for update to authenticated
  using (public.my_role() = 'warehouse' and status = 'auto'
         and entity in ('location', 'container', 'item', 'category'))
  with check (public.my_role() = 'warehouse' and status = 'auto');

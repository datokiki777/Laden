-- Warehouse managers also maintain the catalog: places, boxes, items, photos, norms, disable and delete.
-- (Items already used in a list still cannot be deleted: the foreign key refuses.)

drop policy if exists "warehouse locations" on public.locations;
drop policy if exists "warehouse containers" on public.containers;
drop policy if exists "warehouse items" on public.items;
create policy "warehouse locations" on public.locations for all to authenticated
  using (public.my_role() = 'warehouse') with check (public.my_role() = 'warehouse');
create policy "warehouse containers" on public.containers for all to authenticated
  using (public.my_role() = 'warehouse') with check (public.my_role() = 'warehouse');
create policy "warehouse items" on public.items for all to authenticated
  using (public.my_role() = 'warehouse') with check (public.my_role() = 'warehouse');

-- When a catalog row is deleted its translations go too.
drop policy if exists "warehouse deletes catalog translations" on public.translations;
create policy "warehouse deletes catalog translations" on public.translations for delete to authenticated
  using (public.my_role() = 'warehouse' and entity in ('location', 'container', 'item'));

-- Item photos.
drop policy if exists "warehouse uploads item images" on storage.objects;
drop policy if exists "warehouse updates item images" on storage.objects;
drop policy if exists "warehouse deletes item images" on storage.objects;
create policy "warehouse uploads item images" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-images' and public.my_role() = 'warehouse');
create policy "warehouse updates item images" on storage.objects for update to authenticated
  using (bucket_id = 'item-images' and public.my_role() = 'warehouse');
create policy "warehouse deletes item images" on storage.objects for delete to authenticated
  using (bucket_id = 'item-images' and public.my_role() = 'warehouse');

-- Laden: initial schema (phase 1)
-- Roles: van, leader (Montageleiter), warehouse (Lagerleiter), admin.
-- Every table has RLS on; access rules live in the helper functions below.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('van', 'leader', 'warehouse', 'admin');
create type public.order_status as enum ('draft', 'sent', 'preparing', 'ready', 'issued');
create type public.translation_status as enum ('auto', 'verified');

-- ---------------------------------------------------------------------------
-- People, groups, vans
-- ---------------------------------------------------------------------------
create table public.languages (
  code text primary key,
  name text not null,
  sort_order int not null default 0,
  active boolean not null default true
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,              -- Davit, Gio, Vakho ...
  leader_id uuid,                         -- fk added after profiles
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.vans (
  id uuid primary key default gen_random_uuid(),
  plate text not null unique,
  group_id uuid references public.groups(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'van',
  display_name text,
  language text not null default 'de' references public.languages(code),
  group_id uuid references public.groups(id) on delete set null,  -- leader: their group
  van_id uuid unique references public.vans(id) on delete set null, -- van account: its van
  created_at timestamptz not null default now()
);

alter table public.groups
  add constraint groups_leader_fk foreign key (leader_id) references public.profiles(id) on delete set null;

-- Worker names are kept on the device and copied onto every order; this log keeps their history.
create table public.van_workers_log (
  id bigint generated always as identity primary key,
  van_id uuid not null references public.vans(id) on delete cascade,
  worker1 text,
  worker2 text,
  changed_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catalog: location > container > item (same list for every van)
-- ---------------------------------------------------------------------------
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name_de text not null,                  -- "1. Regal", "Bodenregal" ...
  sort_order int not null default 0,
  active boolean not null default true
);

create table public.containers (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  name_de text not null,                  -- "Bohrhammerkoffer", "Fridatasche" ...
  sort_order int not null default 0,
  active boolean not null default true
);

create table public.units (
  code text primary key,                  -- pcs, m, can, roll, pack
  name_de text not null
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  container_id uuid not null references public.containers(id) on delete restrict,
  category_de text,                       -- Werkzeug / Material / Fitting
  name_de text not null,
  spec text,                              -- size/variant, e.g. 1/2" x 15mm
  norm_qty numeric(10,2),
  unit text references public.units(code),
  image_path text,                        -- path in storage bucket item-images
  sort_order int not null default 0,
  active boolean not null default true,   -- never delete items used in orders
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_container_idx on public.items(container_id, sort_order);

-- One table for every translated catalog text: entity x id x language.
create table public.translations (
  entity text not null check (entity in ('location', 'container', 'item', 'category', 'unit')),
  entity_id text not null,                -- uuid, unit code or German category name
  lang text not null references public.languages(code),
  text text not null,
  status public.translation_status not null default 'auto',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (entity, entity_id, lang)
);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  van_id uuid not null references public.vans(id) on delete cascade,
  load_date date not null,
  status public.order_status not null default 'draft',
  version int not null default 0,         -- bumped on every send
  comment text,
  worker1 text,
  worker2 text,
  created_by uuid references public.profiles(id) on delete set null,
  submitted_at timestamptz,               -- first send
  last_sent_at timestamptz,               -- latest send
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (van_id, load_date)
);
create index orders_load_date_idx on public.orders(load_date, status);

create table public.order_lines (
  order_id uuid not null references public.orders(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  requested_qty numeric(10,2) not null check (requested_qty >= 0),
  issued_qty numeric(10,2) check (issued_qty >= 0),  -- future: what was really handed out
  picked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (order_id, item_id)
);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null,                     -- sent, updated, status
  diff jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events(order_id, created_at desc);
create index order_events_created_idx on public.order_events(created_at desc);

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.seen_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger items_touch before update on public.items for each row execute function public.touch_updated_at();
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();
create trigger order_lines_touch before update on public.order_lines for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so policies don't recurse into profiles RLS)
-- ---------------------------------------------------------------------------
create function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create function public.my_van_id() returns uuid
language sql stable security definer set search_path = public as $$
  select van_id from public.profiles where id = auth.uid()
$$;

create function public.my_group_id() returns uuid
language sql stable security definer set search_path = public as $$
  select group_id from public.profiles where id = auth.uid()
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('warehouse', 'admin'), false)
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

create function public.can_see_van(p_van uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.my_role()
    when 'admin' then true
    when 'warehouse' then true
    when 'leader' then exists (
      select 1 from public.vans v
      where v.id = p_van and v.group_id = public.my_group_id())
    when 'van' then p_van = public.my_van_id()
    else false
  end
$$;

create function public.can_edit_order(p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and (public.is_staff()
           or (o.van_id = public.my_van_id() and o.status in ('draft', 'sent'))))
$$;

-- ---------------------------------------------------------------------------
-- Send / re-send an order: bumps version and logs what changed since the last send.
-- ---------------------------------------------------------------------------
create function public.submit_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  prev jsonb;
  cur jsonb;
  changes jsonb;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if o.van_id is distinct from public.my_van_id() and not public.is_staff() then
    raise exception 'not allowed';
  end if;
  if o.status not in ('draft', 'sent') then
    raise exception 'order is already being prepared';
  end if;

  select coalesce(jsonb_object_agg(item_id::text, requested_qty), '{}'::jsonb)
    into cur from public.order_lines where order_id = p_order and requested_qty > 0;

  select diff -> 'snapshot' into prev from public.order_events
    where order_id = p_order and type in ('sent', 'updated')
    order by created_at desc, id desc limit 1;

  -- {item_id: [old, new]} for every line that differs
  select coalesce(jsonb_object_agg(k, jsonb_build_array(prev -> k, cur -> k)), '{}'::jsonb)
    into changes
    from (select jsonb_object_keys(coalesce(prev, '{}'::jsonb)) as k
          union select jsonb_object_keys(cur)) keys
    where (prev -> k) is distinct from (cur -> k);

  update public.orders
     set status = 'sent',
         version = version + 1,
         submitted_at = coalesce(submitted_at, now()),
         last_sent_at = now()
   where id = p_order
   returning * into o;

  insert into public.order_events (order_id, actor_id, type, diff)
  values (p_order, auth.uid(),
          case when o.version = 1 then 'sent' else 'updated' end,
          jsonb_build_object('version', o.version, 'snapshot', cur, 'changes', changes));
  return o;
end $$;

-- Warehouse moves an order forward; logged for the "what changed" view.
create function public.set_order_status(p_order uuid, p_status public.order_status) returns public.orders
language plpgsql security definer set search_path = public as $$
declare o public.orders; old_status public.order_status;
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  select status into old_status from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  update public.orders set status = p_status where id = p_order returning * into o;
  insert into public.order_events (order_id, actor_id, type, diff)
  values (p_order, auth.uid(), 'status', jsonb_build_object('from', old_status, 'to', p_status));
  return o;
end $$;

-- New auth users get a profile (role van by default; admin promotes staff).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', new.email))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.languages          enable row level security;
alter table public.groups             enable row level security;
alter table public.vans               enable row level security;
alter table public.profiles           enable row level security;
alter table public.van_workers_log    enable row level security;
alter table public.locations          enable row level security;
alter table public.containers         enable row level security;
alter table public.units              enable row level security;
alter table public.items              enable row level security;
alter table public.translations       enable row level security;
alter table public.orders             enable row level security;
alter table public.order_lines        enable row level security;
alter table public.order_events       enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.seen_state         enable row level security;

-- Catalog and reference data: everyone signed in reads, admin writes.
create policy "read languages"  on public.languages  for select to authenticated using (true);
create policy "admin languages" on public.languages  for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read groups"     on public.groups     for select to authenticated using (true);
create policy "admin groups"    on public.groups     for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read locations"  on public.locations  for select to authenticated using (true);
create policy "admin locations" on public.locations  for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read containers" on public.containers for select to authenticated using (true);
create policy "admin containers" on public.containers for all   to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read units"      on public.units      for select to authenticated using (true);
create policy "admin units"     on public.units      for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read items"      on public.items      for select to authenticated using (true);
create policy "admin items"     on public.items      for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Translations: admin and group leaders correct them.
create policy "read translations" on public.translations for select to authenticated using (true);
create policy "edit translations" on public.translations for all to authenticated
  using (public.my_role() in ('admin', 'leader'))
  with check (public.my_role() in ('admin', 'leader'));

-- Vans
create policy "see vans"   on public.vans for select to authenticated using (public.can_see_van(id));
create policy "admin vans" on public.vans for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "see workers log" on public.van_workers_log for select to authenticated using (public.can_see_van(van_id));
create policy "van logs workers" on public.van_workers_log for insert to authenticated with check (van_id = public.my_van_id());

-- Profiles: own row, staff see all, leaders see their group. Users change only name and language;
-- role/group/van changes go through admin functions (phase 4).
create policy "see profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff()
         or (public.my_role() = 'leader' and group_id = public.my_group_id()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (display_name, language) on public.profiles to authenticated;

-- Orders
create policy "see orders" on public.orders for select to authenticated using (public.can_see_van(van_id));
create policy "van creates order" on public.orders for insert to authenticated
  with check (van_id = public.my_van_id() and status = 'draft');
create policy "van edits open order" on public.orders for update to authenticated
  using (van_id = public.my_van_id() and status in ('draft', 'sent'))
  with check (van_id = public.my_van_id() and status in ('draft', 'sent'));
create policy "staff edit orders" on public.orders for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "van deletes draft" on public.orders for delete to authenticated
  using (van_id = public.my_van_id() and status = 'draft');
-- status and version only change through submit_order / set_order_status
revoke update on public.orders from authenticated;
grant update (load_date, comment, worker1, worker2) on public.orders to authenticated;

create policy "see lines" on public.order_lines for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and public.can_see_van(o.van_id)));
create policy "edit lines" on public.order_lines for all to authenticated
  using (public.can_edit_order(order_id)) with check (public.can_edit_order(order_id));

create policy "see events" on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and public.can_see_van(o.van_id)));
-- no insert policy: events are written only by the functions above

create policy "own push" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own seen" on public.seen_state for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant execute on function public.submit_order(uuid) to authenticated;
grant execute on function public.set_order_status(uuid, public.order_status) to authenticated;

-- ---------------------------------------------------------------------------
-- Reporting views for management exports (respect RLS of the caller)
-- ---------------------------------------------------------------------------
create view public.v_orders_by_date with (security_invoker = true) as
select o.id, o.load_date, o.status, o.version, o.last_sent_at, o.updated_at,
       v.plate, g.name as group_name, o.worker1, o.worker2, o.comment,
       (select count(*) from public.order_lines l where l.order_id = o.id and l.requested_qty > 0) as line_count
from public.orders o
join public.vans v on v.id = o.van_id
left join public.groups g on g.id = v.group_id;

create view public.v_item_totals with (security_invoker = true) as
select o.load_date, g.name as group_name, i.id as item_id, i.name_de, i.spec, i.unit,
       sum(l.requested_qty) as requested_total,
       sum(l.issued_qty) as issued_total
from public.order_lines l
join public.orders o on o.id = l.order_id
join public.vans v on v.id = o.van_id
left join public.groups g on g.id = v.group_id
join public.items i on i.id = l.item_id
where o.status <> 'draft'
group by o.load_date, g.name, i.id, i.name_de, i.spec, i.unit;

-- ---------------------------------------------------------------------------
-- Realtime + storage
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.orders, public.order_events;

insert into storage.buckets (id, name, public) values ('item-images', 'item-images', true)
  on conflict (id) do nothing;
create policy "admin uploads item images" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-images' and public.is_admin());
create policy "admin updates item images" on storage.objects for update to authenticated
  using (bucket_id = 'item-images' and public.is_admin());
create policy "admin deletes item images" on storage.objects for delete to authenticated
  using (bucket_id = 'item-images' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Seed
-- ---------------------------------------------------------------------------
insert into public.languages (code, name, sort_order) values
  ('de', 'Deutsch', 1), ('en', 'English', 2), ('ka', 'ქართული', 3),
  ('ro', 'Română', 4), ('bg', 'Български', 5), ('sl', 'Slovenščina', 6);

insert into public.units (code, name_de) values
  ('pcs', 'Stück'), ('m', 'Meter'), ('can', 'Dose'), ('roll', 'Rolle'), ('pack', 'Packung');

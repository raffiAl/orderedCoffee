-- orderedCoffee — initial schema, RPCs, RLS, seed
-- Aman dijalankan ulang (destruktif untuk tabel lama di schema public milik proyek latihan).

create extension if not exists pgcrypto;

drop table if exists public.order_items cascade;
drop table if exists public.push_subscriptions cascade;
drop table if exists public.orders cascade;
drop table if exists public.menu_options cascade;
drop table if exists public.menu_option_groups cascade;
drop table if exists public.menu_items cascade;
drop table if exists public.order_counters cascade;
drop table if exists public.tables cascade;
drop function if exists public.create_order(text, text, jsonb, jsonb) cascade;
drop function if exists public.get_menu(text) cascade;
drop function if exists public.get_order_status(uuid) cascade;
drop function if exists public.save_push_subscription(uuid, text, text, text) cascade;
drop function if exists public.get_ready_orders() cascade;
drop function if exists public.expire_stale_orders() cascade;
drop function if exists public.is_staff() cascade;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  category text not null,
  price integer not null check (price >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.menu_option_groups (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  name text not null,
  max_select integer not null default 1 check (max_select >= 1),
  sort_order integer not null default 0
);

create table public.menu_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.menu_option_groups(id) on delete cascade,
  name text not null,
  price_delta integer not null default 0,
  is_default boolean not null default false,
  sort_order integer not null default 0
);

create table public.order_counters (
  day date primary key,
  last_seq integer not null
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  order_date date not null,
  table_id uuid references public.tables(id) on delete set null,
  customer_name text not null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'ready', 'picked', 'rejected', 'expired')),
  total integer not null default 0 check (total >= 0),
  reject_reason text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  ready_at timestamptz,
  picked_at timestamptz,
  rejected_at timestamptz,
  expired_at timestamptz,
  unique (order_date, code)
);

create index orders_status_idx on public.orders (status);
create index orders_created_at_idx on public.orders (created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name text not null,
  base_price integer not null default 0,
  unit_price integer not null default 0,
  quantity integer not null check (quantity > 0),
  options jsonb not null default '[]'::jsonb,
  note text,
  created_at timestamptz not null default now()
);

create index order_items_order_id_idx on public.order_items (order_id);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (order_id, endpoint)
);

-- ---------------------------------------------------------------------------
-- Staff gate
-- ---------------------------------------------------------------------------

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'kasir@kopi.local';
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.tables enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_option_groups enable row level security;
alter table public.menu_options enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.order_counters enable row level security;

create policy "staff_select_tables" on public.tables for select to authenticated using (public.is_staff());
create policy "staff_write_tables" on public.tables for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "staff_select_menu_items" on public.menu_items for select to authenticated using (public.is_staff());
create policy "staff_write_menu_items" on public.menu_items for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "staff_select_option_groups" on public.menu_option_groups for select to authenticated using (public.is_staff());
create policy "staff_write_option_groups" on public.menu_option_groups for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "staff_select_options" on public.menu_options for select to authenticated using (public.is_staff());
create policy "staff_write_options" on public.menu_options for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "staff_select_orders" on public.orders for select to authenticated using (public.is_staff());
create policy "staff_write_orders" on public.orders for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "staff_select_order_items" on public.order_items for select to authenticated using (public.is_staff());
create policy "staff_write_order_items" on public.order_items for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "staff_select_push_subs" on public.push_subscriptions for select to authenticated using (public.is_staff());
create policy "staff_write_push_subs" on public.push_subscriptions for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- Internal: expire stale ready orders (30 minutes)
-- ---------------------------------------------------------------------------

create or replace function public.expire_stale_orders()
returns integer
language sql
security definer
set search_path = public
as $$
  with expired as (
    update public.orders
       set status = 'expired', expired_at = now()
     where status = 'ready'
       and ready_at < now() - interval '30 minutes'
    returning 1
  )
  select count(*)::int from expired;
$$;

revoke all on function public.expire_stale_orders() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: get menu for a table token
-- ---------------------------------------------------------------------------

create or replace function public.get_menu(p_table_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'table', jsonb_build_object('label', t.label),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'name', m.name,
        'description', m.description,
        'category', m.category,
        'price', m.price,
        'is_available', m.is_available,
        'groups', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', g.id,
            'name', g.name,
            'max_select', g.max_select,
            'options', coalesce((
              select jsonb_agg(jsonb_build_object(
                'id', o.id,
                'name', o.name,
                'price_delta', o.price_delta,
                'is_default', o.is_default
              ) order by o.sort_order, o.name)
              from public.menu_options o
              where o.group_id = g.id
            ), '[]'::jsonb)
          ) order by g.sort_order, g.name)
          from public.menu_option_groups g
          where g.menu_item_id = m.id
        ), '[]'::jsonb)
      ) order by m.sort_order, m.name)
      from public.menu_items m
    ), '[]'::jsonb)
  )
  from public.tables t
  where t.code = p_table_code and t.is_active;
$$;

revoke all on function public.get_menu(text) from public;
grant execute on function public.get_menu(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: create order (customer, anon)
-- p_items: [{ menu_item_id, quantity, option_ids: [uuid], note }]
-- p_push: { endpoint, p256dh, auth } | null
-- ---------------------------------------------------------------------------

create or replace function public.create_order(
  p_table_code text,
  p_customer_name text,
  p_items jsonb,
  p_push jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_table_id uuid;
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_day date := (now() at time zone 'Asia/Jakarta')::date;
  v_seq integer;
  v_code text;
  v_order_id uuid;
  v_total integer := 0;
  v_item jsonb;
  v_qty integer;
  v_menu public.menu_items%rowtype;
  v_unit integer;
  v_note text;
  v_opt_ids uuid[];
  v_matched integer;
  v_opts jsonb;
  v_opt record;
  v_push_endpoint text;
  v_push_p256dh text;
  v_push_auth text;
begin
  select id into v_table_id
    from public.tables
   where code = p_table_code and is_active;
  if v_table_id is null then
    raise exception 'QR meja tidak valid atau tidak aktif' using errcode = 'P0001';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 40 then
    raise exception 'Nama harus 1-40 karakter' using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Pesanan kosong' using errcode = 'P0001';
  end if;

  if jsonb_array_length(p_items) > 30 then
    raise exception 'Terlalu banyak item dalam satu pesanan' using errcode = 'P0001';
  end if;

  loop
    insert into public.order_counters as c (day, last_seq)
    values (v_day, 1)
    on conflict (day) do update set last_seq = c.last_seq + 1
    returning last_seq into v_seq;

    v_code := substr('ABCDEFG', extract(isodow from v_day)::int, 1) || '-' ||
              lpad(v_seq::text, greatest(2, char_length(v_seq::text)), '0');

    exit when not exists (
      select 1 from public.orders where order_date = v_day and code = v_code
    );
  end loop;

  insert into public.orders (code, order_date, table_id, customer_name, status, total)
  values (v_code, v_day, v_table_id, v_name, 'pending', 0)
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    begin
      v_qty := (v_item ->> 'quantity')::int;
    exception when others then
      raise exception 'Jumlah item tidak valid' using errcode = 'P0001';
    end;
    if v_qty is null or v_qty < 1 or v_qty > 20 then
      raise exception 'Jumlah item tidak valid' using errcode = 'P0001';
    end if;

    begin
      select * into v_menu
        from public.menu_items
       where id = (v_item ->> 'menu_item_id')::uuid;
    exception when others then
      raise exception 'Menu tidak ditemukan' using errcode = 'P0001';
    end;
    if v_menu.id is null then
      raise exception 'Menu tidak ditemukan' using errcode = 'P0001';
    end if;
    if not v_menu.is_available then
      raise exception 'Menu "%" sedang tidak tersedia', v_menu.name using errcode = 'P0001';
    end if;

    begin
      select coalesce(array_agg(distinct x::uuid), '{}'::uuid[])
        into v_opt_ids
        from jsonb_array_elements_text(coalesce(v_item -> 'option_ids', '[]'::jsonb)) x;
    exception when others then
      raise exception 'Pilihan menu tidak valid' using errcode = 'P0001';
    end;

    v_unit := v_menu.price;
    v_opts := '[]'::jsonb;

    if coalesce(array_length(v_opt_ids, 1), 0) > 0 then
      select count(*), coalesce(jsonb_agg(jsonb_build_object(
               'id', o.id,
               'group', g.name,
               'name', o.name,
               'price_delta', o.price_delta
             ) order by g.sort_order, o.sort_order), '[]'::jsonb),
             coalesce(sum(o.price_delta), 0)
        into v_matched, v_opts, v_unit
        from public.menu_options o
        join public.menu_option_groups g on g.id = o.group_id
       where o.id = any(v_opt_ids)
         and g.menu_item_id = v_menu.id;

      if v_matched <> coalesce(array_length(v_opt_ids, 1), 0) then
        raise exception 'Pilihan menu tidak sesuai untuk "%"', v_menu.name using errcode = 'P0001';
      end if;

      v_unit := v_menu.price + v_unit;
    end if;

    v_note := nullif(left(btrim(coalesce(v_item ->> 'note', '')), 120), '');

    insert into public.order_items (order_id, menu_item_id, name, base_price, unit_price, quantity, options, note)
    values (v_order_id, v_menu.id, v_menu.name, v_menu.price, v_unit, v_qty, v_opts, v_note);

    v_total := v_total + (v_unit * v_qty);
  end loop;

  update public.orders set total = v_total where id = v_order_id;

  if p_push is not null and jsonb_typeof(p_push) = 'object' then
    v_push_endpoint := btrim(coalesce(p_push ->> 'endpoint', ''));
    v_push_p256dh := btrim(coalesce(p_push ->> 'p256dh', ''));
    v_push_auth := btrim(coalesce(p_push ->> 'auth', ''));
    if char_length(v_push_endpoint) between 10 and 1000
       and char_length(v_push_p256dh) between 10 and 500
       and char_length(v_push_auth) between 1 and 500 then
      insert into public.push_subscriptions (order_id, endpoint, p256dh, auth)
      values (v_order_id, v_push_endpoint, v_push_p256dh, v_push_auth)
      on conflict (order_id, endpoint) do update
        set p256dh = excluded.p256dh, auth = excluded.auth;
    end if;
  end if;

  return jsonb_build_object(
    'id', v_order_id,
    'code', v_code,
    'total', v_total,
    'status', 'pending'
  );
end;
$$;

revoke all on function public.create_order(text, text, jsonb, jsonb) from public;
grant execute on function public.create_order(text, text, jsonb, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: customer order status (by unguessable order id)
-- ---------------------------------------------------------------------------

create or replace function public.get_order_status(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  perform public.expire_stale_orders();

  select jsonb_build_object(
    'id', o.id,
    'code', o.code,
    'customer_name', o.customer_name,
    'status', o.status,
    'total', o.total,
    'reject_reason', o.reject_reason,
    'created_at', o.created_at,
    'accepted_at', o.accepted_at,
    'ready_at', o.ready_at,
    'picked_at', o.picked_at,
    'rejected_at', o.rejected_at,
    'expired_at', o.expired_at,
    'table_label', t.label,
    'has_push', exists (select 1 from public.push_subscriptions ps where ps.order_id = o.id),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', oi.name,
        'quantity', oi.quantity,
        'unit_price', oi.unit_price,
        'options', oi.options,
        'note', oi.note
      ) order by oi.created_at)
      from public.order_items oi
      where oi.order_id = o.id
    ), '[]'::jsonb)
  )
  into v_result
  from public.orders o
  left join public.tables t on t.id = o.table_id
  where o.id = p_order_id;

  return v_result;
end;
$$;

revoke all on function public.get_order_status(uuid) from public;
grant execute on function public.get_order_status(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: attach push subscription to an order
-- ---------------------------------------------------------------------------

create or replace function public.save_push_subscription(
  p_order_id uuid,
  p_endpoint text,
  p_p256dh text,
  p_auth text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text := btrim(coalesce(p_endpoint, ''));
  v_p256dh text := btrim(coalesce(p_p256dh, ''));
  v_auth text := btrim(coalesce(p_auth, ''));
begin
  if char_length(v_endpoint) not between 10 and 1000
     or char_length(v_p256dh) not between 10 and 500
     or char_length(v_auth) not between 1 and 500 then
    raise exception 'Data notifikasi tidak valid' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.orders
     where id = p_order_id
       and status in ('pending', 'accepted', 'ready')
  ) then
    raise exception 'Pesanan tidak ditemukan atau sudah selesai' using errcode = 'P0001';
  end if;

  insert into public.push_subscriptions (order_id, endpoint, p256dh, auth)
  values (p_order_id, v_endpoint, v_p256dh, v_auth)
  on conflict (order_id, endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth;

  return true;
end;
$$;

revoke all on function public.save_push_subscription(uuid, text, text, text) from public;
grant execute on function public.save_push_subscription(uuid, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: TV display — ready orders
-- ---------------------------------------------------------------------------

create or replace function public.get_ready_orders()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  perform public.expire_stale_orders();

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', o.code,
    'customer_name', o.customer_name,
    'ready_at', o.ready_at,
    'table_label', t.label
  ) order by o.ready_at), '[]'::jsonb)
  into v_result
  from public.orders o
  left join public.tables t on t.id = o.table_id
  where o.status = 'ready';

  return v_result;
end;
$$;

revoke all on function public.get_ready_orders() from public;
grant execute on function public.get_ready_orders() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seed: tables, menu, modifiers
-- ---------------------------------------------------------------------------

insert into public.tables (code, label) values
  ('m1-4h7k', 'Meja 01'),
  ('m2-9p2x', 'Meja 02'),
  ('m3-6t3w', 'Meja 03'),
  ('m4-8z5r', 'Meja 04'),
  ('m5-3n7q', 'Meja 05'),
  ('m6-2c9v', 'Meja 06');

insert into public.menu_items (name, description, category, price, sort_order) values
  ('Kopi Susu Gula Aren', 'Espresso, susu segar, gula aren.', 'Coffee', 22000, 1),
  ('Iced Americano', 'Espresso dingin, air, tanpa gula.', 'Coffee', 20000, 2),
  ('Cappuccino', 'Espresso, steamed milk, foam tebal.', 'Coffee', 28000, 3),
  ('Caffè Latte', 'Espresso dengan susu lembut.', 'Coffee', 28000, 4),
  ('Espresso', 'Single shot espresso pekat.', 'Coffee', 18000, 5),
  ('Cold Brew', 'Diseduh dingin 12 jam.', 'Coffee', 26000, 6),
  ('Kopi Tubruk', 'Kopi hitam seduh tradisional.', 'Coffee', 15000, 7),
  ('Matcha Latte', 'Matcha Jepang dengan susu.', 'Non-Coffee', 25000, 8),
  ('Chocolate', 'Cokelat pekat dengan susu.', 'Non-Coffee', 24000, 9),
  ('Lemon Tea', 'Teh dengan perasan lemon.', 'Non-Coffee', 18000, 10),
  ('Lychee Tea', 'Teh leci segar.', 'Non-Coffee', 22000, 11),
  ('Butter Croissant', 'Croissant mentega renyah.', 'Pantry', 20000, 12),
  ('Pain au Chocolat', 'Croissant isi cokelat.', 'Pantry', 24000, 13),
  ('Banana Cake', 'Bolu pisang homemade.', 'Pantry', 18000, 14),
  ('Roti Bakar Cokelat Keju', 'Roti bakar topping cokelat dan keju.', 'Pantry', 20000, 15);

-- ---------------------------------------------------------------------------
-- Grants for API roles (tables created via SQL editor get no privileges by default)
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to service_role;

grant select, insert, update, delete on
  public.tables,
  public.menu_items,
  public.menu_option_groups,
  public.menu_options,
  public.orders,
  public.order_items,
  public.push_subscriptions
to authenticated;

do $$
declare
  r record;
  g_gula uuid;
  g_es uuid;
  g_extra uuid;
begin
  for r in select id from public.menu_items where category in ('Coffee', 'Non-Coffee') loop
    insert into public.menu_option_groups (menu_item_id, name, max_select, sort_order)
      values (r.id, 'Gula', 1, 1) returning id into g_gula;
    insert into public.menu_option_groups (menu_item_id, name, max_select, sort_order)
      values (r.id, 'Es', 1, 2) returning id into g_es;
    insert into public.menu_option_groups (menu_item_id, name, max_select, sort_order)
      values (r.id, 'Extra', 2, 3) returning id into g_extra;

    insert into public.menu_options (group_id, name, price_delta, is_default, sort_order) values
      (g_gula, 'Normal', 0, true, 1),
      (g_gula, 'Less Sugar', 0, false, 2),
      (g_gula, 'No Sugar', 0, false, 3),
      (g_es, 'Normal Ice', 0, true, 1),
      (g_es, 'Less Ice', 0, false, 2),
      (g_es, 'No Ice', 0, false, 3),
      (g_extra, 'Extra Shot', 6000, false, 1),
      (g_extra, 'Oat Milk', 6000, false, 2),
      (g_extra, 'Extra Susu', 3000, false, 3);
  end loop;
end $$;

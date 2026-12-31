-- Buat alokasi kode pesanan tahan terhadap counter yang hilang/tertinggal
-- (mis. setelah cleanup manual atau seed ulang). Jika kode sudah dipakai di
-- hari yang sama, counter otomatis dinaikkan sampai menemukan kode kosong.
-- Kode juga tidak lagi terpotong setelah 99 pesanan/hari.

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

-- Grants untuk tabel yang dibuat manual lewat SQL Editor
-- (Supabase tidak otomatis memberi privilege ke role API).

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

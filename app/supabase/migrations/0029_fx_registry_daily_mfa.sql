-- 1. Two-step login for admins.
-- Once an admin has a verified second factor (an authenticator app), admin rights need a session that used it
-- (Supabase marks such a session aal2). Signed in with the password alone, that admin is treated as staff:
-- nothing admin-only works until the code is entered. An admin with no second factor is not affected.
create or replace function public.fx_is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles where id = auth.uid() and role = 'admin' and status = 'active')
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;

-- 2. The product list, kept in step with the regulatory registry.
-- One function files a reading of the registry: it adds products that are new, changes those that changed and
-- takes out those no longer there. Products an admin added by hand (no source_key) are never touched, and an
-- empty reading changes nothing. An admin's portal calls it (fx_products_apply); so does the reports script on its
-- own once a day (fx_products_sync), proving itself with a secret only it holds: the database keeps a hash of it.
create table public.fx_sync_keys (
  name text primary key,
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  set_by uuid references auth.users (id) on delete set null,
  set_at timestamptz not null default now()
);
alter table public.fx_sync_keys enable row level security;   -- no policies: only the functions below touch it

create function public.fx__products_apply(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n_new int := 0; n_changed int := 0; n_gone int := 0; total int;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'The registry reading is not a list.'; end if;
  total := jsonb_array_length(p_rows);
  if total = 0 then raise exception 'The registry reading is empty: nothing was changed.'; end if;
  if total > 3000 then raise exception 'The registry reading is too long.'; end if;
  drop table if exists pg_temp.fx_reg;
  create temp table fx_reg on commit drop as
  select distinct on (k) k, left(nm, 300) as title, st, left(sm, 8000) as summary from (
    select left(btrim(r ->> 'key'), 200) as k, btrim(coalesce(r ->> 'name', '')) as nm,
      case upper(btrim(coalesce(r ->> 'status', ''))) when 'APPROVED' then 'Active' when 'RENEWED' then 'Active'
        when 'DENOTIFIED' then 'Discontinued' when 'CANCELLED' then 'Discontinued' else 'Coming' end as st,
      concat_ws(E'\n',
        'SKU: ' || nullif(btrim(r ->> 'sku'), ''), 'NPRA notification: ' || nullif(btrim(r ->> 'notNo'), ''),
        'Registry status: ' || nullif(btrim(r ->> 'status'), ''), 'Product status: ' || nullif(btrim(r ->> 'productStatus'), ''),
        'Notification expiry: ' || nullif(btrim(r ->> 'expiry'), ''), 'Halal ID: ' || nullif(btrim(r ->> 'halalNo'), '')) as sm
    from jsonb_array_elements(p_rows) r
  ) x where coalesce(k, '') <> '' and nm <> '';
  if not exists (select 1 from fx_reg) then raise exception 'The registry reading has no products: nothing was changed.'; end if;
  with up as (
    insert into public.fx_items (kind, source_key, title, category, status, summary)
    select 'product', k, title, 'MYRA registry', st, summary from fx_reg
    -- the report codes an admin wrote on a product are its own, not the registry's: they are kept
    on conflict (kind, source_key) do update set title = excluded.title, category = excluded.category, status = excluded.status,
      summary = concat_ws(E'\n', excluded.summary, (regexp_match(public.fx_items.summary, '(?:^|\n)(Report codes: [^\n]*)'))[1])
      where (public.fx_items.title, public.fx_items.category, public.fx_items.status, public.fx_items.summary)
            is distinct from (excluded.title, excluded.category, excluded.status,
              concat_ws(E'\n', excluded.summary, (regexp_match(public.fx_items.summary, '(?:^|\n)(Report codes: [^\n]*)'))[1]))
    returning (xmax = 0) as fresh
  ) select count(*) filter (where fresh), count(*) filter (where not fresh) into n_new, n_changed from up;
  with gone as (
    delete from public.fx_items i where i.kind = 'product' and i.source_key is not null
      and not exists (select 1 from fx_reg g where g.k = i.source_key) returning 1
  ) select count(*) into n_gone from gone;
  return jsonb_build_object('total', (select count(*) from fx_reg), 'added', n_new, 'changed', n_changed, 'removed', n_gone);
end;
$$;

create function public.fx_products_apply(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can update the product list.'; end if;
  return public.fx__products_apply(p_rows);
end;
$$;

-- The reports script registers its secret through an admin's sign-in, so only an admin can switch the daily update on.
create function public.fx_sync_register(p_hash text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can switch the daily update on.'; end if;
  if p_hash is null then delete from public.fx_sync_keys where name = 'myra'; return; end if;
  insert into public.fx_sync_keys (name, hash, set_by) values ('myra', lower(p_hash), auth.uid())
  on conflict (name) do update set hash = excluded.hash, set_by = excluded.set_by, set_at = now();
  perform public.fx_log('products.daily', 'myra', jsonb_build_object('on', true));
end;
$$;

create function public.fx_products_sync(p_secret text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare h text;
begin
  select hash into h from public.fx_sync_keys where name = 'myra';
  if h is null or p_secret is null or length(p_secret) < 32
     or encode(sha256(convert_to(p_secret, 'UTF8')), 'hex') <> h then
    raise exception 'Not allowed.';
  end if;
  return public.fx__products_apply(p_rows);
end;
$$;

revoke execute on function public.fx__products_apply(jsonb) from public, anon, authenticated;
revoke execute on function public.fx_products_apply(jsonb), public.fx_sync_register(text), public.fx_products_sync(text, jsonb) from public, anon;
grant execute on function public.fx_products_apply(jsonb), public.fx_sync_register(text) to authenticated;
grant execute on function public.fx_products_sync(text, jsonb) to anon, authenticated;

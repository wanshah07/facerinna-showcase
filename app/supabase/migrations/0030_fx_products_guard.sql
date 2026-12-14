-- A reading of the registry that would take out more than a third of the products it filed before (and more than
-- ten) is refused: that is a registry read gone wrong (a tab cut short, a filter left on), not FACERINNA withdrawing
-- most of its range overnight. Nothing is changed; an admin can still remove products by hand.
create or replace function public.fx__products_apply(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n_new int := 0; n_changed int := 0; n_gone int := 0; total int; had int; would int;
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
  select count(*) into had from public.fx_items where kind = 'product' and source_key is not null;
  select count(*) into would from public.fx_items i where i.kind = 'product' and i.source_key is not null
    and not exists (select 1 from fx_reg g where g.k = i.source_key);
  if would > 10 and would * 3 > had then
    raise exception 'This reading would take out % of % products, so nothing was changed. Check the registry, or remove products by hand.', would, had;
  end if;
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
revoke execute on function public.fx__products_apply(jsonb) from public, anon, authenticated;

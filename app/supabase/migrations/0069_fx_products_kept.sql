-- The product list never loses a product by itself. Runs after 0068.
--
-- The nightly update from the registry took out every product that was not in that night's reading. A reading can be a part of the list (the
-- registry's combined tab is rebuilt now and then), and then products were lost with the report codes an admin had written on them.
--
--   fx_items.missing_since   since when a product that came from the registry has not been in it; null while it is there. The update sets and
--                            clears it. Only an admin takes a product out, by hand.
--   fx__products_apply()     marks and unmarks, and deletes nothing. A product whose key changed (it was filed under its SKU and has a
--                            notification number now, or a new number) keeps its record: the one with the same SKU and name, when there is
--                            exactly one on each side. One line in Activity says what an update did.
--   fx_log_item_new          "work.add" is written after a record was really added. It was written before, for every product, every night,
--                            whether it was new or not.
--   fx_digest_counts()       one more number for the daily mail: products that went missing in the last 24 hours

alter table public.fx_items add column missing_since timestamptz;
comment on column public.fx_items.missing_since is 'Products from the registry only: since when the registry has not listed it. Set and cleared by fx__products_apply.';

create or replace function public.fx_guard_item() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare l jsonb;
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now();
  else
    new.id := old.id; new.kind := old.kind; new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  new.updated_by := auth.uid(); new.updated_at := now(); new.title := btrim(new.title);
  -- only a product that came from the registry can be missing from it
  if new.kind <> 'product' or new.source_key is null then new.missing_since := null; end if;
  -- a link is a label and an https address, nothing else: no javascript:, no data:
  for l in select * from jsonb_array_elements(new.links) loop
    if jsonb_typeof(l) <> 'object' or coalesce(l ->> 'url', '') !~ '^https://[^\s<>"'']+$' or length(l ->> 'url') > 1000 or length(coalesce(l ->> 'label', '')) > 200 then
      raise exception 'A link must be an https address.';
    end if;
  end loop;
  if jsonb_array_length(new.links) > 30 then raise exception 'At most 30 links on one record.'; end if;
  return new;
end;
$$;

create function public.fx_log_item_new() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin perform public.fx_log('work.add', new.kind, jsonb_build_object('id', new.id)); return null; end;
$$;
revoke execute on function public.fx_log_item_new() from public, anon, authenticated;
create trigger fx_log_item_new after insert on public.fx_items for each row execute function public.fx_log_item_new();

create or replace function public.fx__products_apply(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n_new int := 0; n_changed int := 0; n_gone int := 0; n_back int := 0; total int; had int; would int;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'The registry reading is not a list.'; end if;
  total := jsonb_array_length(p_rows);
  if total = 0 then raise exception 'The registry reading is empty: nothing was changed.'; end if;
  if total > 3000 then raise exception 'The registry reading is too long.'; end if;
  drop table if exists pg_temp.fx_reg;
  create temp table fx_reg on commit drop as
  select distinct on (k) k, left(nm, 300) as title, st, left(sm, 8000) as summary, sku from (
    select left(btrim(r ->> 'key'), 200) as k, btrim(coalesce(r ->> 'name', '')) as nm, lower(btrim(coalesce(r ->> 'sku', ''))) as sku,
      case upper(btrim(coalesce(r ->> 'status', ''))) when 'APPROVED' then 'Active' when 'RENEWED' then 'Active'
        when 'DENOTIFIED' then 'Discontinued' when 'CANCELLED' then 'Discontinued' else 'Coming' end as st,
      concat_ws(E'\n',
        'SKU: ' || nullif(btrim(r ->> 'sku'), ''), 'NPRA notification: ' || nullif(btrim(r ->> 'notNo'), ''),
        'Registry status: ' || nullif(btrim(r ->> 'status'), ''), 'Product status: ' || nullif(btrim(r ->> 'productStatus'), ''),
        'Notification expiry: ' || nullif(btrim(r ->> 'expiry'), ''), 'Halal ID: ' || nullif(btrim(r ->> 'halalNo'), '')) as sm
    from jsonb_array_elements(p_rows) r
  ) x where coalesce(k, '') <> '' and nm <> '';
  if not exists (select 1 from fx_reg) then raise exception 'The registry reading has no products: nothing was changed.'; end if;

  -- the same product under a new key keeps its record, and with it the report codes: one on each side with that SKU and name, or it is not followed
  with gone as (
    select i.id, lower(i.title) as t, lower(btrim(coalesce(substring(i.summary from '(?:^|\n)SKU: ([^\n]*)'), ''))) as s
      from public.fx_items i where i.kind = 'product' and i.source_key is not null and not exists (select 1 from fx_reg g where g.k = i.source_key)
  ), fresh as (
    select g.k, lower(g.title) as t, g.sku as s from fx_reg g where not exists (select 1 from public.fx_items i where i.kind = 'product' and i.source_key = g.k)
  ), pairs as (
    select (array_agg(o.id))[1] as id, min(f.k) as k from gone o join fresh f on f.t = o.t and f.s = o.s group by o.t, o.s having count(*) = 1
  )
  update public.fx_items i set source_key = p.k from pairs p where i.id = p.id;

  -- most of the list gone at once is a reading gone wrong: said, and nothing is changed. What is missing already is not counted again
  select count(*) into had from public.fx_items where kind = 'product' and source_key is not null and missing_since is null;
  select count(*) into would from public.fx_items i where i.kind = 'product' and i.source_key is not null and i.missing_since is null
    and not exists (select 1 from fx_reg g where g.k = i.source_key);
  if would > 10 and would * 3 > had then
    raise exception 'This reading is without % of % products, so nothing was changed. Check the registry, then update again.', would, had;
  end if;

  select count(*) into n_back from public.fx_items i join fx_reg g on g.k = i.source_key where i.kind = 'product' and i.missing_since is not null;
  with up as (
    insert into public.fx_items (kind, source_key, title, category, status, summary)
    select 'product', k, title, 'MYRA registry', st, summary from fx_reg
    -- the report codes an admin wrote on a product are its own, not the registry's: they are kept
    on conflict (kind, source_key) do update set title = excluded.title, category = excluded.category, status = excluded.status, missing_since = null,
      summary = concat_ws(E'\n', excluded.summary, (regexp_match(public.fx_items.summary, '(?:^|\n)(Report codes: [^\n]*)'))[1])
      where public.fx_items.missing_since is not null
         or (public.fx_items.title, public.fx_items.category, public.fx_items.status, public.fx_items.summary)
            is distinct from (excluded.title, excluded.category, excluded.status,
              concat_ws(E'\n', excluded.summary, (regexp_match(public.fx_items.summary, '(?:^|\n)(Report codes: [^\n]*)'))[1]))
    returning (xmax = 0) as fresh
  ) select count(*) filter (where fresh), count(*) filter (where not fresh) into n_new, n_changed from up;
  n_changed := greatest(n_changed - n_back, 0);
  update public.fx_items i set missing_since = now() where i.kind = 'product' and i.source_key is not null and i.missing_since is null
    and not exists (select 1 from fx_reg g where g.k = i.source_key);
  get diagnostics n_gone = row_count;

  if n_new + n_changed + n_gone + n_back > 0 then
    perform public.fx_log('products.update', 'product', jsonb_build_object('added', n_new, 'changed', n_changed, 'missing', n_gone, 'back', n_back));
  end if;
  -- "removed" is for a page or a script from before this: nothing is
  return jsonb_build_object('total', (select count(*) from fx_reg), 'added', n_new, 'changed', n_changed, 'missing', n_gone, 'back', n_back, 'removed', 0);
end;
$$;
revoke execute on function public.fx__products_apply(jsonb) from public, anon, authenticated;

create or replace function public.fx_digest_counts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with ends as (
    select public.fx__expiry(summary) - (now() at time zone 'Asia/Kuala_Lumpur')::date as days
      from public.fx_items where kind = 'product' and status = 'Active'
  )
  select jsonb_build_object(
    'reaction',    (select count(*) from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id where r.status = 'open' and not e.is_test),
    'ticket',      (select count(*) from public.fx_enrolments where status = 'submitted' and not is_test),
    'data',        (select count(*) from public.fx_data_requests where status = 'open'),
    'staff',       (select count(*) from public.fx_profiles where wants_staff and role = 'public' and status = 'active'),
    'doctor',      (select count(*) from public.fx_doctors where status = 'pending') + (select count(*) from public.fx_forms where review = 'pending'),
    'clinic',      (select count(*) from public.fx_clinics where review = 'pending'),
    'testimonial', (select count(*) from public.fx_testimonials where status = 'pending'),
    'study',       (select count(*) from public.fx_study_requests),
    'report',      (select count(*) from public.fx_vault_requests where status = 'pending'),
    'failures',    (select count(*) from public.fx_job_failures where at > now() - interval '24 hours'),
    -- whole hours since the newest completed backup; null when none has ever reported
    'backup_hours', (select floor(extract(epoch from (now() - max(at))) / 3600) from public.fx_backup_log where action = 'report' and ok is true),
    'products_hours', (select floor(extract(epoch from (now() - last_ok)) / 3600) from public.fx_sync_keys where name = 'myra'),
    'expiring',    (select count(*) from ends where days <= 90),
    'expiry_today', (select count(*) from ends where days in (90, 60, 30, 14, 7, 1, 0)),
    'faults',      (select count(distinct page) from public.fx_faults where last_at > now() - interval '24 hours'),
    'missing',     (select count(*) from public.fx_items where kind = 'product' and missing_since > now() - interval '24 hours')
  );
$$;
revoke execute on function public.fx_digest_counts() from public, anon, authenticated;
grant execute on function public.fx_digest_counts() to service_role;

-- checks itself while it is applied, and stops the whole migration if something is wrong. Everything the check writes is undone.
do $$
declare v jsonb; n int; old int; x record; bad text[] := '{}'; was jsonb := public.fx_digest_counts();
  r1 jsonb := '{"key":"T-1","sku":"S1","name":"Selftest one","status":"APPROVED","notNo":"T-1"}'; r2 jsonb := '{"key":"sku:S2|Selftest two","sku":"S2","name":"Selftest two","status":"PENDING"}';
  r3 jsonb := '{"key":"T-3","sku":"S3","name":"Selftest three","status":"APPROVED","notNo":"T-3"}';
begin
  begin
    update public.fx_items set source_key = null where kind = 'product';   -- what is really there stands aside until this is undone
    select count(*) into old from public.fx_audit where action = 'work.add';
    v := public.fx__products_apply(jsonb_build_array(r1, r2, r3));
    if (v ->> 'added')::int <> 3 then bad := bad || 'added'::text; end if;
    v := public.fx__products_apply(jsonb_build_array(r1, r2, r3)); select count(*) into n from public.fx_audit where action = 'work.add';
    if (v ->> 'changed')::int <> 0 or n <> old + 3 then bad := bad || 'an update that changes nothing is written down as new'::text; end if;
    update public.fx_items set summary = summary || E'\nReport codes: ABC' where source_key in ('T-3', 'sku:S2|Selftest two');
    v := public.fx__products_apply(jsonb_build_array(r1, r2));
    select * into x from public.fx_items where source_key = 'T-3';
    if (v ->> 'missing')::int <> 1 or x.missing_since is null or x.summary !~ 'Report codes: ABC' or (public.fx_digest_counts() ->> 'missing')::int <> 1 then bad := bad || 'a product that is not in the reading is kept and marked'::text; end if;
    v := public.fx__products_apply(jsonb_build_array(r1, r2)); if (v ->> 'missing')::int <> 0 then bad := bad || 'marked once'::text; end if;
    v := public.fx__products_apply(jsonb_build_array(r1, r2 || '{"key":"T-2","notNo":"T-2","status":"APPROVED"}', r3));
    if (v ->> 'back')::int <> 1 or (v ->> 'added')::int <> 0 or (v ->> 'changed')::int <> 1 or exists (select 1 from public.fx_items where source_key is not null and kind = 'product' and missing_since is not null)
      or not exists (select 1 from public.fx_items where source_key = 'T-2' and summary ~ 'Report codes: ABC') then bad := bad || 'one that is back, and one with a new number, keep their record'::text; end if;
    raise exception using errcode = 'P0999';
  exception when sqlstate 'P0999' then null; end;
  if public.fx_digest_counts() <> was then bad := bad || 'something was left behind'::text; end if;
  if cardinality(bad) > 0 then raise exception '0069 check failed: %', array_to_string(bad, '; '); end if;
end;
$$;

-- The main page, editable from the portal. One row per section of the page (hero, the range, hero products,
-- clinical evidence, gallery, clinic activation, events strip, footer, extra sections). A section with no row,
-- or a row that is not live, shows what the page's own code has, so nothing changes on the public page until
-- someone with the Content area switches a section on.

create table public.fx_site (
  key text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  live boolean not null default false,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 400000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create function public.fx_touch_site() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid();
  perform public.fx_log(case when tg_op = 'UPDATE' and old.live is distinct from new.live
                             then case when new.live then 'site.live' else 'site.off' end
                             else 'site.save' end,
                        new.key, jsonb_build_object('live', new.live));
  return new;
end;
$$;
create trigger fx_touch_site before insert or update on public.fx_site
  for each row execute function public.fx_touch_site();

create function public.fx_log_site_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.fx_log('site.reset', old.key, null);
  return old;
end;
$$;
create trigger fx_log_site_gone before delete on public.fx_site
  for each row execute function public.fx_log_site_gone();
revoke execute on function public.fx_touch_site(), public.fx_log_site_gone() from public, anon, authenticated;

alter table public.fx_site enable row level security;
-- Visitors (the public page) read only what is switched on.
create policy fx_site_read_anon on public.fx_site for select to anon using (live);
create policy fx_site_read on public.fx_site for select to authenticated using (live or public.fx_can('content'));
create policy fx_site_add on public.fx_site for insert to authenticated with check (public.fx_can('content'));
create policy fx_site_change on public.fx_site for update to authenticated
  using (public.fx_can('content')) with check (public.fx_can('content'));
create policy fx_site_remove on public.fx_site for delete to authenticated using (public.fx_can('content'));
revoke all on public.fx_site from anon, authenticated;
grant select on public.fx_site to anon;
grant select, insert, update, delete on public.fx_site to authenticated;

-- Pictures for the page. This bucket is PUBLIC on purpose: everything in it is shown on the public page.
-- Pictures and the gallery's PDFs; only staff with the Content area may add or remove them. Never put patient photographs here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-site', 'fx-site', true, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy fx_site_pic_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fx-site' and public.fx_can('content'));
create policy fx_site_pic_list on storage.objects for select to authenticated
  using (bucket_id = 'fx-site' and public.fx_can('content'));
create policy fx_site_pic_remove on storage.objects for delete to authenticated
  using (bucket_id = 'fx-site' and public.fx_can('content'));

-- Whole pages that only FACERINNA staff and admins may open: the two benchmark pages.
-- They used to be published on the public site, where anyone with the address could read them. They are kept
-- here instead and shown inside the portal's reports page, to active staff and admins only. A member, a doctor
-- (a member with an approved fx_doctors row: their profile role is still 'public') and a visitor read nothing.
-- The page itself is not in this file, in the repository or in the portal's build: an admin uploads it from the
-- reports page, and it is stored as one row of text.
create table public.fx_private_pages (
  key text primary key check (key in ('benchmark', 'benchmark_anon')),
  html text not null check (length(btrim(html)) > 0 and octet_length(html) <= 1048576),   -- one self-contained page, 1 MB at most
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.fx_private_pages enable row level security;
create policy fx_private_pages_read on public.fx_private_pages for select to authenticated using (public.fx_is_staff());
create policy fx_private_pages_add on public.fx_private_pages for insert to authenticated with check (public.fx_is_admin());
create policy fx_private_pages_edit on public.fx_private_pages for update to authenticated using (public.fx_is_admin()) with check (public.fx_is_admin());
create policy fx_private_pages_remove on public.fx_private_pages for delete to authenticated using (public.fx_is_admin());
revoke all on public.fx_private_pages from anon, public, authenticated;   -- then only the four the policies above speak of
grant select, insert, update, delete on public.fx_private_pages to authenticated;

-- Who replaced a page and when is set here, never by the browser, and written to the audit log (the key and the
-- size only, never the page).
create function public.fx_private_pages_stamp() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.key <> old.key then raise exception 'A stored page keeps its key.'; end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  insert into public.fx_audit (actor, action, target, detail)
    values (auth.uid(), 'private_page.' || (case when tg_op = 'INSERT' then 'added' else 'replaced' end), new.key, jsonb_build_object('bytes', octet_length(new.html)));
  return new;
end;
$$;
create trigger fx_private_pages_stamp before insert or update on public.fx_private_pages for each row execute function public.fx_private_pages_stamp();
revoke execute on function public.fx_private_pages_stamp() from public, anon, authenticated;

/* A self-check to run by hand in the SQL editor after this migration. It acts as three existing accounts (one
   admin, one staff member, one guest) and as a visitor, with a made-up page, and then throws everything away: the
   last line raises on purpose, which rolls the whole block back, so a page already stored is left as it was. Read
   the RESULTS line; every item should say ok.

do $$
declare
  adm uuid; stf uuid; mem uuid; r text[] := '{}'; n int;
begin
  select id into adm from public.fx_profiles where role = 'admin' and status = 'active' order by created_at limit 1;
  select id into stf from public.fx_profiles where role = 'staff' and status = 'active' order by created_at limit 1;
  select id into mem from public.fx_profiles where role = 'public' and status = 'active' order by created_at limit 1;
  if adm is null or stf is null or mem is null then raise exception 'RESULTS cannot run: needs one active admin, one active staff member and one active guest account'; end if;

  -- as the admin: writes
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  insert into public.fx_private_pages (key, html) values ('benchmark_anon', '<!doctype html><title>SELF-CHECK</title><p>Not a real page.</p>')
    on conflict (key) do update set html = excluded.html;
  select count(*) into n from public.fx_private_pages where key = 'benchmark_anon' and html like '%SELF-CHECK%' and updated_by = adm;
  r := r || (case when n = 1 then 'ok admin writes, stamped' else 'FAIL admin write' end)::text;
  begin
    insert into public.fx_private_pages (key, html) values ('something_else', '<p>x</p>');
    r := r || 'FAIL an unknown key was accepted'::text;
  exception when check_violation then r := r || 'ok only the two keys'::text; end;
  begin
    update public.fx_private_pages set html = repeat('x', 1048577) where key = 'benchmark_anon';
    r := r || 'FAIL a page over 1 MB was accepted'::text;
  exception when check_violation then r := r || 'ok over 1 MB is refused'::text; end;
  reset role;
  select count(*) into n from public.fx_audit where action like 'private_page.%' and target = 'benchmark_anon' and actor = adm and not (detail ? 'html');
  r := r || (case when n >= 1 then 'ok the change is logged without the page' else 'FAIL not logged' end)::text;

  -- a visitor is refused outright
  set local role anon;
  begin
    select count(*) into n from public.fx_private_pages;
    r := r || 'FAIL visitor read the table'::text;
  exception when insufficient_privilege then r := r || 'ok visitor refused'::text; end;
  begin
    insert into public.fx_private_pages (key, html) values ('benchmark', '<p>x</p>');
    r := r || 'FAIL visitor wrote'::text;
  exception when insufficient_privilege then r := r || 'ok visitor cannot write'::text; end;
  reset role;

  -- an active member (a doctor is one of these) reads nothing and writes nothing
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_private_pages;
  r := r || (case when n = 0 then 'ok member reads 0 rows' else 'FAIL member read ' || n end)::text;
  begin
    insert into public.fx_private_pages (key, html) values ('benchmark', '<p>x</p>') on conflict (key) do nothing;
    r := r || 'FAIL member wrote'::text;
  exception when others then r := r || 'ok member cannot write'::text; end;
  update public.fx_private_pages set html = '<p>member</p>';
  get diagnostics n = row_count;
  r := r || (case when n = 0 then 'ok member changes 0 rows' else 'FAIL member changed ' || n end)::text;
  delete from public.fx_private_pages;
  get diagnostics n = row_count;
  r := r || (case when n = 0 then 'ok member removes 0 rows' else 'FAIL member removed ' || n end)::text;
  reset role;

  -- staff read, and cannot write
  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_private_pages where key = 'benchmark_anon' and html like '%SELF-CHECK%';
  r := r || (case when n = 1 then 'ok staff reads' else 'FAIL staff cannot read' end)::text;
  begin
    insert into public.fx_private_pages (key, html) values ('benchmark', '<p>staff</p>');
    r := r || 'FAIL staff added'::text;
  exception when others then r := r || 'ok staff cannot add'::text; end;
  update public.fx_private_pages set html = '<p>staff</p>' where key = 'benchmark_anon';
  get diagnostics n = row_count;
  r := r || (case when n = 0 then 'ok staff changes 0 rows' else 'FAIL staff changed ' || n end)::text;
  delete from public.fx_private_pages where key = 'benchmark_anon';
  get diagnostics n = row_count;
  r := r || (case when n = 0 then 'ok staff removes 0 rows' else 'FAIL staff removed ' || n end)::text;
  reset role;
  select count(*) into n from public.fx_private_pages where key = 'benchmark_anon' and html like '%SELF-CHECK%';
  r := r || (case when n = 1 then 'ok the page is as the admin left it' else 'FAIL the page changed' end)::text;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $$;
*/

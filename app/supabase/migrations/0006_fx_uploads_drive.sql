-- Photographs can be kept in a Google Drive folder instead of this project's storage. The browser cannot
-- write to Drive, so a small Apps Script (tools/case-photos.gs) does it: it checks the person's sign-in with
-- this project, checks the ticket is theirs, files the photograph in a private folder and records its Drive id
-- here. Reading goes back through the same script, which asks this database whether the reader may see the row.
alter table public.fx_uploads add column drive_id text unique check (drive_id ~ '^[A-Za-z0-9_-]{20,100}$');
alter table public.fx_uploads add constraint fx_uploads_one_place check (path is null or drive_id is null);
alter table public.fx_uploads drop constraint fx_uploads_check;
alter table public.fx_uploads add constraint fx_uploads_check check (path is not null or drive_id is not null or length(btrim(note)) > 0);

-- Where that script lives. Empty means: keep photographs in this project's private storage, as before.
insert into public.fx_content (key, value, is_public) values ('uploads.drive_url', '""'::jsonb, true) on conflict (key) do nothing;

-- Every member's sign-in token is sent to this address when they add or open a photograph, so only an admin
-- may set it, and only to a Google Apps Script web app.
create function public.fx_guard_drive_url() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.key <> 'uploads.drive_url' then return new; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then
    raise exception 'Only an admin can change where photographs are kept.';
  end if;
  if jsonb_typeof(new.value) <> 'string' or not ((new.value #>> '{}') = '' or (new.value #>> '{}') ~ '^https://script\.google\.com/macros/s/[A-Za-z0-9_-]{20,200}/exec$') then
    raise exception 'That is not a Google Apps Script web app address (it ends in /exec).';
  end if;
  return new;
end;
$$;
create trigger fx_guard_drive_url before insert or update on public.fx_content for each row execute function public.fx_guard_drive_url();
revoke execute on function public.fx_guard_drive_url() from public, anon, authenticated;

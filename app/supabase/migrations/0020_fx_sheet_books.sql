-- Events and Training and slides each get a Google Sheets workbook of their own, shown and edited in the portal
-- like Brand Activation, through the same script (tools/activation-sheet.gs). The script opens a workbook only if
-- its id is saved here, so these two settings are an admin's alone to change, and only staff can read them.
insert into public.fx_content (key, value, is_public) values
  ('events.sheet_id', '""'::jsonb, false), ('training.sheet_id', '""'::jsonb, false)
on conflict (key) do nothing;

create function public.fx_guard_sheet_ids() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.key not in ('events.sheet_id', 'training.sheet_id') then return new; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then
    raise exception 'Only an admin can connect a workbook.';
  end if;
  if jsonb_typeof(new.value) <> 'string' or not ((new.value #>> '{}') = '' or (new.value #>> '{}') ~ '^[A-Za-z0-9_-]{25,80}$') then
    raise exception 'That is not a Google Sheets workbook id.';
  end if;
  return new;
end;
$$;
create trigger fx_guard_sheet_ids before insert or update on public.fx_content for each row execute function public.fx_guard_sheet_ids();
revoke execute on function public.fx_guard_sheet_ids() from public, anon, authenticated;

-- and they join the settings that cannot be renamed onto, removed or re-exposed
create or replace function public.fx_protect_content_keys() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.key is distinct from old.key then
    raise exception 'A content key cannot be renamed.';
  end if;
  if old.key in ('uploads.drive_url', 'auth.turnstile_site_key', 'activation.sheet_url', 'events.sheet_id', 'training.sheet_id') then
    if tg_op = 'DELETE' then raise exception 'This setting cannot be removed. Empty it instead.'; end if;
    if new.is_public is distinct from old.is_public then raise exception 'Who can read this setting cannot be changed.'; end if;
    if new.value is distinct from old.value and auth.uid() is not null and not public.fx_is_admin() then
      raise exception 'Only an admin can change this setting.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

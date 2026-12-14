-- People: which tabs of the brand activation workbook list which kind of person. The People page shows those
-- tabs themselves (the workbook stays the one copy); only an admin chooses them.
insert into public.fx_content (key, value, is_public) values ('people.tabs', '{}'::jsonb, false) on conflict (key) do nothing;

create or replace function public.fx_protect_content_keys() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.key is distinct from old.key then
    raise exception 'A content key cannot be renamed.';
  end if;
  if old.key in ('uploads.drive_url', 'auth.turnstile_site_key', 'activation.sheet_url', 'events.sheet_id', 'training.sheet_id', 'people.tabs') then
    if tg_op = 'DELETE' then raise exception 'This setting cannot be removed. Empty it instead.'; end if;
    if new.is_public is distinct from old.is_public then raise exception 'Who can read this setting cannot be changed.'; end if;
    if new.value is distinct from old.value and auth.uid() is not null and not public.fx_is_admin() then
      raise exception 'Only an admin can change this setting.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

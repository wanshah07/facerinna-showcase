-- The Brand Activation workbook is shown and edited in the portal through a small Apps Script
-- (tools/activation-sheet.gs). Its address is kept here. Every staff member's sign-in token is sent to that
-- address, so only an admin may set it, only to a Google Apps Script web app, and only staff can read it.
insert into public.fx_content (key, value, is_public) values ('activation.sheet_url', '""'::jsonb, false) on conflict (key) do nothing;

create function public.fx_guard_activation_url() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.key <> 'activation.sheet_url' then return new; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then
    raise exception 'Only an admin can change the brand activation sheet address.';
  end if;
  if jsonb_typeof(new.value) <> 'string' or not ((new.value #>> '{}') = '' or (new.value #>> '{}') ~ '^https://script\.google\.com/macros/s/[A-Za-z0-9_-]{20,200}/exec$') then
    raise exception 'That is not a Google Apps Script web app address (it ends in /exec).';
  end if;
  return new;
end;
$$;
create trigger fx_guard_activation_url before insert or update on public.fx_content for each row execute function public.fx_guard_activation_url();
revoke execute on function public.fx_guard_activation_url() from public, anon, authenticated;

-- and it joins the settings that cannot be renamed onto, removed or re-exposed
create or replace function public.fx_protect_content_keys() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.key is distinct from old.key then
    raise exception 'A content key cannot be renamed.';
  end if;
  if old.key in ('uploads.drive_url', 'auth.turnstile_site_key', 'activation.sheet_url') then
    if tg_op = 'DELETE' then raise exception 'This setting cannot be removed. Empty it instead.'; end if;
    if new.is_public is distinct from old.is_public then raise exception 'Who can read this setting cannot be changed.'; end if;
    if new.value is distinct from old.value and auth.uid() is not null and not public.fx_is_admin() then
      raise exception 'Only an admin can change this setting.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

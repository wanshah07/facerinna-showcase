-- The reset e-mail can carry a 6-digit code as well as its link. Runs after 0065.
--   auth.reset_code   true once the "Reset password" e-mail of the log in service shows its code ({{ .Token }} in the template):
--                     the "Forgot password" page then offers six boxes for it. false, to begin with: the link only, as before.
-- It is public because that page is read by somebody who is not logged in, and it says nothing but yes or no. Only an admin
-- changes it, under Content, and the change is kept in the activity log. No table, no personal data.
insert into public.fx_content (key, value, is_public) values ('auth.reset_code', 'false'::jsonb, true) on conflict (key) do nothing;

create function public.fx_guard_reset_code() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.key = 'auth.reset_code' then raise exception 'This setting cannot be removed. Switch it off instead.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.key is distinct from old.key and 'auth.reset_code' in (old.key, new.key) then raise exception 'A content key cannot be renamed.'; end if;
  if new.key <> 'auth.reset_code' then return new; end if;
  if new.value not in ('true'::jsonb, 'false'::jsonb) then raise exception 'Choose on or off.'; end if;
  if not new.is_public then raise exception 'This setting is read by the log in page, so it is public.'; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then raise exception 'Only an admin can change how a password is reset.'; end if;
  perform public.fx_log('auth.reset_code', 'auth.reset_code', jsonb_build_object('on', new.value));
  return new;
end;
$$;
create trigger fx_guard_reset_code before insert or update or delete on public.fx_content for each row execute function public.fx_guard_reset_code();
revoke execute on function public.fx_guard_reset_code() from public, anon, authenticated;

-- checks itself: run `select public.fx_reset_code_selftest();` once after applying, then drop it
create function public.fx_reset_code_selftest() returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare r text[] := '{}'; failed boolean;
begin
  r := r || (select case when value = 'false' and is_public then 'ok off to begin with, and public' else 'FAIL starts as ' || value::text end from public.fx_content where key = 'auth.reset_code')::text;
  failed := false; begin update public.fx_content set value = '"yes"'::jsonb where key = 'auth.reset_code'; exception when others then failed := true; end;
  r := r || (case when failed then 'ok only true or false' else 'FAIL took a word' end)::text;
  failed := false; begin update public.fx_content set is_public = false where key = 'auth.reset_code'; exception when others then failed := true; end;
  r := r || (case when failed then 'ok stays public' else 'FAIL was made private' end)::text;
  failed := false; begin delete from public.fx_content where key = 'auth.reset_code'; exception when others then failed := true; end;
  r := r || (case when failed and exists (select 1 from public.fx_content where key = 'auth.reset_code') then 'ok cannot be removed' else 'FAIL was removed' end)::text;
  update public.fx_content set value = 'false'::jsonb where key = 'auth.reset_code';
  return r;
end;
$$;
revoke execute on function public.fx_reset_code_selftest() from public, anon, authenticated;

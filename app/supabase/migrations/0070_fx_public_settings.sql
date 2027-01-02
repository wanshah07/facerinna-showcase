-- Signed out, only the settings a signed-out page needs. Runs after 0069.
--
-- fx_content is the one table of settings anybody may read from, and "is_public" let all of its public rows be read without signing in: the
-- consent wordings, where the photo script is, how each server job is run. None of it is a secret, and none of it is anybody's business
-- who has no account. What is needed before signing in: the privacy notice and who keeps it (privacy.html), the check against robots and
-- whether a code resets a password (the log in pages). A member reads the same rows as before (fx_content_read).
alter policy fx_content_read_anon on public.fx_content
  using (is_public and (key like 'pdpa.%' or key in ('auth.turnstile_site_key', 'auth.reset_code')));

do $$
declare n int; m int;
begin
  begin
    insert into public.fx_content (key, value, is_public) values ('pdpa.selftest_0070', '"x"', true), ('uploads.selftest_0070', '"x"', true), ('pdpa.selftest_0070_kept', '"x"', false);
    set local role anon;
    select count(*) filter (where key like 'pdpa.selftest_0070%'), count(*) filter (where key !~ '^pdpa\.' and key not in ('auth.turnstile_site_key', 'auth.reset_code')) into n, m from public.fx_content;
    reset role;
    raise exception using errcode = 'P0999';
  exception when sqlstate 'P0999' then null; end;
  if n is distinct from 1 or m is distinct from 0 then raise exception '0070 check failed: % and %', n, m; end if;
end;
$$;

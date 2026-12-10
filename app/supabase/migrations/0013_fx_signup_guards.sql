-- Cloudflare Turnstile (the "are you a person" check on log in, sign up and forgotten password). The SITE key is
-- public by design and is shown to every visitor, so it sits in fx_content where the log in page can read it.
-- The SECRET key never comes here: it is entered in Supabase (Authentication > Attack protection), which then
-- checks every token itself. Empty means no check is shown.
insert into public.fx_content (key, value, is_public) values ('auth.turnstile_site_key', '""'::jsonb, true) on conflict (key) do nothing;

-- A wrong key would stop everyone logging in once Supabase requires the check, so only an admin may set it,
-- and only to something shaped like a Turnstile site key.
create function public.fx_guard_turnstile_key() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.key <> 'auth.turnstile_site_key' then return new; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then
    raise exception 'Only an admin can change the Turnstile site key.';
  end if;
  if jsonb_typeof(new.value) <> 'string' or not ((new.value #>> '{}') = '' or (new.value #>> '{}') ~ '^0x[A-Za-z0-9_-]{10,80}$') then
    raise exception 'That does not look like a Turnstile site key (it starts with 0x).';
  end if;
  return new;
end;
$$;
create trigger fx_guard_turnstile_key before insert or update on public.fx_content for each row execute function public.fx_guard_turnstile_key();
revoke execute on function public.fx_guard_turnstile_key() from public, anon, authenticated;

-- A guest ticks the privacy notice (PDPA), the cookie notice and the terms before signing up. The ticks travel
-- with the sign-up as account metadata, which the person can still change afterwards, so the record is copied
-- into their profile when it is made and kept there: nobody, the person included, can change it afterwards.
alter table public.fx_profiles add column agreed jsonb check (agreed is null or jsonb_typeof(agreed) = 'object');

create function public.fx_take_agreed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare a jsonb;
begin
  select u.raw_user_meta_data -> 'agreed' into a from auth.users u where u.id = new.id;
  if a is not null and jsonb_typeof(a) = 'object'
     and jsonb_typeof(a -> 'privacy') = 'string' and jsonb_typeof(a -> 'cookies') = 'string' and jsonb_typeof(a -> 'terms') = 'string' then
    new.agreed := jsonb_build_object('privacy', a ->> 'privacy', 'cookies', a ->> 'cookies', 'terms', a ->> 'terms',
                                     'lang', left(coalesce(a ->> 'lang', ''), 5), 'recorded', now());
  else
    new.agreed := null;
  end if;
  return new;
end;
$$;
create trigger fx_take_agreed before insert on public.fx_profiles for each row execute function public.fx_take_agreed();

create function public.fx_keep_agreed() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.agreed := old.agreed;
  return new;
end;
$$;
create trigger fx_keep_agreed before update on public.fx_profiles for each row execute function public.fx_keep_agreed();
revoke execute on function public.fx_take_agreed(), public.fx_keep_agreed() from public, anon, authenticated;

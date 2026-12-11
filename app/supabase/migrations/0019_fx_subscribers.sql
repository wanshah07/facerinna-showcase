-- The Subscribe section of the main page: e-mail addresses of people who asked for FACERINNA's news.
-- A visitor is not logged in, so the address comes in through one function that checks it; nobody but an
-- admin can read, change or remove the list.
create table public.fx_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) <= 160
    and email ~ '^[^[:space:]@<>"]+@[^[:space:]@<>"]+\.[a-z]{2,}$'),
  lang text not null default 'en' check (lang in ('en', 'ms')),
  source text not null default 'main' check (char_length(source) <= 40),
  agreed_at timestamptz not null default now(),   -- when they ticked the consent line
  created_at timestamptz not null default now()
);
alter table public.fx_subscribers enable row level security;
revoke all on public.fx_subscribers from anon, authenticated;
grant select, delete on public.fx_subscribers to authenticated;
create policy fx_subscribers_read on public.fx_subscribers for select to authenticated using (public.fx_is_admin());
create policy fx_subscribers_remove on public.fx_subscribers for delete to authenticated using (public.fx_is_admin());

-- The one way in. It answers the same whether the address is new or already there, so it cannot be used to
-- find out who has subscribed. No more than 200 new addresses are taken in any hour, whoever sends them.
create function public.fx_subscribe(p_email text, p_lang text default 'en', p_agreed boolean default false) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare e text := lower(btrim(coalesce(p_email, '')));
begin
  if p_agreed is not true then raise exception 'Please tick the box to agree first.' using errcode = '22023'; end if;
  if char_length(e) > 160 or e !~ '^[^[:space:]@<>"]+@[^[:space:]@<>"]+\.[a-z]{2,}$' then
    raise exception 'That does not look like an e-mail address.' using errcode = '22023';
  end if;
  if (select count(*) from public.fx_subscribers where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'Too many sign-ups just now. Please try again later.' using errcode = '54000';
  end if;
  insert into public.fx_subscribers (email, lang) values (e, case when p_lang = 'ms' then 'ms' else 'en' end)
  on conflict (email) do nothing;
  return true;
end;
$$;
revoke execute on function public.fx_subscribe(text, text, boolean) from public;
grant execute on function public.fx_subscribe(text, text, boolean) to anon, authenticated;

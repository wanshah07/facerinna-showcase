-- News to the people who subscribed on the main page: an admin writes it in the portal, the booth script sends it
-- (it can send mail; the database cannot). Each subscriber has a private key in their unsubscribe link, and the
-- link takes them off the list with no log in.

alter table public.fx_subscribers add column unsub uuid not null default gen_random_uuid() unique;

create table public.fx_news (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (char_length(btrim(subject)) between 3 and 150),
  body text not null check (char_length(btrim(body)) between 10 and 8000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.fx_news_sent (
  news_id uuid not null references public.fx_news (id) on delete cascade,
  subscriber_id uuid not null references public.fx_subscribers (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (news_id, subscriber_id)
);
alter table public.fx_news enable row level security;
alter table public.fx_news_sent enable row level security;
revoke all on public.fx_news, public.fx_news_sent from anon, authenticated;
grant select, insert, delete on public.fx_news to authenticated;
grant select on public.fx_news_sent to authenticated;
create policy fx_news_read on public.fx_news for select to authenticated using (public.fx_is_admin());
create policy fx_news_add on public.fx_news for insert to authenticated with check (public.fx_is_admin());
create policy fx_news_remove on public.fx_news for delete to authenticated using (public.fx_is_admin());
create policy fx_news_sent_read on public.fx_news_sent for select to authenticated using (public.fx_is_admin());

-- Who still has to get a piece of news, for the script. Admins only; at most 80 at a time (a day's mail allowance).
create function public.fx_news_due(p_news uuid)
returns table (subscriber_id uuid, email text, lang text, unsub uuid, subject text, body text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  return query
  select s.id, s.email, s.lang, s.unsub, n.subject, n.body
    from public.fx_news n cross join public.fx_subscribers s
   where n.id = p_news
     and not exists (select 1 from public.fx_news_sent x where x.news_id = n.id and x.subscriber_id = s.id)
   order by s.agreed_at
   limit 80;
end;
$$;
revoke execute on function public.fx_news_due(uuid) from public, anon;
grant execute on function public.fx_news_due(uuid) to authenticated;

create function public.fx_news_mark(p_news uuid, p_subscriber uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  insert into public.fx_news_sent (news_id, subscriber_id) values (p_news, p_subscriber) on conflict do nothing;
  return true;
end;
$$;
revoke execute on function public.fx_news_mark(uuid, uuid) from public, anon;
grant execute on function public.fx_news_mark(uuid, uuid) to authenticated;

-- The unsubscribe link. Anyone holding the key may use it; it answers the same whether or not the key was known,
-- so it cannot be used to test keys.
create function public.fx_unsubscribe(p_key uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.fx_subscribers where unsub = p_key;
  return true;
end;
$$;
revoke execute on function public.fx_unsubscribe(uuid) from public;
grant execute on function public.fx_unsubscribe(uuid) to anon, authenticated;

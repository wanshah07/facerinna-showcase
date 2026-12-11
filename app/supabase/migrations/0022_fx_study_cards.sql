-- Case studies: every signed-in member sees the card of an open study (its title and one-line summary), but only
-- a person who has been given access can open it: read what taking part involves, and join. Someone without
-- access can ask for it; staff who manage case studies see who asked and grant it with one press.

-- 1. Asking for access. One row per person and study; the name and address are taken from the account, not from
--    what the page sends, and only a confirmed address can ask.
create table public.fx_study_requests (
  study_id uuid not null references public.fx_studies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (study_id, user_id)
);
alter table public.fx_study_requests enable row level security;
create policy fx_requests_staff on public.fx_study_requests for select to authenticated using (public.fx_can('case_studies'));
create policy fx_requests_staff_remove on public.fx_study_requests for delete to authenticated using (public.fx_can('case_studies'));
revoke all on public.fx_study_requests from anon, authenticated;
grant select, delete on public.fx_study_requests to authenticated;

-- 2. The cards. No details here: those still come only from fx_my_studies(), which answers invited people.
create function public.fx_study_cards() returns table (id uuid, code text, title text, summary text, granted boolean, asked boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.id, s.code, s.title, s.summary,
         exists (select 1 from public.fx_study_access a where a.study_id = s.id and a.email = public.fx_my_email()),
         exists (select 1 from public.fx_study_requests r where r.study_id = s.id and r.user_id = auth.uid())
    from public.fx_studies s
   where s.status = 'open'
     and exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status = 'active')
   order by s.created_at desc;
$$;

create function public.fx_ask_access(p_study uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare mail text := public.fx_my_email();
begin
  if mail is null then raise exception 'Confirm your e-mail address first.'; end if;
  if not exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status = 'active') then raise exception 'Your account is not active.'; end if;
  if not exists (select 1 from public.fx_studies s where s.id = p_study and s.status = 'open') then raise exception 'That case study is not open.'; end if;
  if (select count(*) from public.fx_study_requests r where r.user_id = auth.uid()) >= 20 then raise exception 'You have asked for many studies already. Please wait for an answer.'; end if;
  insert into public.fx_study_requests (study_id, user_id, email, full_name)
  values (p_study, auth.uid(), mail, coalesce((select full_name from public.fx_profiles where id = auth.uid()), ''))
  on conflict do nothing;
  return true;
end;
$$;

-- 3. Granting: the asker's address joins the study's access list and the request is cleared, in one step.
create function public.fx_grant_access(p_study uuid, p_user uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare mail text;
begin
  if not public.fx_can('case_studies') then raise exception 'Only staff who manage case studies can grant access.'; end if;
  select email into mail from public.fx_study_requests where study_id = p_study and user_id = p_user;
  if mail is null then raise exception 'That request is no longer there.'; end if;
  insert into public.fx_study_access (study_id, email) values (p_study, mail) on conflict do nothing;
  delete from public.fx_study_requests where study_id = p_study and user_id = p_user;
  return true;
end;
$$;
revoke execute on function public.fx_study_cards(), public.fx_ask_access(uuid), public.fx_grant_access(uuid, uuid) from public, anon;
grant execute on function public.fx_study_cards(), public.fx_ask_access(uuid), public.fx_grant_access(uuid, uuid) to authenticated;

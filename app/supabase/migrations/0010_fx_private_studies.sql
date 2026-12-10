-- Case studies are private. Nobody signed out sees one, and a signed-in person sees only the case study
-- they were invited to, by the e-mail address of their account. Staff with the Case studies area invite.

create table public.fx_study_access (
  study_id uuid not null references public.fx_studies (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (study_id, email)
);
create function public.fx_guard_access() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.email := lower(btrim(new.email)); new.added_by := auth.uid(); new.created_at := now();
  perform public.fx_log('study.invite', (select code from public.fx_studies where id = new.study_id), null);
  return new;
end;
$$;
create trigger fx_guard_access before insert on public.fx_study_access for each row execute function public.fx_guard_access();
alter table public.fx_study_access enable row level security;
create policy fx_access_staff on public.fx_study_access for all to authenticated
  using (public.fx_can('case_studies')) with check (public.fx_can('case_studies'));
revoke all on public.fx_study_access from anon, authenticated;
grant select, insert, delete on public.fx_study_access to authenticated;

-- The caller's own address, and only once they have proved it is theirs by confirming it.
create function public.fx_my_email() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
$$;
-- The open case studies this person was invited to. This is the only way a member reads a study.
create function public.fx_my_studies() returns setof public.fx_studies
language sql stable security definer set search_path = public, pg_temp as $$
  select s.* from public.fx_studies s
   where s.status = 'open'
     and exists (select 1 from public.fx_study_access a where a.study_id = s.id and a.email = public.fx_my_email())
     and exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status = 'active');
$$;
revoke execute on function public.fx_guard_access(), public.fx_my_email(), public.fx_my_studies() from public, anon, authenticated;
grant execute on function public.fx_my_studies() to authenticated;

-- The table itself is for staff with the Case studies area. Signed out: nothing at all.
drop policy fx_studies_read_anon on public.fx_studies;
revoke select on public.fx_studies from anon;
drop policy fx_studies_read on public.fx_studies;
create policy fx_studies_read on public.fx_studies for select to authenticated using (public.fx_can('case_studies'));

-- Joining is refused without an invitation, whatever page or request it comes from.
create function public.fx_guard_invited() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.fx_study_access a join auth.users u on lower(u.email) = a.email
                  where a.study_id = new.study_id and u.id = new.user_id and u.email_confirmed_at is not null) then
    raise exception 'This case study is by invitation. Please ask the FACERINNA team.';
  end if;
  return new;
end;
$$;
create trigger fx_guard_invited before insert on public.fx_enrolments for each row execute function public.fx_guard_invited();
revoke execute on function public.fx_guard_invited() from public, anon, authenticated;

-- The welcome line invited everyone to join a case study. Changed only if nobody has edited it.
update public.fx_content set value = to_jsonb('Sign in to your FACERINNA account.'::text)
 where key = 'portal.welcome' and (value #>> '{}') = 'Sign in to join a FACERINNA case study and follow your ticket.';

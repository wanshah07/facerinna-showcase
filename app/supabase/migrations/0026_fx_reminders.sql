-- Visits that are due: what a patient still has to fill in, and reminding them of it.

-- The forms a patient fills in themselves (the rest are the assessor's). The same list as the portal's code
-- (src/lib/instruments.ts, rater 'patient').
create function public.fx_patient_forms() returns text[]
language sql immutable set search_path = public, pg_temp as $$
  select array['itch_nrs', 'sleep_nrs', 'change', 'reaction', 'satisfaction'];
$$;

-- How many of their own forms are waiting: on a ticket that is under way, at a visit whose day has come.
create function public.fx_my_forms_due() returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
    cross join lateral unnest(s.visits) v(visit)
    cross join lateral unnest(s.instruments) i(form)
   where e.user_id = auth.uid() and e.status in ('accepted', 'active') and s.status = 'open'
     and i.form = any (public.fx_patient_forms())
     and coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date) + v.visit <= (now() at time zone 'Asia/Kuala_Lumpur')::date
     and not exists (select 1 from public.fx_assessments a
                      where a.enrolment_id = e.id and a.visit = v.visit and a.instrument = i.form and a.rater = 'patient');
$$;
revoke execute on function public.fx_my_forms_due() from public, anon;
grant execute on function public.fx_my_forms_due() to authenticated;

-- Each reminder sent, so nobody is reminded of the same visit twice in three days, or more than twice in all.
create table public.fx_reminders (
  id bigint generated always as identity primary key,
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  visit int not null check (visit between 0 and 730),
  sent_at timestamptz not null default now(),
  sent_by uuid default auth.uid() references auth.users (id) on delete set null
);
create index fx_reminders_idx on public.fx_reminders (enrolment_id, visit, sent_at);
alter table public.fx_reminders enable row level security;
create policy fx_reminders_read on public.fx_reminders for select to authenticated using (public.fx_can('case_studies'));
revoke all on public.fx_reminders from anon, authenticated;
grant select on public.fx_reminders to authenticated;

-- Who is due a reminder now. Only staff who manage case studies may ask. A visit counts from its day until ten
-- days after; a patient who has filled in all their forms for it is left alone.
create function public.fx_due_reminders()
returns table (enrolment_id uuid, ticket text, study_title text, visit int, due_on date, email text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  return query
  select e.id, e.ticket, s.title, v.visit, d.due, p.email
    from public.fx_enrolments e
    join public.fx_studies s on s.id = e.study_id
    join public.fx_profiles p on p.id = e.user_id and p.status = 'active' and p.email is not null
    cross join lateral unnest(s.visits) v(visit)
    cross join lateral (select coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date) + v.visit as due) d
   where e.status in ('accepted', 'active') and s.status = 'open'
     and d.due <= today and d.due >= today - 10
     and exists (select 1 from unnest(s.instruments) i(form)
                  where i.form = any (public.fx_patient_forms())
                    and not exists (select 1 from public.fx_assessments a
                                     where a.enrolment_id = e.id and a.visit = v.visit and a.instrument = i.form and a.rater = 'patient'))
     and not exists (select 1 from public.fx_reminders r where r.enrolment_id = e.id and r.visit = v.visit and r.sent_at > now() - interval '3 days')
     and (select count(*) from public.fx_reminders r where r.enrolment_id = e.id and r.visit = v.visit) < 2
   order by d.due, e.ticket
   limit 40;
end;
$$;
revoke execute on function public.fx_due_reminders() from public, anon;
grant execute on function public.fx_due_reminders() to authenticated;

create function public.fx_mark_reminded(p_enrolment uuid, p_visit int) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  insert into public.fx_reminders (enrolment_id, visit) values (p_enrolment, p_visit);
  return true;
end;
$$;
revoke execute on function public.fx_mark_reminded(uuid, int) from public, anon;
grant execute on function public.fx_mark_reminded(uuid, int) to authenticated;

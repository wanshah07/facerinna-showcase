-- Safety alerts: a reaction somebody reports is put in front of the people who follow it up.
--
-- Until now a reaction was a warning sign inside one patient's record, seen only when somebody opened that record. This
-- keeps one list of reactions, with who followed each one up and how it ended, and can tell the team by mail.
--
--   fx_reactions             one row per ticket, visit, form and kind of person who filled it in, or per report made between
--                            visits. Nobody writes it from a browser: the functions below do. Removed with the ticket.
--   fx_reaction_from_form    a trigger on fx_assessments: a form that says there is a reaction opens a row, by the same rules
--                            as `flag` in app/src/lib/instruments.ts. Change one, change the other.
--   fx_report_reaction       the participant, the doctor or assessor of the ticket's clinic, or case study staff report one
--   fx_reaction_follow       staff grade it, write what was done and how it ended, and close it; the clinic may grade it and
--                            add its own note, never close it
--   fx_reactions_staff / _clinic / _mine      the three lists
--   fx_reactions_claim / _told                for the fx-mail function (service role) only: each alert is handed over once
--   safety.mail              the switch for the mail, OFF until an admin switches it on. The lists work at once.
--
-- The mail holds a ticket number and a visit, never a name, a symptom or a note. Assessments already there when this is applied are
-- listed as already known: no mail goes out about them.
--
-- Runs after 0054.

-- ---------------------------------------------------------------------------------------------
-- 1. The table
-- ---------------------------------------------------------------------------------------------
create table public.fx_reactions (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  source text not null check (source in ('form_participant', 'form_assessor', 'participant', 'clinic', 'staff')),
  visit int check (visit between 0 and 730),
  instrument text,
  -- short keys, worded by the portal (app/src/lib/reactions.ts). swelling_rash is one question on the reaction form
  what text[] not null check (cardinality(what) between 1 and 12 and what <@ array['stinging', 'redness', 'itching', 'swelling_rash', 'other',
    'swelling', 'rash', 'dryness', 'pimples', 'blisters', 'face_swelling', 'breathing', 'grade_2', 'grade_3', 'grade_4', 'change_5', 'change_6', 'change_7']),
  note text not null default '' check (char_length(note) <= 2000),
  known boolean not null default false,        -- there before the alerts were, or put back from a backup: no mail
  opened_at timestamptz not null default now(),
  opened_by uuid references public.fx_profiles (id) on delete set null,
  corrected_at timestamptz,                    -- the answers behind it were changed to say there is no reaction
  severity text check (severity in ('mild', 'moderate', 'severe', 'serious')),
  severity_at timestamptz, severity_by uuid references public.fx_profiles (id) on delete set null,
  action text[] not null default '{}' check (action <@ array['advice', 'stopped', 'paused', 'clinic', 'doctor', 'hospital', 'none']),
  action_at timestamptz, action_by uuid references public.fx_profiles (id) on delete set null,
  outcome text check (outcome in ('recovered', 'recovering', 'not_recovered', 'lasting', 'not_reaction', 'unknown')),
  staff_note text not null default '' check (char_length(staff_note) <= 2000),
  staff_note_at timestamptz, staff_note_by uuid references public.fx_profiles (id) on delete set null,
  clinic_note text not null default '' check (char_length(clinic_note) <= 2000),
  clinic_note_at timestamptz, clinic_note_by uuid references public.fx_profiles (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'following', 'closed')),
  followed_at timestamptz, followed_by uuid references public.fx_profiles (id) on delete set null,
  closed_at timestamptz, closed_by uuid references public.fx_profiles (id) on delete set null,
  -- the mail: claimed by one run of fx-mail, then sent, or let go when it could not be sent
  claim uuid, claimed_at timestamptz, notified_at timestamptz,
  constraint fx_reactions_form check ((source in ('form_participant', 'form_assessor')) = (instrument is not null and visit is not null)),
  constraint fx_reactions_ended check (status <> 'closed' or outcome is not null)
);
create unique index fx_reactions_one_per_form on public.fx_reactions (enrolment_id, visit, instrument, source) where instrument is not null;
create index fx_reactions_enrolment_idx on public.fx_reactions (enrolment_id);
create index fx_reactions_open_idx on public.fx_reactions (opened_at) where status = 'open';
alter table public.fx_reactions enable row level security;
create policy fx_reactions_staff_read on public.fx_reactions for select to authenticated using ((select public.fx_can('case_studies')));
revoke all on public.fx_reactions from anon, authenticated;
grant select on public.fx_reactions to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. From the forms
-- ---------------------------------------------------------------------------------------------
-- what a form says, as keys; empty when it says there is no reaction. The same rules as `flag` in lib/instruments.ts.
create function public.fx__reaction_what(p_instrument text, p_scores jsonb) returns text[]
language plpgsql immutable set search_path = public, pg_temp as $$
declare w text[] := '{}'; k text; n numeric;
begin
  if p_instrument = 'reaction' then
    foreach k in array array['stinging', 'redness', 'itching', 'swelling'] loop
      if p_scores -> k = '1'::jsonb then w := w || case k when 'swelling' then 'swelling_rash' else k end; end if;
    end loop;
    if exists (select 1 from jsonb_each(p_scores) e where e.value = '1'::jsonb and e.key not in ('stinging', 'redness', 'itching', 'swelling')) then w := w || 'other'::text; end if;
  elsif p_instrument = 'tolerance' and jsonb_typeof(p_scores -> 'grade') = 'number' then
    n := (p_scores ->> 'grade')::numeric;
    if n >= 2 then w := array['grade_' || least(floor(n), 4)]; end if;
  elsif p_instrument = 'change' and jsonb_typeof(p_scores -> 'change') = 'number' then
    n := (p_scores ->> 'change')::numeric;
    if n >= 5 then w := array['change_' || least(floor(n), 7)]; end if;
  end if;
  return w;
end;
$$;
revoke execute on function public.fx__reaction_what(text, jsonb) from public, anon, authenticated;

create function public.fx_reaction_from_form() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare w text[]; r public.fx_reactions; src text := case new.rater when 'assessor' then 'form_assessor' else 'form_participant' end; again boolean; tk text;
begin
  if new.instrument not in ('reaction', 'tolerance', 'change') then return null; end if;
  w := public.fx__reaction_what(new.instrument, new.scores);
  select e.ticket into tk from public.fx_enrolments e where e.id = new.enrolment_id;
  select * into r from public.fx_reactions x
   where x.enrolment_id = new.enrolment_id and x.visit = new.visit and x.instrument = new.instrument and x.source = src for update;
  if cardinality(w) = 0 then
    -- changed to say there is none: the row stays, marked, until somebody has looked at it and closed it
    if r.id is not null and r.corrected_at is null then
      update public.fx_reactions set corrected_at = now() where id = r.id;
      perform public.fx_log('reaction.corrected', tk, jsonb_build_object('visit', new.visit));
    end if;
    return null;
  end if;
  if r.id is null then
    insert into public.fx_reactions (enrolment_id, source, visit, instrument, what, note, known, opened_by)
      values (new.enrolment_id, src, new.visit, new.instrument, w, new.note, auth.uid() is null, auth.uid());
    perform public.fx_log('reaction.open', tk, jsonb_build_object('visit', new.visit, 'from', src));
    return null;
  end if;
  -- the same form saved again. Something new, a higher grade, or a yes after it had been cleared: it is open again, and told again
  again := r.corrected_at is not null or (not r.what @> w and not (new.instrument in ('tolerance', 'change') and w[1] < r.what[1]));
  update public.fx_reactions set what = w, note = new.note, corrected_at = null where id = r.id;
  if again then
    update public.fx_reactions set status = 'open', outcome = null, closed_at = null, closed_by = null, followed_at = null, followed_by = null,
           opened_at = now(), opened_by = auth.uid(), known = auth.uid() is null, claim = null, claimed_at = null, notified_at = null where id = r.id;
    perform public.fx_log('reaction.open', tk, jsonb_build_object('visit', new.visit, 'from', src, 'again', true));
  end if;
  return null;
end;
$$;
revoke execute on function public.fx_reaction_from_form() from public, anon, authenticated;
create trigger fx_reaction_from_form after insert or update on public.fx_assessments for each row execute function public.fx_reaction_from_form();

-- what the forms already say: listed, marked as already known, and never mailed
insert into public.fx_reactions (enrolment_id, source, visit, instrument, what, note, known, opened_at, opened_by)
  select a.enrolment_id, case a.rater when 'assessor' then 'form_assessor' else 'form_participant' end, a.visit, a.instrument,
         public.fx__reaction_what(a.instrument, a.scores), a.note, true, a.updated_at, (select p.id from public.fx_profiles p where p.id = a.user_id)
    from public.fx_assessments a
   where cardinality(public.fx__reaction_what(a.instrument, a.scores)) > 0;

-- ---------------------------------------------------------------------------------------------
-- 3. Reported between visits
-- ---------------------------------------------------------------------------------------------
create function public.fx_report_reaction(p_enrolment uuid, p_what text[], p_note text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare src text; w text[]; rid uuid; tk text; n int; most int;
  can text[] := array['stinging', 'redness', 'itching', 'swelling', 'rash', 'dryness', 'pimples', 'blisters', 'face_swelling', 'breathing', 'other'];
begin
  if public.fx_my_open_enrolment(p_enrolment) then src := 'participant';
  elsif public.fx_doctor_sees_open(p_enrolment) then src := 'clinic';
  elsif public.fx_can('case_studies') and exists (select 1 from public.fx_enrolments e where e.id = p_enrolment and e.status not in ('withdrawn', 'declined')) then src := 'staff';
  else raise exception 'Not found'; end if;
  if p_what is null or cardinality(p_what) = 0 then raise exception 'Choose what happened.'; end if;
  if not p_what <@ can then raise exception 'Choose from the list.'; end if;
  if char_length(coalesce(p_note, '')) > 1000 then raise exception 'That note is too long.'; end if;
  select array_agg(c.k order by c.o) into w from unnest(can) with ordinality c(k, o) where c.k = any (p_what);
  -- one at a time per person, so two quick presses cannot pass the count together
  perform pg_advisory_xact_lock(hashtextextended('fx_reaction:' || auth.uid()::text, 0));
  select count(*) into n from public.fx_reactions r
   where r.opened_by = auth.uid() and r.instrument is null and r.opened_at > now() - interval '24 hours' and (src <> 'participant' or r.enrolment_id = p_enrolment);
  most := case src when 'participant' then 5 else 30 end;
  if n >= most then
    raise exception 'You have sent the most reports one day allows, and the team has them. If it is getting worse, see a doctor. In an emergency, call 999.';
  end if;
  select e.ticket into tk from public.fx_enrolments e where e.id = p_enrolment;
  insert into public.fx_reactions (enrolment_id, source, what, note, opened_by) values (p_enrolment, src, w, btrim(coalesce(p_note, '')), auth.uid()) returning id into rid;
  perform public.fx_log('reaction.open', tk, jsonb_build_object('from', src));
  return rid;
end;
$$;
revoke execute on function public.fx_report_reaction(uuid, text[], text) from public, anon;
grant execute on function public.fx_report_reaction(uuid, text[], text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Following it up. What is left null stays as it is. The log says who and when, never what was graded or written.
-- ---------------------------------------------------------------------------------------------
create function public.fx_reaction_follow(p_id uuid, p_severity text default null, p_action text[] default null, p_outcome text default null,
                                          p_status text default null, p_note text default null) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.fx_reactions; team boolean := public.fx_can('case_studies'); tk text; st text; o text;
begin
  select * into r from public.fx_reactions x where x.id = p_id for update;
  if r.id is null or not (team or public.fx_doctor_sees(r.enrolment_id)) then raise exception 'Not found'; end if;
  if not team and (p_action is not null or p_outcome is not null or p_status is not null) then
    raise exception 'The FACERINNA team records what was done and closes it. You can grade it and add a note.';
  end if;
  if p_severity is not null and p_severity not in ('mild', 'moderate', 'severe', 'serious')
     or p_action is not null and not p_action <@ array['advice', 'stopped', 'paused', 'clinic', 'doctor', 'hospital', 'none']
     or p_outcome is not null and p_outcome not in ('recovered', 'recovering', 'not_recovered', 'lasting', 'not_reaction', 'unknown')
     or p_status is not null and p_status not in ('open', 'following', 'closed') then raise exception 'Choose from the list.'; end if;
  if char_length(coalesce(p_note, '')) > 2000 then raise exception 'That note is too long.'; end if;
  st := coalesce(p_status, r.status); o := coalesce(p_outcome, r.outcome);
  if st = 'closed' and o is null then raise exception 'Say how it ended before closing it.'; end if;
  if p_severity is distinct from r.severity and p_severity is not null then
    update public.fx_reactions set severity = p_severity, severity_at = now(), severity_by = auth.uid() where id = p_id;
  end if;
  if p_action is not null and not (p_action @> r.action and p_action <@ r.action) then
    update public.fx_reactions set action = (select coalesce(array_agg(distinct x), '{}') from unnest(p_action) x), action_at = now(), action_by = auth.uid() where id = p_id;
  end if;
  if p_note is not null then
    if team and btrim(p_note) <> r.staff_note then update public.fx_reactions set staff_note = btrim(p_note), staff_note_at = now(), staff_note_by = auth.uid() where id = p_id;
    elsif not team and btrim(p_note) <> r.clinic_note then update public.fx_reactions set clinic_note = btrim(p_note), clinic_note_at = now(), clinic_note_by = auth.uid() where id = p_id; end if;
  end if;
  update public.fx_reactions set outcome = o, status = st,
         followed_at = case when st = 'open' then null when followed_at is null then now() else followed_at end,
         followed_by = case when st = 'open' then null when followed_at is null then auth.uid() else followed_by end,
         closed_at = case when st <> 'closed' then null when r.status = 'closed' then closed_at else now() end,
         closed_by = case when st <> 'closed' then null when r.status = 'closed' then closed_by else auth.uid() end
   where id = p_id;
  select e.ticket into tk from public.fx_enrolments e where e.id = r.enrolment_id;
  perform public.fx_log(case when st = 'closed' and r.status <> 'closed' then 'reaction.close' else 'reaction.follow' end, tk,
                        jsonb_build_object('status', st, 'by', case when team then 'staff' else 'clinic' end));
  return true;
end;
$$;
revoke execute on function public.fx_reaction_follow(uuid, text, text[], text, text, text) from public, anon;
grant execute on function public.fx_reaction_follow(uuid, text, text[], text, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. The three lists, newest first (the page puts what is open on top)
-- ---------------------------------------------------------------------------------------------
create function public.fx_reactions_staff(p_enrolment uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  return coalesce((select jsonb_agg(x.j order by x.shut, x.at desc) from (
    select r.status = 'closed' as shut, r.opened_at as at, jsonb_build_object('id', r.id, 'enrolment_id', r.enrolment_id, 'ticket', e.ticket, 'study_id', s.id, 'study_code', s.code, 'study_title', s.title,
        'clinic', c.name, 'source', r.source, 'visit', r.visit, 'instrument', r.instrument, 'what', to_jsonb(r.what), 'note', r.note, 'known', r.known,
        'opened_at', r.opened_at, 'corrected_at', r.corrected_at, 'severity', r.severity, 'severity_at', r.severity_at, 'severity_by', (select p.full_name from public.fx_profiles p where p.id = r.severity_by),
        'action', to_jsonb(r.action), 'action_at', r.action_at, 'action_by', (select p.full_name from public.fx_profiles p where p.id = r.action_by), 'outcome', r.outcome,
        'staff_note', r.staff_note, 'staff_note_at', r.staff_note_at, 'staff_note_by', (select p.full_name from public.fx_profiles p where p.id = r.staff_note_by),
        'clinic_note', r.clinic_note, 'clinic_note_at', r.clinic_note_at, 'clinic_note_by', (select p.full_name from public.fx_profiles p where p.id = r.clinic_note_by),
        'status', r.status, 'followed_at', r.followed_at, 'followed_by', (select p.full_name from public.fx_profiles p where p.id = r.followed_by),
        'closed_at', r.closed_at, 'closed_by', (select p.full_name from public.fx_profiles p where p.id = r.closed_by), 'notified_at', r.notified_at) as j
      from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id join public.fx_studies s on s.id = e.study_id
      left join public.fx_enrolment_clinic l on l.enrolment_id = e.id left join public.fx_clinics c on c.id = l.clinic_id
     where p_enrolment is null or r.enrolment_id = p_enrolment
     order by r.status = 'closed', r.opened_at desc limit 2000) x), '[]'::jsonb);
end;
$$;
-- the doctor or assessor: the patients of their own clinic. No staff note, and nothing about the mail.
create function public.fx_reactions_clinic(p_enrolment uuid default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'enrolment_id', r.enrolment_id, 'source', r.source, 'visit', r.visit, 'instrument', r.instrument, 'what', to_jsonb(r.what), 'note', r.note,
      'known', r.known, 'opened_at', r.opened_at, 'corrected_at', r.corrected_at, 'severity', r.severity, 'action', to_jsonb(r.action), 'outcome', r.outcome,
      'clinic_note', r.clinic_note, 'status', r.status, 'closed_at', r.closed_at) order by r.status = 'closed', r.opened_at desc), '[]'::jsonb)
    from public.fx_reactions r join public.fx_enrolment_clinic l on l.enrolment_id = r.enrolment_id join public.fx_enrolments e on e.id = r.enrolment_id
   where l.clinic_id = public.fx_my_clinic() and e.status <> 'withdrawn' and (p_enrolment is null or r.enrolment_id = p_enrolment);
$$;
-- the participant: what they said themselves, when, and where it stands. Nothing a doctor or the team wrote.
create function public.fx_reactions_mine(p_enrolment uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('at', r.opened_at, 'what', to_jsonb(r.what), 'status', r.status) order by r.opened_at desc), '[]'::jsonb)
    from public.fx_reactions r where r.enrolment_id = p_enrolment and public.fx_my_enrolment(p_enrolment) and r.source in ('form_participant', 'participant') and r.corrected_at is null;
$$;
revoke execute on function public.fx_reactions_staff(uuid), public.fx_reactions_clinic(uuid), public.fx_reactions_mine(uuid) from public, anon;
grant execute on function public.fx_reactions_staff(uuid), public.fx_reactions_clinic(uuid), public.fx_reactions_mine(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. The mail: its switch, and handing the alerts to fx-mail
-- ---------------------------------------------------------------------------------------------
insert into public.fx_content (key, value, is_public) values ('safety.mail', 'false'::jsonb, false) on conflict (key) do nothing;
create function public.fx_guard_safety_setting() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.key = 'safety.mail' then raise exception 'This setting cannot be removed. Switch it off instead.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.key is distinct from old.key and 'safety.mail' in (old.key, new.key) then raise exception 'A content key cannot be renamed.'; end if;
  if new.key <> 'safety.mail' then return new; end if;
  if jsonb_typeof(new.value) <> 'boolean' then raise exception 'safety.mail is on or off.'; end if;
  new.is_public := false;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then raise exception 'Only an admin can switch the reaction mail.'; end if;
  perform public.fx_log('safety.switch', 'safety.mail', jsonb_build_object('on', new.value));
  return new;
end;
$$;
create trigger fx_guard_safety_setting before insert or update or delete on public.fx_content for each row execute function public.fx_guard_safety_setting();
revoke execute on function public.fx_guard_safety_setting() from public, anon, authenticated;

-- Hands over what nobody has been told yet, at most 20 at a time, to one run only (the claim). Nothing while the switch is
-- off. Left out: what was already known, what somebody has started on, and what was changed to say there is none. A run
-- that died without an answer (an hour) is given up on, and its alerts are handed over again.
create function public.fx_reactions_claim() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c uuid := gen_random_uuid();
begin
  if not coalesce((select x.value = 'true'::jsonb from public.fx_content x where x.key = 'safety.mail'), false) then return jsonb_build_object('rows', '[]'::jsonb); end if;
  update public.fx_reactions r set claim = c, claimed_at = now()
   where r.id in (select d.id from public.fx_reactions d
                   where d.status = 'open' and not d.known and d.corrected_at is null and d.notified_at is null
                     and (d.claimed_at is null or d.claimed_at < now() - interval '1 hour')
                   order by d.opened_at limit 20 for update skip locked);
  if not found then return jsonb_build_object('rows', '[]'::jsonb); end if;
  return jsonb_build_object('claim', c,
    'team', coalesce((select jsonb_agg(distinct p.email) from public.fx_profiles p where p.status = 'active' and p.email is not null
                        and (p.role = 'admin' or (p.role = 'staff' and 'case_studies' = any (p.areas)))), '[]'::jsonb),
    'rows', (select jsonb_agg(jsonb_build_object('id', r.id, 'ticket', e.ticket, 'visit', r.visit,
                'clinic', coalesce((select jsonb_agg(distinct p.email) from public.fx_enrolment_clinic l join public.fx_clinics k on k.id = l.clinic_id and k.active
                                      join public.fx_doctors d on d.clinic_id = l.clinic_id and d.status = 'approved' join public.fx_profiles p on p.id = d.id and p.status = 'active' and p.email is not null
                                     where l.enrolment_id = r.enrolment_id and e.status <> 'withdrawn'), '[]'::jsonb)) order by r.opened_at)
               from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id where r.claim = c));
end;
$$;
-- The answer to a claim: these were sent, and the rest of that claim goes back to wait. A row that was opened again in
-- the meantime has lost its claim, so it is still told.
create function public.fx_reactions_told(p_claim uuid, p_sent uuid[]) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  update public.fx_reactions set notified_at = now(), claim = null, claimed_at = null where claim = p_claim and id = any (coalesce(p_sent, '{}'));
  get diagnostics n = row_count;
  update public.fx_reactions set claim = null, claimed_at = null where claim = p_claim;
  return n;
end;
$$;
revoke execute on function public.fx_reactions_claim(), public.fx_reactions_told(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.fx_reactions_claim(), public.fx_reactions_told(uuid, uuid[]) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 7. Three functions redefined, each with one line more and nothing else changed
--      fx_export_person   (0053)  the 'reactions' part
--      fx_erase_person    (0048)  the 'reactions' count (the rows go with the ticket)
--      fx_digest_counts   (0054)  the 'reaction' count: reactions nobody has started on
-- ---------------------------------------------------------------------------------------------
create or replace function public.fx_export_person(p_user uuid default null, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  person record; uid uuid; mail text; eids uuid[]; eid_text text[]; tks text[]; tids text[]; vids text[];
  d jsonb; files jsonb; drive jsonb; counts jsonb; lid bigint; ref text;
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  select * into person from public.fx__person(p_user, p_email);
  uid := person.uid; mail := person.mail;
  ref := public.fx__ref(coalesce(uid::text, mail));

  select coalesce(array_agg(e.id), '{}'), coalesce(array_agg(e.ticket), '{}'), coalesce(array_agg(e.id::text), '{}')
    into eids, tks, eid_text from public.fx_enrolments e where uid is not null and e.user_id = uid;
  select coalesce(array_agg(t.id::text), '{}') into tids from public.fx_testimonials t where uid is not null and t.user_id = uid;
  select coalesce(array_agg(v.id::text), '{}') into vids from public.fx_vault_requests v where mail is not null and v.email = mail;

  select coalesce(jsonb_agg(jsonb_build_object('bucket', f.b, 'path', f.p) order by f.b, f.p), '[]'::jsonb) into files from (
    select o.bucket_id::text as b, o.name::text as p from storage.objects o
     where o.name is not null
       and ((o.bucket_id = 'fx-case' and split_part(o.name, '/', 1) = any (eid_text))
         or (o.bucket_id in ('fx-avatars', 'fx-doctors') and uid is not null and split_part(o.name, '/', 1) = uid::text))
    union
    select 'fx-case', u.path from public.fx_uploads u where u.enrolment_id = any (eids) and u.path is not null
  ) f;
  select coalesce(jsonb_agg(u.drive_id order by u.drive_id), '[]'::jsonb) into drive from public.fx_uploads u where u.enrolment_id = any (eids) and u.drive_id is not null;

  d := jsonb_build_object(
    'exported_at', now(),
    'subject', jsonb_build_object('user_id', uid, 'email', mail),
    'account', (select to_jsonb(p) from public.fx_profiles p where p.id = uid),
    'sign_in', (select jsonb_build_object('created_at', u.created_at, 'email_confirmed_at', u.email_confirmed_at, 'last_sign_in_at', u.last_sign_in_at,
                   'sign_up_details', u.raw_user_meta_data, 'two_step_factors', (select count(*) from auth.mfa_factors f where f.user_id = u.id))
                  from auth.users u where u.id = uid),
    'tickets', coalesce((select jsonb_agg((to_jsonb(e) - 'updated_by') || jsonb_build_object('study_code', s.code, 'study_title', s.title,
                   'clinic', (select jsonb_build_object('clinic_id', l.clinic_id, 'clinic_name', c.name, 'doctor_id', l.doctor_id, 'set_at', l.set_at)
                                from public.fx_enrolment_clinic l join public.fx_clinics c on c.id = l.clinic_id where l.enrolment_id = e.id))
                   order by e.consented_at)
                from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id where e.id = any (eids)), '[]'::jsonb),
    'assessments', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id' order by a.enrolment_id, a.visit, a.instrument, a.rater)
                from public.fx_assessments a where a.enrolment_id = any (eids)), '[]'::jsonb),
    'photos_and_results', coalesce((select jsonb_agg(to_jsonb(u) order by u.created_at) from public.fx_uploads u where u.enrolment_id = any (eids)), '[]'::jsonb),
    'feedback', coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at) from public.fx_feedback f where f.enrolment_id = any (eids)), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg((to_jsonb(r) - 'sent_by') order by r.sent_at) from public.fx_reminders r where r.enrolment_id = any (eids)), '[]'::jsonb),
    'journey', public.fx_export_journey(uid),
    -- reactions, by form or by report: without the ids of the people who followed them up (0055)
    'reactions', coalesce((select jsonb_agg(to_jsonb(x) - 'opened_by' - 'severity_by' - 'action_by' - 'clinic_note_by' - 'staff_note_by' - 'followed_by' - 'closed_by' - 'claim' - 'claimed_at' order by x.opened_at)
                from public.fx_reactions x where x.enrolment_id = any (eids)), '[]'::jsonb),
    'study_requests', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.fx_study_requests r where uid is not null and r.user_id = uid), '[]'::jsonb),
    'study_invitations', coalesce((select jsonb_agg(jsonb_build_object('study_code', s.code, 'study_title', s.title, 'email', a.email, 'created_at', a.created_at) order by a.created_at)
                from public.fx_study_access a join public.fx_studies s on s.id = a.study_id where mail is not null and a.email = mail), '[]'::jsonb),
    'testimonials', coalesce((select jsonb_agg((to_jsonb(t) - 'decided_by') order by t.created_at) from public.fx_testimonials t where uid is not null and t.user_id = uid), '[]'::jsonb),
    'doctor_record', (select to_jsonb(x) - 'verified_by' - 'decided_by' - 'mmc_checked_by' from public.fx_doctors x where x.id = uid),
    'doctor_invitations', coalesce((select jsonb_agg((to_jsonb(i) - 'invited_by') order by i.created_at) from public.fx_doctor_invites i where mail is not null and i.email = mail), '[]'::jsonb),
    'staff_invitations', coalesce((select jsonb_agg((to_jsonb(i) - 'invited_by') order by i.created_at) from public.fx_invites i where mail is not null and i.email = mail), '[]'::jsonb),
    'newsletter', coalesce((select jsonb_agg((to_jsonb(s) - 'unsub') || jsonb_build_object('news_received',
                   coalesce((select jsonb_agg(jsonb_build_object('subject', n.subject, 'sent_at', x.sent_at) order by x.sent_at)
                               from public.fx_news_sent x join public.fx_news n on n.id = x.news_id where x.subscriber_id = s.id), '[]'::jsonb)))
                from public.fx_subscribers s where mail is not null and s.email = mail), '[]'::jsonb),
    'report_access_requests', coalesce((select jsonb_agg((to_jsonb(v) - 'decided_by') order by v.asked_at) from public.fx_vault_requests v where mail is not null and v.email = mail), '[]'::jsonb),
    'contact_list', coalesce((select jsonb_agg((to_jsonb(p) - 'created_by' - 'source_key') order by p.created_at) from public.fx_people p where mail is not null and lower(btrim(p.contact)) = mail), '[]'::jsonb),
    'data_requests', coalesce((select jsonb_agg((to_jsonb(r) - 'decided_by') order by r.created_at) from public.fx_data_requests r where uid is not null and r.user_id = uid), '[]'::jsonb),
    -- the activity log rows that are about this person: their ticket numbers, their account, their testimonials, their report request
    'activity', coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action, 'target', a.target, 'detail', a.detail) order by a.at)
                from public.fx_audit a
               where (uid is not null and a.target = uid::text) or a.target = any (tks) or a.target = any (tids) or a.target = any (vids)), '[]'::jsonb),
    'stored_files', files,
    'drive_file_ids', drive
  );

  -- how many records each part holds: numbers only, for the log
  select coalesce(jsonb_object_agg(k, case jsonb_typeof(v) when 'array' then jsonb_array_length(v) when 'null' then 0 else 1 end), '{}'::jsonb)
    into counts from jsonb_each(d) as t(k, v) where k not in ('exported_at', 'subject');

  insert into public.fx_data_log (admin_id, kind, ref, counts) values (auth.uid(), 'export', ref, counts) returning id into lid;
  perform public.fx_log('data.export', ref, counts);
  return d || jsonb_build_object('log_id', lid, 'counts', counts);
end;
$$;
revoke execute on function public.fx_export_person(uuid, text) from public, anon;
grant execute on function public.fx_export_person(uuid, text) to authenticated;

create or replace function public.fx_erase_person(p_user uuid, p_mode text, p_email text default null, p_request uuid default null, p_dry boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  person record; uid uuid; mail text; prof public.fx_profiles; mode text := p_mode; ref text;
  eids uuid[]; eid_text text[]; tks text[]; tids text[]; n jsonb := '{}'::jsonb; kept jsonb := '{}'::jsonb; files jsonb := '[]'::jsonb;
  drive integer := 0; c integer; total integer; lid bigint; has_auth boolean := false; anything boolean;
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  if mode is null or mode not in ('study', 'account') then raise exception 'Choose what to erase: the case study data, or the account too.'; end if;
  select * into person from public.fx__person(p_user, p_email);
  uid := person.uid; mail := person.mail;
  ref := public.fx__ref(coalesce(uid::text, mail));
  if uid is not null then select * into prof from public.fx_profiles p where p.id = uid; end if;
  if mode = 'account' and prof.id is not null and prof.role <> 'public' then
    raise exception 'This is a FACERINNA team account (admin, staff or booth crew). Change it to a public user under Members first.';
  end if;
  has_auth := uid is not null and exists (select 1 from auth.users u where u.id = uid);

  -- everything below runs as written whether or not this is a dry run; a dry run is then rolled back (the counts are kept)
  begin
    select coalesce(array_agg(e.id), '{}'), coalesce(array_agg(e.ticket), '{}'), coalesce(array_agg(e.id::text), '{}')
      into eids, tks, eid_text from public.fx_enrolments e where uid is not null and e.user_id = uid;

    -- the stored files to delete afterwards (a ticket's photographs; with the account: their picture and doctor photograph)
    select coalesce(jsonb_agg(jsonb_build_object('bucket', f.b, 'path', f.p) order by f.b, f.p), '[]'::jsonb) into files from (
      select o.bucket_id::text as b, o.name::text as p from storage.objects o
       where o.name is not null
         and ((o.bucket_id = 'fx-case' and split_part(o.name, '/', 1) = any (eid_text))
           or (mode = 'account' and o.bucket_id in ('fx-avatars', 'fx-doctors') and uid is not null and split_part(o.name, '/', 1) = uid::text))
      union
      select 'fx-case', u.path from public.fx_uploads u where u.enrolment_id = any (eids) and u.path is not null
    ) f;
    select count(*) into drive from public.fx_uploads u where u.enrolment_id = any (eids) and u.drive_id is not null;

    n := jsonb_build_object('tickets', cardinality(eids));
    select count(*) into c from public.fx_assessments where enrolment_id = any (eids); n := n || jsonb_build_object('assessments', c);
    select count(*) into c from public.fx_uploads where enrolment_id = any (eids); n := n || jsonb_build_object('photo_and_result_rows', c);
    select count(*) into c from public.fx_feedback where enrolment_id = any (eids); n := n || jsonb_build_object('feedback', c);
    select count(*) into c from public.fx_reminders where enrolment_id = any (eids); n := n || jsonb_build_object('reminders', c);
    select count(*) into c from public.fx_enrolment_clinic where enrolment_id = any (eids); n := n || jsonb_build_object('clinic_links', c);
    select count(*) into c from public.fx_reactions where enrolment_id = any (eids); n := n || jsonb_build_object('reactions', c);

    -- 1. the proof of consent, with nothing that says who
    insert into public.fx_consent_stubs (ticket, study_code, ref, consent_version, consent_lang, consented_at, consent_pdpa, consent_sensitive, consent_photos, consent_notice,
        consent_testimonial, consent_testimonial_named, consent_testimonial_version, consent_testimonial_at,
        consent_publish, consent_publish_version, consent_publish_at, consent_media, consent_media_version, consent_media_at,
        status_at_erase, withdrawn_at, erased_by)
      select e.ticket, s.code, public.fx__ref(e.id::text), e.consent_version, e.consent_lang, e.consented_at, e.consent_pdpa, e.consent_sensitive, e.consent_photos, e.consent_notice,
             e.consent_testimonial, e.consent_testimonial_named, e.consent_testimonial_version, e.consent_testimonial_at,
             e.consent_publish, e.consent_publish_version, e.consent_publish_at, e.consent_media, e.consent_media_version, e.consent_media_at,
             e.status, e.withdrawn_at, auth.uid()
        from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id where e.id = any (eids)
      on conflict (ticket) do nothing;
    kept := kept || jsonb_build_object('consent_stubs', cardinality(eids));

    -- 2. the tickets; the rest of a ticket goes with it (these tables reference it with "on delete cascade")
    delete from public.fx_enrolments where id = any (eids);
    -- 3. access to case studies: the person's own requests and the invitations sent to their address
    delete from public.fx_study_requests where uid is not null and user_id = uid; get diagnostics c = row_count; n := n || jsonb_build_object('study_requests', c);
    delete from public.fx_study_access where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('study_invitations', c);

    if mode = 'account' then
      -- a clinic they proposed keeps no link to them. The clinic's own guard puts proposed_by back (it is never changed by
      -- hand), so the guard is off for this one statement and on again straight after, inside this transaction. It is done
      -- first, so the switch is made before anything else here has queued work on that table.
      if uid is not null and exists (select 1 from public.fx_clinics k where k.proposed_by = uid) then
        alter table public.fx_clinics disable trigger fx_guard_clinic_review;
        update public.fx_clinics set proposed_by = null where proposed_by = uid;
        alter table public.fx_clinics enable trigger fx_guard_clinic_review;
      end if;
      select coalesce(array_agg(t.id::text), '{}') into tids from public.fx_testimonials t where uid is not null and t.user_id = uid;
      delete from public.fx_testimonials where uid is not null and user_id = uid; get diagnostics c = row_count; n := n || jsonb_build_object('testimonials', c);
      -- the moderator's note, kept by the delete's own log line, may name the person
      update public.fx_audit set detail = detail - 'note' where target = any (tids) and detail ? 'note';
      delete from public.fx_subscribers where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('newsletter', c);
      select count(*) into c from public.fx_enrolment_clinic l where l.doctor_id = uid and uid is not null; n := n || jsonb_build_object('other_tickets_losing_the_named_doctor', c);
      delete from public.fx_doctors where uid is not null and id = uid; get diagnostics c = row_count; n := n || jsonb_build_object('doctor_record', c);
      delete from public.fx_doctor_invites where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('doctor_invitations', c);
      delete from public.fx_invites where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('staff_invitations', c);
      delete from public.fx_vault_requests where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('report_access_requests', c);
      delete from public.fx_people where mail is not null and lower(btrim(contact)) = mail; get diagnostics c = row_count; n := n || jsonb_build_object('contact_list', c);
      -- the log lines about their doctor record carry a registration number
      update public.fx_audit set detail = null where uid is not null and target = uid::text and action like 'doctor.%' and detail is not null;
      n := n || jsonb_build_object('profile_cleared', case when prof.id is not null and (prof.email is not null or prof.full_name is not null or prof.phone is not null or prof.avatar is not null or prof.status <> 'disabled') then 1 else 0 end);
      -- (what they agreed to at sign-up, with its versions and date, is put back by the profile's own guard: it stays until the
      -- row goes with the sign-in account, and holds nothing that says who they are)
      update public.fx_profiles set email = null, full_name = null, phone = null, avatar = null, prefs = '{}'::jsonb, staff_note = null,
             wants_staff = false, status = 'disabled', vault = false, products = false
       where uid is not null and id = uid;
    else
      n := n || jsonb_build_object('testimonials', 0, 'newsletter', 0, 'doctor_record', 0, 'profile_cleared', 0);
    end if;

    -- 4. the request this answers is done; and with the account the link from the requests to the person is cut (the rows stay)
    if p_request is not null and not p_dry then
      update public.fx_data_requests set status = 'done', decided_at = now(), decided_by = auth.uid()
       where id = p_request and status = 'open' and uid is not null and user_id = uid;
      get diagnostics c = row_count;
      if c = 0 then raise exception 'That request is not waiting, or it is not this person''s.'; end if;
    end if;
    select count(*) into c from public.fx_data_requests r where uid is not null and r.user_id = uid; kept := kept || jsonb_build_object('request_rows', c);
    if mode = 'account' then update public.fx_data_requests set user_id = null where uid is not null and user_id = uid; end if;
    select count(*) into c from public.fx_audit a where (uid is not null and a.target = uid::text) or a.target = any (tks); kept := kept || jsonb_build_object('activity_log_rows', c);

    if p_dry then raise exception 'dry run' using errcode = 'FX001'; end if;
  exception when sqlstate 'FX001' then null;
  end;

  total := 0;
  select coalesce(sum(v::integer), 0) into total from jsonb_each_text(n) as t(k, v) where k <> 'other_tickets_losing_the_named_doctor';
  anything := total > 0;
  if not p_dry then
    insert into public.fx_data_log (admin_id, kind, ref, counts, request_id, files_pending, auth_pending)
      values (auth.uid(), 'erase_' || mode, ref, n || jsonb_build_object('files', jsonb_array_length(files), 'drive_files', drive), p_request, files, mode = 'account' and has_auth)
      returning id into lid;
    perform public.fx_log('data.erase_' || mode, ref, n);
  end if;
  return jsonb_build_object('ok', true, 'dry', p_dry, 'mode', mode, 'ref', ref, 'found', anything, 'already', not anything and not (mode = 'account' and has_auth),
    'counts', n, 'kept', kept, 'files', files, 'drive_files', drive,
    'auth_user', case when mode = 'account' and has_auth then to_jsonb(uid) else 'null'::jsonb end,
    'email', mail, 'tickets', to_jsonb(tks), 'log_id', lid);
end;
$$;
revoke execute on function public.fx_erase_person(uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.fx_erase_person(uuid, text, text, uuid, boolean) to authenticated;

create or replace function public.fx_digest_counts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'reaction',    (select count(*) from public.fx_reactions where status = 'open'),
    'staff',       (select count(*) from public.fx_profiles where wants_staff and role = 'public' and status = 'active'),
    'doctor',      (select count(*) from public.fx_doctors where status = 'pending') + (select count(*) from public.fx_forms where review = 'pending'),
    'clinic',      (select count(*) from public.fx_clinics where review = 'pending'),
    'testimonial', (select count(*) from public.fx_testimonials where status = 'pending'),
    'study',       (select count(*) from public.fx_study_requests),
    'report',      (select count(*) from public.fx_vault_requests where status = 'pending'),
    'failures',    (select count(*) from public.fx_job_failures where at > now() - interval '24 hours'),
    -- whole hours since the newest completed backup; null when none has ever reported
    'backup_hours', (select floor(extract(epoch from (now() - max(at))) / 3600) from public.fx_backup_log where action = 'report' and ok is true)
  );
$$;
revoke execute on function public.fx_digest_counts() from public, anon, authenticated;
grant execute on function public.fx_digest_counts() to service_role;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every item should say ok.

do $t$
declare
  ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); sx uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); dr uuid := gen_random_uuid(); dx uuid := gen_random_uuid();
  ca uuid; cb uuid; st uuid; ea uuid; eb uuid; ra uuid; rb uuid; n int; n0 int; j jsonb; c jsonb; r text[] := '{}'; failed boolean; x public.fx_reactions; msg text; was jsonb;
  d jsonb := '{"full_name":"Test Person","phone":"0123450001","state":"Selangor","birth_year":1990,"consent_pdpa":true,"consent_sensitive":true,"consent_photos":true}';
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
    select i, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', m || '.sf@test.invalid', now(), '{}' from (values (ad, 'admin'), (sf, 'staff'), (sx, 'other'), (pa, 'alpha'), (pb, 'bravo'), (dr, 'one'), (dx, 'two')) a(i, m);
  insert into public.fx_profiles (id, email, full_name, role, areas) select i, m || '.sf@test.invalid', 'Test Sf ' || m, ro, ar::text[]
      from (values (ad, 'admin', 'admin', '{}'), (sf, 'staff', 'staff', '{case_studies}'), (sx, 'other', 'staff', '{}'), (pa, 'alpha', 'public', '{}'), (pb, 'bravo', 'public', '{}'), (dr, 'one', 'public', '{}'), (dx, 'two', 'public', '{}')) a(i, m, ro, ar)
    on conflict (id) do update set role = excluded.role, areas = excluded.areas;
  update public.fx_content set value = '{"name":"Test","address":"Test","contact":"Test"}' where key = 'pdpa.controller' and btrim(coalesce(value ->> 'name', '')) = '';
  insert into public.fx_clinics (name) values ('Test Clinic Sf A') returning id into ca; insert into public.fx_clinics (name) values ('Test Clinic Sf B') returning id into cb;
  insert into public.fx_doctors (id, status, display_name, clinic_id) values (dr, 'approved', 'Dr. Test Sf One', ca), (dx, 'approved', 'Dr. Test Sf Two', cb);
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQSF', 'Test Study Sf', 'open', '{0,14}', '{reaction,change,tolerance,itch_nrs}') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, 'alpha.sf@test.invalid'), (st, 'bravo.sf@test.invalid');
  select value into was from public.fx_content where key = 'safety.mail';
  r := r || (case when was = 'false'::jsonb then 'ok the mail is off' else 'NOTE the mail is ' || coalesce(was::text, 'missing') end)::text;
  -- what is already on the list is set aside for this check (all of it is rolled back)
  update public.fx_reactions set known = true; select (public.fx_digest_counts() ->> 'reaction')::int into n0;

  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  select id into ea from public.fx_enrol(st, d, 'Test Person', 'en', ''); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pb, 'role', 'authenticated')::text, true); set local role authenticated;
  select id into eb from public.fx_enrol(st, d, 'Test Person', 'en', ''); reset role;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca), (eb, cb) on conflict (enrolment_id) do update set clinic_id = excluded.clinic_id;

  -- the forms
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'reaction', 'patient', '{"stinging":0,"redness":0,"itching":0,"swelling":0}'), (ea, 0, 'change', 'patient', '{"change":4}'), (ea, 0, 'itch_nrs', 'patient', '{"itch":9}'); reset role;
  select count(*) into n from public.fx_reactions where enrolment_id = ea; r := r || (case when n = 0 then 'ok forms that say no reaction open nothing' else 'FAIL opened ' || n end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, note) values (ea, 14, 'reaction', 'patient', '{"stinging":1,"redness":0,"itching":1,"swelling":0}', 'Test note'), (ea, 14, 'change', 'patient', '{"change":5}', '')
    on conflict (enrolment_id, visit, instrument, rater) do update set scores = excluded.scores; reset role;
  select * into x from public.fx_reactions where enrolment_id = ea and instrument = 'reaction'; ra := x.id;
  r := r || (case when x.what = '{stinging,itching}' and x.visit = 14 and x.source = 'form_participant' and x.status = 'open' and not x.known and x.note = 'Test note' and x.opened_by = pa then 'ok a yes on the reaction form opens a row' else 'FAIL form row' end)::text;
  select count(*) into n from public.fx_reactions where enrolment_id = ea and instrument = 'change' and what = '{change_5}'; r := r || (case when n = 1 then 'ok so does "worse"' else 'FAIL change ' || n end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_assessments set note = 'Test note two' where enrolment_id = ea and visit = 14 and instrument = 'reaction'; reset role;
  select count(*) into n from public.fx_reactions where enrolment_id = ea and instrument = 'reaction'; r := r || (case when n = 1 then 'ok never two rows for one visit and form' else 'FAIL rows ' || n end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores) values (eb, 0, 'tolerance', 'assessor', '{"grade":1}'), (eb, 14, 'tolerance', 'assessor', '{"grade":3}'); reset role;
  select count(*), min(what[1]) into n, msg from public.fx_reactions where enrolment_id = eb; r := r || (case when n = 1 and msg = 'grade_3' then 'ok a tolerance grade of 2 or more opens a row, 1 does not' else 'FAIL tolerance ' || n end)::text;

  -- reported between visits
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  rb := public.fx_report_reaction(ea, '{breathing,rash,rash}', '  Test words  ');
  failed := false; begin perform public.fx_report_reaction(eb, '{rash}'); exception when others then failed := true; end; r := r || (case when failed then 'ok not on somebody else''s ticket' else 'FAIL other ticket' end)::text;
  failed := false; begin perform public.fx_report_reaction(ea, '{}'); exception when others then failed := true; end; r := r || (case when failed then 'ok something must be chosen' else 'FAIL empty' end)::text;
  failed := false; begin perform public.fx_report_reaction(ea, '{grade_4}'); exception when others then failed := true; end; r := r || (case when failed then 'ok only from the list' else 'FAIL not listed' end)::text;
  for n in 1..4 loop perform public.fx_report_reaction(ea, '{other}'); end loop;
  failed := false; begin perform public.fx_report_reaction(ea, '{other}'); exception when others then failed := sqlerrm like '%999%'; end; r := r || (case when failed then 'ok five in a day, and the sixth is told where to go' else 'FAIL limit' end)::text;
  j := public.fx_reactions_mine(ea); r := r || (case when jsonb_array_length(j) = 7 and (select bool_and((select count(*) from jsonb_object_keys(v)) = 3 and v ? 'at' and v ? 'what' and v ? 'status') from jsonb_array_elements(j) v) then 'ok their own list has the date, what and status only' else 'FAIL mine ' || j::text end)::text;
  select count(*) into n from public.fx_reactions; failed := false; begin perform public.fx_reactions_staff(); exception when others then failed := true; end;
  r := r || (case when n = 0 and failed and public.fx_reactions_clinic() = '[]'::jsonb and public.fx_reactions_mine(eb) = '[]'::jsonb then 'ok a participant reads no other list' else 'FAIL participant reads' end)::text;
  failed := false; begin perform public.fx_reaction_follow(ra, 'mild'); exception when others then failed := true; end; r := r || (case when failed then 'ok nor follows one up' else 'FAIL participant followed' end)::text;
  failed := false; begin insert into public.fx_reactions (enrolment_id, source, what) values (ea, 'staff', '{rash}'); exception when others then failed := true; end; r := r || (case when failed then 'ok nobody writes the table from a browser' else 'FAIL direct write' end)::text;
  failed := false; begin perform public.fx_reactions_claim(); exception when others then failed := true; end; r := r || (case when failed then 'ok nor takes the mail''s alerts' else 'FAIL claim from a browser' end)::text; reset role;
  select what = '{rash,breathing}' and note = 'Test words' and source = 'participant' and visit is null into failed from public.fx_reactions where id = rb; r := r || (case when failed then 'ok a report is stored tidy, with no visit' else 'FAIL report row' end)::text;

  -- the clinic
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); set local role authenticated;
  j := public.fx_reactions_clinic(); r := r || (case when jsonb_array_length(j) = 7 and not exists (select 1 from jsonb_array_elements(j) v where v ->> 'enrolment_id' <> ea::text or v ? 'staff_note') then 'ok a doctor sees their own clinic''s, without the staff note' else 'FAIL clinic list' end)::text;
  perform public.fx_reaction_follow(ra, 'moderate', null, null, null, 'Test clinic note');
  failed := false; begin perform public.fx_reaction_follow(ra, null, null, 'recovered', 'closed'); exception when others then failed := true; end; r := r || (case when failed then 'ok a doctor grades it and cannot close it' else 'FAIL doctor closed' end)::text;
  perform public.fx_report_reaction(ea, '{pimples}'); 
  failed := false; begin perform public.fx_report_reaction(eb, '{pimples}'); exception when others then failed := true; end; r := r || (case when failed then 'ok a doctor reports for their own clinic only' else 'FAIL doctor other clinic' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', dx, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin perform public.fx_reaction_follow(ra, 'mild'); exception when others then failed := true; end; r := r || (case when failed then 'ok another clinic''s doctor cannot touch it' else 'FAIL other doctor' end)::text; reset role;
  select * into x from public.fx_reactions where id = ra; r := r || (case when x.severity = 'moderate' and x.severity_by = dr and x.clinic_note = 'Test clinic note' and x.staff_note = '' and x.status = 'open' then 'ok who graded it is kept' else 'FAIL graded' end)::text;

  -- the team
  perform set_config('request.jwt.claims', json_build_object('sub', sx, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin perform public.fx_reactions_staff(); exception when others then failed := true; end; select count(*) into n from public.fx_reactions; r := r || (case when failed and n = 0 then 'ok staff without case studies see nothing' else 'FAIL other staff' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from jsonb_array_elements(public.fx_reactions_staff()) v where v ->> 'study_code' = 'ZQSF'; r := r || (case when n = 9 then 'ok case study staff see them all' else 'FAIL staff list ' || n end)::text;
  failed := false; begin perform public.fx_reaction_follow(ra, null, null, null, 'closed'); exception when others then failed := true; end; r := r || (case when failed then 'ok closing needs an outcome' else 'FAIL closed without' end)::text;
  perform public.fx_reaction_follow(ra, null, '{stopped,doctor}', null, 'following', 'Test staff note');
  perform public.fx_reaction_follow(ra, null, null, 'recovered', 'closed'); reset role;
  select * into x from public.fx_reactions where id = ra; r := r || (case when x.status = 'closed' and x.outcome = 'recovered' and x.severity = 'moderate' and x.action @> '{stopped,doctor}' and x.followed_by = sf and x.closed_by = sf and x.closed_at is not null and x.staff_note = 'Test staff note' then 'ok followed and closed, each step with who and when' else 'FAIL steps' end)::text;
  select count(*) into n from public.fx_audit where action like 'reaction.%' and (detail::text ~ 'moderate|recovered|stinging|rash|note|stopped'); r := r || (case when n = 0 and exists (select 1 from public.fx_audit where action = 'reaction.close') then 'ok the log has the step and no health detail' else 'FAIL log' end)::text;

  -- changed afterwards
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_assessments set scores = '{"change":3}' where enrolment_id = ea and visit = 14 and instrument = 'change';
  update public.fx_assessments set scores = '{"stinging":1,"redness":0,"itching":0,"swelling":0}' where enrolment_id = ea and visit = 14 and instrument = 'reaction'; reset role;
  select count(*) into n from public.fx_reactions where enrolment_id = ea and instrument = 'change' and corrected_at is not null and what = '{change_5}'; r := r || (case when n = 1 then 'ok a later clear answer marks it and deletes nothing' else 'FAIL corrected' end)::text;
  r := r || (select case when f.status = 'closed' then 'ok fewer symptoms do not open it again' else 'FAIL reopened by less' end from public.fx_reactions f where f.id = ra)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_assessments set scores = '{"stinging":1,"redness":0,"itching":0,"swelling":1}' where enrolment_id = ea and visit = 14 and instrument = 'reaction'; reset role;
  r := r || (select case when f.status = 'open' and f.closed_at is null and f.what = '{stinging,swelling_rash}' then 'ok a new symptom does' else 'FAIL not reopened' end from public.fx_reactions f where f.id = ra)::text;
  select (public.fx_digest_counts() ->> 'reaction')::int into n; r := r || (case when n = n0 + 9 then 'ok the daily mail counts what is open' else 'FAIL digest ' || n - n0 end)::text;

  -- the mail
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin update public.fx_content set value = 'true' where key = 'safety.mail'; get diagnostics n = row_count; failed := n = 0; exception when others then failed := true; end; r := r || (case when failed then 'ok staff cannot switch the mail' else 'FAIL staff switched' end)::text; reset role;
  if was = 'false'::jsonb then r := r || (case when public.fx_reactions_claim() -> 'rows' = '[]'::jsonb then 'ok nothing is handed over while it is off' else 'FAIL handed over while off' end)::text; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_content set value = 'true' where key = 'safety.mail'; reset role;
  c := public.fx_reactions_claim();
  -- open and not corrected: three from forms less the corrected one, five reports, one by the doctor
  r := r || (case when jsonb_array_length(c -> 'rows') = 8 and c -> 'team' @> '["admin.sf@test.invalid", "staff.sf@test.invalid"]' and not c -> 'team' @> '["other.sf@test.invalid"]' then 'ok switched on, what is open is handed over, to admins and case study staff' else 'FAIL claim ' || jsonb_array_length(c -> 'rows') end)::text;
  r := r || (case when not exists (select 1 from jsonb_array_elements(c -> 'rows') v where v -> 'clinic' <> (case when v ->> 'ticket' = (select ticket from public.fx_enrolments where id = ea) then '["one.sf@test.invalid"]' else '["two.sf@test.invalid"]' end)::jsonb) then 'ok and to the ticket''s own clinic only' else 'FAIL clinic addresses' end)::text;
  r := r || (case when c::text !~ 'Test Person|stinging|rash|breathing|Test words|Test note' then 'ok no name, symptom or note is handed over' else 'FAIL detail handed over' end)::text;
  r := r || (case when public.fx_reactions_claim() -> 'rows' = '[]'::jsonb then 'ok a second run gets nothing' else 'FAIL twice' end)::text;
  n := public.fx_reactions_told((c ->> 'claim')::uuid, array[ra]); j := public.fx_reactions_claim();
  r := r || (case when n = 1 and jsonb_array_length(j -> 'rows') = 7 and not exists (select 1 from jsonb_array_elements(j -> 'rows') v where v ->> 'id' = ra::text) then 'ok what was sent is done, what was not comes back once' else 'FAIL give back' end)::text;
  perform public.fx_reactions_told((j ->> 'claim')::uuid, (select array_agg((v ->> 'id')::uuid) from jsonb_array_elements(j -> 'rows') v));
  r := r || (case when public.fx_reactions_claim() -> 'rows' = '[]'::jsonb then 'ok and then nothing is left' else 'FAIL left over' end)::text;
  failed := false; begin delete from public.fx_content where key = 'safety.mail'; exception when others then failed := true; end; r := r || (case when failed then 'ok the switch cannot be removed' else 'FAIL switch removed' end)::text;

  -- personal data rights
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  j := public.fx_export_person(pa); r := r || (case when jsonb_array_length(j -> 'reactions') = 8 and not j -> 'reactions' -> 0 ? 'opened_by' and (j -> 'counts' ->> 'reactions')::int = 8 and j ? 'journey' then 'ok a person''s copy has their reactions' else 'FAIL export' end)::text;
  j := public.fx_erase_person(pa, 'study'); reset role;
  select count(*) into n from public.fx_reactions where enrolment_id = ea; r := r || (case when (j -> 'counts' ->> 'reactions')::int = 8 and n = 0 then 'ok an erase counts them and they go with the ticket' else 'FAIL erase' end)::text;
  raise exception 'RESULTS %', array_to_string(r, E'\n');
end
$t$;
*/

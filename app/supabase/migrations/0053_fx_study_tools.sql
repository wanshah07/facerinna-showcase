-- Case study tools: archive and remove, own assessment forms, the clinics of a study, a join form that follows the
-- study's objective, skin types in pairs, and the contact number of a clinic that is not on the list.
--
-- What changes, and what does not
--   fx_studies          + status 'archived'  out of every list, card, reminder and join form; nothing is deleted, and a
--                                            participant still reads their own ticket (fx_my_enrolments does not ask the status)
--                       + focus              what the study is about (dry, melasma, ...). Null: the join form as it always was
--                       + join_form          the concerns offered, the question groups shown and up to ten own questions
--                       instruments          may now also name a form of our own (fx_forms); checked by a trigger, since a
--                                            check constraint cannot look at another table
--                       a browser can no longer delete a study: only fx_remove_study() can, and only one nobody joined
--   fx_forms            assessment forms an admin writes: study-defined scales, never a copy of a licensed one
--   fx_study_clinics    the clinics a study runs at. None: every listed clinic, as before
--   fx_enrolments       + answers            the answers to the study's own questions, with the words that were asked
--                       + clinic_name, clinic_phone   the participant's clinic when it is not on the list. A note for the
--                                            study team: it is no link to a clinic and gives no doctor any access
--                       skin_type            also the pairs (normal and dry, ...)
--
-- An approved doctor or assessor can no longer join a case study as a participant (fx_enrol).
-- A person's own copy (fx_export_person, 0048) now also holds their gift journey (fx_export_journey, 0051). The answers and the
-- typed clinic need nothing: the copy and the erase take the whole ticket row, and the journey marks go with it.
-- Runs after 0051 and 0052, and changes nothing they made: archiving a study clears its access requests, so a Telegram
-- message about one then answers "already dealt with"; removing one is possible only while there is no ticket, so no gift.
-- The nightly backup lists every fx_ table by itself.

-- ---------------------------------------------------------------------------------------------
-- 1. Own assessment forms
-- ---------------------------------------------------------------------------------------------
-- items: [{ "k": "a", "type": "choice", "label": [en, ms, zh], "options": [[number, en, ms, zh], ...] },
--         { "k": "b", "type": "scale", "label": [...], "max": 10, "lo": [en, ms, zh], "hi": [en, ms, zh] },
--         { "k": "c", "type": "yesno", "label": [...] }]
create table public.fx_forms (
  key text primary key default '' check (key ~ '^x_[a-z]{6,20}$'),
  title_en text not null check (char_length(btrim(title_en)) between 2 and 120),
  title_ms text not null default '' check (char_length(title_ms) <= 120),
  title_zh text not null default '' check (char_length(title_zh) <= 120),
  about_en text not null default '' check (char_length(about_en) <= 600),
  about_ms text not null default '' check (char_length(about_ms) <= 600),
  about_zh text not null default '' check (char_length(about_zh) <= 600),
  rater text not null check (rater in ('patient', 'assessor')),
  items jsonb not null,
  total boolean not null default true,          -- the points are added up (a form of one item always shows its own number)
  active boolean not null default true,         -- off: archived. Studies that use it keep it; no other study can take it
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Three short texts [en, ms, zh], the English one filled in when p_need.
create function public.fx__words(p jsonb, p_max int, p_need boolean) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select case when jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) <> 3 then false
    else (select bool_and(jsonb_typeof(x) = 'string' and char_length(x #>> '{}') <= p_max) from jsonb_array_elements(p) x)
         and (not p_need or btrim(p ->> 0) <> '') end;
$$;

create function public.fx__form_items_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare i jsonb; o jsonb; seen text[] := '{}'; nums numeric[];
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 12 or octet_length(p::text) > 40000 then return false; end if;
  for i in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(i) <> 'object' or coalesce(i ->> 'k', '') !~ '^[a-z]{1,8}$' or (i ->> 'k') = any (seen) then return false; end if;
    seen := seen || (i ->> 'k');
    if not public.fx__words(i -> 'label', 200, true) then return false; end if;
    if i ->> 'type' = 'choice' then
      if jsonb_typeof(i -> 'options') is distinct from 'array' or jsonb_array_length(i -> 'options') not between 2 and 12 then return false; end if;
      nums := '{}';
      for o in select * from jsonb_array_elements(i -> 'options') loop
        if jsonb_typeof(o) <> 'array' or jsonb_array_length(o) <> 4 or jsonb_typeof(o -> 0) <> 'number' then return false; end if;
        if (o ->> 0)::numeric not between 0 and 100 or (o ->> 0)::numeric = any (nums) then return false; end if;
        nums := nums || (o ->> 0)::numeric;
        if not public.fx__words(o - 0, 200, true) then return false; end if;
      end loop;
    elsif i ->> 'type' = 'scale' then
      if jsonb_typeof(i -> 'max') is distinct from 'number' or (i ->> 'max') !~ '^[0-9]+$' or (i ->> 'max')::int not between 2 and 20 then return false; end if;
      if not public.fx__words(i -> 'lo', 120, false) or not public.fx__words(i -> 'hi', 120, false) then return false; end if;
    elsif i ->> 'type' is distinct from 'yesno' then return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke execute on function public.fx__words(jsonb, int, boolean), public.fx__form_items_ok(jsonb) from public, anon, authenticated;

-- The key is made here, never chosen. Once a form has been filled in, what it asks and how it scores cannot change
-- (the figures already recorded would stop meaning what they say): archive it and add a new one.
create function public.fx_guard_form() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare used boolean;
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.fx_assessments a where a.instrument = old.key)
       or exists (select 1 from public.fx_studies s where old.key = any (s.instruments)) then
      raise exception 'This form is used by a case study. Archive it instead.';
    end if;
    perform public.fx_log('form.remove', old.key, jsonb_build_object('title', old.title_en));
    return old;
  end if;
  new.title_en := btrim(new.title_en); new.title_ms := btrim(new.title_ms); new.title_zh := btrim(new.title_zh);
  new.about_en := btrim(new.about_en); new.about_ms := btrim(new.about_ms); new.about_zh := btrim(new.about_zh);
  new.updated_at := now();
  if not public.fx__form_items_ok(new.items) then raise exception 'This form is not complete: each question needs its words, and each choice its own number.'; end if;
  if tg_op = 'INSERT' then
    -- a row put back from a backup (no signed-in person) keeps its key: the assessments and studies name it
    if auth.uid() is null and new.key <> '' then return new; end if;
    loop
      select 'x_' || string_agg(chr(97 + floor(random() * 26)::int), '') into new.key from generate_series(1, 10);
      exit when not exists (select 1 from public.fx_forms f where f.key = new.key);
    end loop;
    new.created_by := auth.uid(); new.created_at := now(); new.active := true;
    perform public.fx_log('form.add', new.key, jsonb_build_object('title', new.title_en));
    return new;
  end if;
  new.key := old.key; new.created_by := old.created_by; new.created_at := old.created_at;
  used := exists (select 1 from public.fx_assessments a where a.instrument = old.key);
  if used and (new.items is distinct from old.items or new.rater <> old.rater or new.total <> old.total) then
    raise exception 'This form has already been filled in, so its questions and numbers cannot change. Archive it and add a new one.';
  end if;
  if new.rater <> old.rater and exists (select 1 from public.fx_studies s where old.key = any (s.instruments)) then
    raise exception 'A case study already uses this form, so who fills it in cannot change.';
  end if;
  perform public.fx_log('form.change', new.key, jsonb_build_object('title', new.title_en, 'active', new.active));
  return new;
end;
$$;
create trigger fx_guard_form before insert or update or delete on public.fx_forms for each row execute function public.fx_guard_form();
revoke execute on function public.fx_guard_form() from public, anon, authenticated;

alter table public.fx_forms enable row level security;
-- the wording of a form holds nothing about a person: any active member may read it (a participant fills it in)
create policy fx_forms_read on public.fx_forms for select to authenticated
  using (exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status = 'active'));
create policy fx_forms_add on public.fx_forms for insert to authenticated with check (public.fx_is_admin());
create policy fx_forms_change on public.fx_forms for update to authenticated using (public.fx_is_admin()) with check (public.fx_is_admin());
create policy fx_forms_remove on public.fx_forms for delete to authenticated using (public.fx_is_admin());
revoke all on public.fx_forms from anon, authenticated;
grant select, insert, update, delete on public.fx_forms to authenticated;

-- The forms a participant fills in themselves: the built-in ones, and our own marked so. Read by the "forms due"
-- count and by the visit reminders, inside functions that run with the owner's rights.
create or replace function public.fx_patient_forms() returns text[]
language sql stable set search_path = public, pg_temp as $$
  select array['itch_nrs', 'sleep_nrs', 'change', 'reaction', 'satisfaction']
      || coalesce((select array_agg(f.key order by f.key) from public.fx_forms f where f.rater = 'patient'), '{}');
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. The study: archived, its focus, its join form, and the forms it may use
-- ---------------------------------------------------------------------------------------------
alter table public.fx_studies drop constraint fx_studies_status_check;
alter table public.fx_studies add constraint fx_studies_status_check check (status in ('draft', 'open', 'closed', 'archived'));
alter table public.fx_studies drop constraint fx_studies_instruments_check;
alter table public.fx_studies
  add column focus text check (focus in ('general', 'dry', 'melasma', 'acne', 'redness', 'eczema', 'ageing')),
  add column join_form jsonb not null default '{}'::jsonb check (jsonb_typeof(join_form) = 'object' and octet_length(join_form::text) <= 30000);

-- join_form: { "concerns": ["dryness", ...], "blocks": ["how_long", "areas", "treatment"],
--              "questions": [{ "k": "q1", "type": "one|many|text|yesno|number", "label": [en, ms, zh],
--                              "options": [[en, ms, zh], ...], "required": true }] }
create function public.fx__join_form_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare q jsonb; o jsonb; seen text[] := '{}';
begin
  if p = '{}'::jsonb then return true; end if;
  if exists (select 1 from jsonb_object_keys(p) k where k not in ('concerns', 'blocks', 'questions')) then return false; end if;
  if jsonb_typeof(coalesce(p -> 'concerns', '[]')) <> 'array' or jsonb_typeof(coalesce(p -> 'blocks', '[]')) <> 'array' or jsonb_typeof(coalesce(p -> 'questions', '[]')) <> 'array' then return false; end if;
  if jsonb_array_length(coalesce(p -> 'concerns', '[]')) > 30 or exists (select 1 from jsonb_array_elements(coalesce(p -> 'concerns', '[]')) x where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^[a-z_]{2,30}$') then return false; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p -> 'blocks', '[]')) x where jsonb_typeof(x) <> 'string' or x #>> '{}' not in ('how_long', 'areas', 'treatment')) then return false; end if;
  if jsonb_array_length(coalesce(p -> 'questions', '[]')) > 10 then return false; end if;
  for q in select * from jsonb_array_elements(coalesce(p -> 'questions', '[]')) loop
    if jsonb_typeof(q) <> 'object' or coalesce(q ->> 'k', '') !~ '^q[0-9]{1,3}$' or (q ->> 'k') = any (seen) then return false; end if;
    seen := seen || (q ->> 'k');
    if coalesce(q ->> 'type', '') not in ('one', 'many', 'text', 'yesno', 'number') or not public.fx__words(q -> 'label', 300, true) then return false; end if;
    if jsonb_typeof(coalesce(q -> 'required', 'false')) <> 'boolean' then return false; end if;
    if q ->> 'type' in ('one', 'many') then
      if jsonb_typeof(q -> 'options') is distinct from 'array' or jsonb_array_length(q -> 'options') not between 2 and 15 then return false; end if;
      for o in select * from jsonb_array_elements(q -> 'options') loop if not public.fx__words(o, 160, true) then return false; end if; end loop;
    end if;
  end loop;
  return true;
end;
$$;

-- What the browser sent for those questions, checked and written down with the English words that were asked and
-- chosen, so a question edited later does not change what an earlier participant answered:
-- [{ "k": "q1", "type": "one", "q": "...", "a": "..." }, ...]. A question left empty is not listed.
create function public.fx__join_answers(p_form jsonb, p_answers jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare q jsonb; v jsonb; a jsonb; r jsonb := '[]'::jsonb; given jsonb := case when jsonb_typeof(p_answers) = 'object' then p_answers else '{}'::jsonb end; n int; words text[]; x jsonb;
begin
  for q in select * from jsonb_array_elements(coalesce(p_form -> 'questions', '[]')) loop
    v := given -> (q ->> 'k'); a := null;
    if v is not null and jsonb_typeof(v) <> 'null' then
      case q ->> 'type'
        when 'text' then
          if jsonb_typeof(v) = 'string' and btrim(v #>> '{}') <> '' then a := to_jsonb(left(btrim(v #>> '{}'), 500)); end if;
        when 'number' then
          if jsonb_typeof(v) = 'number' then
            if abs((v #>> '{}')::numeric) > 1000000 then raise exception 'That number is too large.'; end if;
            a := v;
          elsif v <> '""'::jsonb then raise exception 'Enter a number for: %', q -> 'label' ->> 0;
          end if;
        when 'yesno' then
          if jsonb_typeof(v) = 'boolean' then a := to_jsonb(case when v = 'true'::jsonb then 'Yes' else 'No' end); end if;
        else
          words := '{}';
          for x in select * from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else jsonb_build_array(v) end) loop
            if jsonb_typeof(x) <> 'number' or x #>> '{}' !~ '^[0-9]{1,2}$' then raise exception 'That answer is not one of the choices.'; end if;
            n := (x #>> '{}')::int;
            if n >= jsonb_array_length(q -> 'options') then raise exception 'That answer is not one of the choices.'; end if;
            if not (q -> 'options' -> n ->> 0) = any (words) then words := words || (q -> 'options' -> n ->> 0); end if;
          end loop;
          if q ->> 'type' = 'one' and cardinality(words) > 1 then raise exception 'Choose one answer for: %', q -> 'label' ->> 0; end if;
          if cardinality(words) > 0 then a := to_jsonb(array_to_string(words, '; ')); end if;
      end case;
    end if;
    if a is null then
      if coalesce((q ->> 'required')::boolean, false) then raise exception 'Please answer: %', q -> 'label' ->> 0; end if;
    else
      r := r || jsonb_build_array(jsonb_build_object('k', q ->> 'k', 'type', q ->> 'type', 'q', q -> 'label' ->> 0, 'a', a));
    end if;
  end loop;
  return r;
end;
$$;
revoke execute on function public.fx__join_form_ok(jsonb), public.fx__join_answers(jsonb, jsonb) from public, anon, authenticated;

create function public.fx_guard_study_tools() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare bad text; had text[] := '{}';
begin
  if tg_op = 'UPDATE' then had := old.instruments; end if;
  -- a form is one of the portal's own, or one an admin added that is not archived (a study that already uses it keeps it)
  select i into bad from unnest(new.instruments) i
   where i <> all (array['itch_nrs', 'sleep_nrs', 'mmasi', 'melasma_grade', 'iga', 'dryness_ods', 'tolerance', 'signs', 'change', 'reaction', 'satisfaction'])
     and not exists (select 1 from public.fx_forms f where f.key = i and (f.active or i = any (had))) limit 1;
  if bad is not null then raise exception 'That assessment form does not exist, or was archived: %', bad; end if;
  if cardinality(new.instruments) > 30 then raise exception 'A case study uses up to 30 forms.'; end if;
  if not public.fx__join_form_ok(new.join_form) then raise exception 'The questions of the join form are not complete.'; end if;
  if new.focus is null then new.join_form := '{}'::jsonb; end if;
  if tg_op = 'INSERT' or new.code <> old.code then
    -- the kept consent records of an erased ticket name the code and the number: a new study must not issue them again
    if exists (select 1 from public.fx_consent_stubs c where c.study_code = new.code)
       and (tg_op = 'INSERT' or not exists (select 1 from public.fx_consent_stubs c where c.study_code = old.code)) then
      raise exception 'The code % was used by an earlier case study. Choose another.', new.code;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status = 'archived' and old.status <> 'archived' then
    delete from public.fx_study_requests r where r.study_id = new.id;   -- nobody is left waiting on a study that is put away
  end if;
  return new;
end;
$$;
create trigger fx_guard_study_tools before insert or update on public.fx_studies for each row execute function public.fx_guard_study_tools();
revoke execute on function public.fx_guard_study_tools() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Removing a study for good
-- ---------------------------------------------------------------------------------------------
-- Only an admin, only with the study's code typed in, only while it has no ticket. Its invitations, requests, clinics
-- and ticket counter go with it. The answer lists its stored attachments: the page then removes those files (a file is
-- never deleted from SQL). A study with tickets is refused: archive it, or erase each ticket first.
create function public.fx_remove_study(p_study uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare st public.fx_studies; n int; files jsonb;
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can remove a case study.'; end if;
  select * into st from public.fx_studies s where s.id = p_study for update;
  if not found then raise exception 'That case study is no longer there.'; end if;
  if upper(btrim(coalesce(p_code, ''))) <> st.code then raise exception 'Type the code of the case study exactly: %', st.code; end if;
  if st.status = 'open' then raise exception 'Close or archive this case study first.'; end if;
  select count(*) into n from public.fx_enrolments e where e.study_id = st.id;
  if n > 0 then raise exception 'This case study has % ticket(s). Archive it, or erase each ticket under Personal data rights first.', n; end if;
  select coalesce(jsonb_agg(p order by p), '[]'::jsonb) into files from (
    select o.name::text as p from storage.objects o where o.bucket_id = 'fx-study' and split_part(o.name, '/', 1) = st.id::text
    union
    select f ->> 'path' from jsonb_array_elements(st.files) f where split_part(f ->> 'path', '/', 1) = st.id::text) x;
  delete from public.fx_studies s where s.id = st.id;
  perform public.fx_log('study.remove', st.code, jsonb_build_object('title', st.title, 'files', jsonb_array_length(files)));
  return jsonb_build_object('code', st.code, 'files', files);
end;
$$;
revoke execute on function public.fx_remove_study(uuid, text) from public, anon;
grant execute on function public.fx_remove_study(uuid, text) to authenticated;
revoke delete on public.fx_studies from authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. The clinics of a study
-- ---------------------------------------------------------------------------------------------
create table public.fx_study_clinics (
  study_id uuid not null references public.fx_studies (id) on delete cascade,
  clinic_id uuid not null references public.fx_clinics (id) on delete restrict,
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (study_id, clinic_id)
);
create index fx_study_clinics_clinic_idx on public.fx_study_clinics (clinic_id);
alter table public.fx_study_clinics enable row level security;
-- read by the study team and by whoever may open the study (their join form offers these clinics)
create policy fx_study_clinics_read on public.fx_study_clinics for select to authenticated using (public.fx_can_open_study(study_id));
create policy fx_study_clinics_add on public.fx_study_clinics for insert to authenticated
  with check (public.fx_can('case_studies') and exists (select 1 from public.fx_clinics c where c.id = clinic_id and c.active and c.review = 'listed'));
create policy fx_study_clinics_remove on public.fx_study_clinics for delete to authenticated using (public.fx_can('case_studies'));
revoke all on public.fx_study_clinics from anon, authenticated;
grant select, insert, delete on public.fx_study_clinics to authenticated;

-- What a doctor or assessor is told of the open studies that run at their clinic, before any patient has chosen it.
-- No attachment, no access list, no participant.
create function public.fx_doctor_studies()
returns table (id uuid, code text, title text, summary text, objective text, products text, visits int[])
language sql stable security definer set search_path = public, pg_temp as $$
  select s.id, s.code, s.title, s.summary, s.objective, s.products, s.visits
    from public.fx_study_clinics c join public.fx_studies s on s.id = c.study_id and s.status = 'open'
   where c.clinic_id = public.fx_my_clinic()
   order by s.created_at desc;
$$;
revoke execute on function public.fx_doctor_studies() from public, anon;
grant execute on function public.fx_doctor_studies() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. The ticket: answers, a clinic that is not on the list, skin types in pairs
-- ---------------------------------------------------------------------------------------------
alter table public.fx_enrolments
  add column answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array' and octet_length(answers::text) <= 40000),
  add column clinic_name text not null default '' check (char_length(clinic_name) <= 160),
  add column clinic_phone text not null default '' check (char_length(clinic_phone) <= 40);
alter table public.fx_enrolments drop constraint fx_enrolments_skin_type_check;
alter table public.fx_enrolments add constraint fx_enrolments_skin_type_check check (skin_type in ('normal', 'dry', 'oily', 'combination', 'sensitive', 'unsure',
  'normal_dry', 'normal_oily', 'normal_sensitive', 'dry_sensitive', 'oily_sensitive', 'combination_sensitive', 'combination_dry', 'combination_oily'));

-- As in 0043, plus the clinic that is not on the list (its own two functions only).
create or replace function public.fx_guard_enrolment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare keep public.fx_enrolments; staff boolean := public.fx_can('case_studies');
  own boolean := auth.uid() is not null and auth.uid() = old.user_id;
  by_owner boolean := false;
begin
  keep := old;
  keep.status := new.status; keep.staff_note := left(coalesce(new.staff_note, ''), 2000);
  keep.consent_publish := new.consent_publish and old.consent_publish;   -- can be taken back, never added by someone else
  keep.stop_intent_at := new.stop_intent_at; keep.stop_intent_note := left(coalesce(new.stop_intent_note, ''), 1000);
  keep.started_on := new.started_on;
  if own and coalesce(current_setting('fx.consent_write', true), '') = '1' then
    by_owner := true;
    keep.consent_testimonial := new.consent_testimonial; keep.consent_testimonial_named := new.consent_testimonial and new.consent_testimonial_named;
    keep.consent_testimonial_version := new.consent_testimonial_version; keep.consent_testimonial_at := new.consent_testimonial_at;
    keep.consent_media := new.consent_media; keep.consent_media_version := new.consent_media_version; keep.consent_media_at := new.consent_media_at;
    keep.consent_media_covers_photos := new.consent_media and new.consent_media_covers_photos;
    keep.consent_publish := new.consent_publish; keep.consent_publish_version := new.consent_publish_version; keep.consent_publish_at := new.consent_publish_at;
  end if;
  if staff or (own and not old.products_locked and coalesce(current_setting('fx.products_write', true), '') = '1') then
    keep.products := coalesce((select array_agg(distinct left(btrim(x), 120)) from unnest(new.products) x where btrim(x) <> ''), '{}');
  end if;
  if staff then keep.products_locked := new.products_locked; end if;
  -- a clinic that is not on the list: only through fx_set_clinic_note() and fx_set_clinic(). The answers to the study's
  -- own questions (answers) are never in this list: what was declared when joining stays as it was declared.
  if coalesce(current_setting('fx.clinic_write', true), '') = '1' then
    keep.clinic_name := new.clinic_name; keep.clinic_phone := new.clinic_phone;
  end if;
  keep.updated_at := now(); keep.updated_by := auth.uid();
  if old.status = 'withdrawn' and new.status <> 'withdrawn' then
    raise exception 'This patient withdrew. They would have to join again themselves.';
  end if;
  if new.status = 'withdrawn' and old.status <> 'withdrawn' then
    keep.withdrawn_at := now(); keep.withdrawn_reason := left(coalesce(new.withdrawn_reason, ''), 500); keep.consent_publish := false;
    keep.stop_intent_at := null; keep.stop_intent_note := '';   -- they have stopped: the notice has done its work
    if old.consent_testimonial then
      keep.consent_testimonial := false; keep.consent_testimonial_named := false; keep.consent_testimonial_at := now();
      perform public.fx_log('consent.testimonial', old.ticket, jsonb_build_object('value', false, 'why', 'withdrew from the study'));
    end if;
    if old.consent_media then
      keep.consent_media := false; keep.consent_media_covers_photos := false; keep.consent_media_at := now();
      perform public.fx_log('consent.media', old.ticket, jsonb_build_object('value', false, 'why', 'withdrew from the study'));
    end if;
    if old.consent_publish then
      keep.consent_publish_at := now();   -- the version stays: it names the wording that had been agreed to
      perform public.fx_log('consent.publish', old.ticket, jsonb_build_object('value', false, 'why', 'withdrew from the study'));
    end if;
  elsif old.consent_publish and not keep.consent_publish and not by_owner then
    keep.consent_publish_at := now();
    perform public.fx_log('consent.publish', old.ticket, jsonb_build_object('value', false, 'why', 'taken back on the record, not by the participant on the ticket'));
  end if;
  if old.status <> new.status then
    perform public.fx_log('enrolment.status', old.ticket, jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return keep;
end;
$$;
revoke execute on function public.fx_guard_enrolment() from public, anon, authenticated;

-- As in 0035, plus: a study with clinics of its own takes only those (a ticket already at another clinic may keep it),
-- and choosing a clinic, or "not through a clinic", clears one that was typed in.
create or replace function public.fx_set_clinic(p_enrolment uuid, p_clinic uuid, p_doctor uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk text; sid uuid;
begin
  if not (public.fx_can('case_studies')
          or (p_clinic is null and public.fx_my_enrolment(p_enrolment))
          or (p_clinic is not null and public.fx_my_open_enrolment(p_enrolment))) then
    raise exception 'Not found';
  end if;
  select e.ticket, e.study_id into tk, sid from public.fx_enrolments e where e.id = p_enrolment;
  if tk is null then raise exception 'Not found'; end if;
  if p_clinic is not null then
    if not exists (select 1 from public.fx_clinics c where c.id = p_clinic and c.active) then raise exception 'That clinic is not on the list.'; end if;
    if exists (select 1 from public.fx_study_clinics c where c.study_id = sid)
       and not exists (select 1 from public.fx_study_clinics c where c.study_id = sid and c.clinic_id = p_clinic)
       and not exists (select 1 from public.fx_enrolment_clinic l where l.enrolment_id = p_enrolment and l.clinic_id = p_clinic) then
      raise exception 'This case study does not run at that clinic.';
    end if;
    if p_doctor is not null and not exists (select 1 from public.fx_doctors d
         where d.id = p_doctor and d.clinic_id = p_clinic and d.status = 'approved' and d.verified) then
      raise exception 'That doctor is not a verified doctor of this clinic.';
    end if;
  end if;
  perform set_config('fx.clinic_write', '1', true);
  update public.fx_enrolments e set clinic_name = '', clinic_phone = '' where e.id = p_enrolment and (e.clinic_name <> '' or e.clinic_phone <> '');
  perform set_config('fx.clinic_write', '', true);
  if p_clinic is null then
    delete from public.fx_enrolment_clinic l where l.enrolment_id = p_enrolment;
    perform public.fx_log('enrolment.clinic', tk, jsonb_build_object('clinic', null));
    return true;
  end if;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id, doctor_id, set_by) values (p_enrolment, p_clinic, p_doctor, auth.uid())
  on conflict (enrolment_id) do update set clinic_id = excluded.clinic_id, doctor_id = excluded.doctor_id, set_by = excluded.set_by, set_at = now();
  perform public.fx_log('enrolment.clinic', tk, jsonb_build_object('clinic', p_clinic, 'doctor', p_doctor));
  return true;
end;
$$;
revoke execute on function public.fx_set_clinic(uuid, uuid, uuid) from public, anon;
grant execute on function public.fx_set_clinic(uuid, uuid, uuid) to authenticated;

-- "My clinic is not listed": its name and contact number, for the study team. It takes the ticket off a listed clinic
-- (that clinic's doctors no longer see it) and opens the ticket to nobody.
create function public.fx_set_clinic_note(p_enrolment uuid, p_name text, p_phone text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk text; nm text := left(btrim(coalesce(p_name, '')), 160); ph text := left(btrim(coalesce(p_phone, '')), 40);
begin
  if not (public.fx_can('case_studies') or public.fx_my_open_enrolment(p_enrolment)) then raise exception 'Not found'; end if;
  select e.ticket into tk from public.fx_enrolments e where e.id = p_enrolment;
  if tk is null then raise exception 'Not found'; end if;
  if char_length(nm) < 2 then raise exception 'Enter the name of your clinic.'; end if;
  if char_length(regexp_replace(ph, '\D', '', 'g')) < 7 then raise exception 'Enter your clinic''s contact number.'; end if;
  delete from public.fx_enrolment_clinic l where l.enrolment_id = p_enrolment;
  perform set_config('fx.clinic_write', '1', true);
  update public.fx_enrolments e set clinic_name = nm, clinic_phone = ph where e.id = p_enrolment;
  perform set_config('fx.clinic_write', '', true);
  perform public.fx_log('enrolment.clinic', tk, jsonb_build_object('clinic', 'not listed'));   -- never the name or the number
  return true;
end;
$$;
revoke execute on function public.fx_set_clinic_note(uuid, text, text) from public, anon;
grant execute on function public.fx_set_clinic_note(uuid, text, text) to authenticated;

-- The rest of a ticket that the older functions do not carry: the answers (its owner, the study team, and the doctor
-- of the clinic it goes through) and the typed-in clinic (its owner and the study team only).
create function public.fx_ticket_extra(p_enrolment uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments; mine boolean := public.fx_my_enrolment(p_enrolment) or public.fx_can('case_studies');
begin
  if not mine and not public.fx_doctor_sees(p_enrolment) then raise exception 'Not found'; end if;
  select * into e from public.fx_enrolments x where x.id = p_enrolment;
  if e.id is null then raise exception 'Not found'; end if;
  return jsonb_build_object('answers', e.answers)
      || case when mine then jsonb_build_object('clinic_name', e.clinic_name, 'clinic_phone', e.clinic_phone) else '{}'::jsonb end;
end;
$$;
revoke execute on function public.fx_ticket_extra(uuid) from public, anon;
grant execute on function public.fx_ticket_extra(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Joining. As in 0043, plus: an approved doctor or assessor is refused, the study's own questions are checked and
--    kept, and a clinic that is not on the list is kept with its number.
-- ---------------------------------------------------------------------------------------------
create or replace function public.fx_enrol(p_study uuid, p_details jsonb, p_signature text, p_lang text, p_user_agent text)
returns table (id uuid, ticket text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.fx_profiles;
  st public.fx_studies;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  lang text := case when p_lang in ('ms', 'zh') then p_lang else 'en' end;
  ver text; notice text; ctl jsonb; yr integer; nm text; sig text; n integer; tk text; new_id uuid; prods text[]; ans jsonb; cname text; cphone text;
  this_year integer := extract(year from now() at time zone 'Asia/Kuala_Lumpur')::integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into me from public.fx_profiles p where p.id = auth.uid();
  if not found or me.status <> 'active' then raise exception 'Your account is not active.'; end if;

  if exists (select 1 from public.fx_doctors x where x.id = me.id and x.status = 'approved') then
    raise exception 'A doctor or assessor account cannot join a case study.';
  end if;

  nm := btrim(coalesce(d ->> 'full_name', '')); sig := btrim(coalesce(p_signature, ''));
  if length(nm) < 3 then raise exception 'Enter your full name.'; end if;
  if length(btrim(coalesce(d ->> 'phone', ''))) < 7 then raise exception 'Enter a phone number we can reach you on.'; end if;
  if length(btrim(coalesce(d ->> 'state', ''))) < 2 then raise exception 'Choose the state you live in.'; end if;
  if lower(regexp_replace(sig, '\s+', ' ', 'g')) <> lower(regexp_replace(nm, '\s+', ' ', 'g')) then
    raise exception 'Type your full name exactly as above to sign.';
  end if;
  begin yr := (d ->> 'birth_year')::integer; exception when others then yr := null; end;
  if yr is null or yr < this_year - 100 or yr > this_year then raise exception 'Enter the year you were born.'; end if;
  if this_year - yr < 18 then raise exception 'You must be 18 or older to join online. Please speak to our team.'; end if;
  if not (coalesce((d ->> 'consent_pdpa')::boolean, false) and coalesce((d ->> 'consent_sensitive')::boolean, false)
          and coalesce((d ->> 'consent_photos')::boolean, false)) then
    raise exception 'The three consents marked required must be ticked to join.';
  end if;

  select value #>> '{}' into ver from public.fx_content where key = 'pdpa.version';
  select value #>> '{}' into notice from public.fx_content where key = 'pdpa.notice_' || lang;
  -- no approved Chinese notice: the English one was shown, so the English one is what is recorded
  if lang = 'zh' and coalesce(btrim(notice), '') = '' then
    lang := 'en';
    select value #>> '{}' into notice from public.fx_content where key = 'pdpa.notice_en';
  end if;
  select value into ctl from public.fx_content where key = 'pdpa.controller';
  if coalesce(ver, '') = '' or coalesce(notice, '') = '' then raise exception 'The consent notice is not ready yet.'; end if;
  notice := replace(replace(replace(notice, '{name}', coalesce(ctl ->> 'name', '')), '{address}', coalesce(ctl ->> 'address', '')),
                    '{contact}', coalesce(ctl ->> 'contact', ''));

  select * into st from public.fx_studies s where s.id = p_study for update;
  if not found or st.status <> 'open' then raise exception 'This case study is not open.'; end if;
  if exists (select 1 from public.fx_enrolments e where e.study_id = st.id and e.user_id = me.id) then
    raise exception 'You have already joined this case study.';
  end if;

  prods := case when jsonb_typeof(d -> 'products') = 'array'
    then coalesce((select array_agg(distinct left(btrim(x), 120)) from jsonb_array_elements_text(d -> 'products') x where btrim(x) <> ''), '{}')
    else '{}' end;
  if cardinality(prods) > 12 then raise exception 'Choose up to 12 products.'; end if;

  -- the study's own questions: checked against the study as it stands, and kept with the words that were asked
  ans := public.fx__join_answers(st.join_form, d -> 'answers');
  -- a clinic that is not on the list: its name and its number, both or neither
  cname := left(btrim(coalesce(d ->> 'clinic_name', '')), 160); cphone := left(btrim(coalesce(d ->> 'clinic_phone', '')), 40);
  if cname <> '' or cphone <> '' then
    if char_length(cname) < 2 then raise exception 'Enter the name of your clinic.'; end if;
    if char_length(regexp_replace(cphone, '\D', '', 'g')) < 7 then raise exception 'Enter your clinic''s contact number.'; end if;
  end if;

  insert into public.fx_ticket_counters as c (study_id, n) values (st.id, 1)
    on conflict (study_id) do update set n = c.n + 1
    returning c.n into n;
  tk := st.code || '-' || to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YY') || '-' || lpad(n::text, 4, '0');

  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type,
      concerns, concern_note, current_treatment, allergies, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, consent_publish,
      signature_name, consent_version, consent_lang, consent_notice, user_agent, products, answers, clinic_name, clinic_phone)
  values (tk, st.id, me.id, left(nm, 120), me.email, left(btrim(d ->> 'phone'), 40), yr,
      coalesce(nullif(d ->> 'gender', ''), 'undisclosed'), left(btrim(d ->> 'state'), 60),
      coalesce(nullif(d ->> 'skin_type', ''), 'unsure'),
      coalesce((select array_agg(left(x, 40)) from jsonb_array_elements_text(coalesce(d -> 'concerns', '[]'::jsonb)) x), '{}'),
      left(coalesce(d ->> 'concern_note', ''), 1000), left(coalesce(d ->> 'current_treatment', ''), 1000),
      left(coalesce(d ->> 'allergies', ''), 1000), coalesce(nullif(d ->> 'pregnant_or_nursing', ''), 'na'),
      true, true, true, false,
      left(sig, 120), ver, lang, notice, null, prods, ans, cname, cphone)
  returning fx_enrolments.id into new_id;

  perform public.fx_log('enrolment.join', tk, jsonb_build_object('study', st.code));
  -- the three optional consents: the answer is recorded either way, with the wording's version and the time
  perform public.fx_set_consent(new_id, 'testimonial', coalesce((d ->> 'consent_testimonial')::boolean, false), coalesce((d ->> 'consent_testimonial_named')::boolean, false));
  perform public.fx_set_consent(new_id, 'publish', coalesce((d ->> 'consent_show_unnamed')::boolean, false), false);
  perform public.fx_set_consent(new_id, 'media', coalesce((d ->> 'consent_media')::boolean, false), false);
  return query select new_id, tk;
end;
$$;
revoke execute on function public.fx_enrol(uuid, jsonb, text, text, text) from public, anon;
grant execute on function public.fx_enrol(uuid, jsonb, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 7. A person's own copy: as in 0048, plus the gift journey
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

-- ---------------------------------------------------------------------------------------------
-- Self-check. Run this block on its own in the SQL editor after the migration. It makes test accounts, clinics, two
-- studies and a form, acts as each person, then raises its findings, which rolls every line of it back. Every item
-- should start with "ok". Nothing here is a real person.
-- ---------------------------------------------------------------------------------------------
/*
do $t$
declare
  ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); dr uuid := gen_random_uuid(); dx uuid := gen_random_uuid();
  ca uuid; cb uuid; st uuid; se uuid; ea uuid; eb uuid; k text; ka text; t text; n int; j jsonb; r text[] := '{}';
  d jsonb := '{"full_name":"Test Person Alpha","phone":"0123450001","state":"Selangor","birth_year":1990,"consent_pdpa":true,"consent_sensitive":true,"consent_photos":true}';
  items jsonb := '[{"k":"a","type":"choice","label":["Test sign","Tanda ujian",""],"options":[[0,"none","tiada",""],[1,"some","sedikit",""]]},{"k":"b","type":"scale","label":["Test scale","",""],"max":5,"lo":["low","",""],"hi":["high","",""]},{"k":"c","type":"yesno","label":["Test yes","",""]}]';
  form jsonb := '{"concerns":["dryness","itch","other"],"blocks":["areas"],"questions":[{"k":"q1","type":"one","label":["Test choice?","",""],"options":[["First","",""],["Second","",""]],"required":true},{"k":"q2","type":"many","label":["Test several?","",""],"options":[["A","",""],["B","",""],["C","",""]],"required":false},{"k":"q3","type":"number","label":["Test number?","",""],"required":false},{"k":"q4","type":"yesno","label":["Test yes or no?","",""],"required":false},{"k":"q5","type":"text","label":["Test words?","",""],"required":false}]}';
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tools.ad@test.invalid', now(), '{}'),
    (sf, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tools.sf@test.invalid', now(), '{}'),
    (pa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tools.pa@test.invalid', now(), '{}'),
    (pb, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tools.pb@test.invalid', now(), '{}'),
    (dr, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tools.dr@test.invalid', now(), '{}'),
    (dx, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tools.dx@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (ad, 'tools.ad@test.invalid', 'Test Admin Tools', 'admin', '{}'), (sf, 'tools.sf@test.invalid', 'Test Staff Tools', 'staff', '{case_studies}'),
    (pa, 'tools.pa@test.invalid', 'Test Person Alpha', 'public', '{}'), (pb, 'tools.pb@test.invalid', 'Test Person Bravo', 'public', '{}'),
    (dr, 'tools.dr@test.invalid', 'Test Doctor A', 'public', '{}'), (dx, 'tools.dx@test.invalid', 'Test Doctor B', 'public', '{}');
  update public.fx_content set value = '{"name":"Test","address":"Test","contact":"Test"}' where key = 'pdpa.controller' and btrim(coalesce(value ->> 'name', '')) = '';
  insert into public.fx_clinics (name, phone) values ('Test Clinic Tools A', '030000001') returning id into ca;
  insert into public.fx_clinics (name) values ('Test Clinic Tools B') returning id into cb;
  insert into public.fx_doctors (id, status, clinic_id, display_name, mmc_no) values (dr, 'approved', ca, 'Dr. Test A', '00001'), (dx, 'approved', cb, 'Dr. Test B', '00002');

  -- own forms: an admin adds one, staff and members cannot
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  begin insert into public.fx_forms (title_en, rater, items) values ('Test form S', 'patient', items); r := r || ('FAIL staff added a form')::text;
  exception when others then r := r || ('ok only an admin adds a form')::text; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_forms (key, title_en, rater, items) values ('x_chosenbyhand', 'Test form P', 'patient', items) returning key into k;
  insert into public.fx_forms (title_en, rater, items) values ('Test form A', 'assessor', items) returning key into ka;
  r := r || (case when k ~ '^x_[a-z]{10}$' and k <> 'x_chosenbyhand' then 'ok the key is made by the database' else 'FAIL key ' || k end)::text;
  begin insert into public.fx_forms (title_en, rater, items) values ('Test form bad', 'patient', '[{"k":"a","type":"choice","label":["x","",""],"options":[[1,"one","",""],[1,"again","",""]]}]'); r := r || ('FAIL two choices with one number')::text;
  exception when others then r := r || ('ok two choices cannot share a number')::text; end;
  reset role;

  -- a study: its forms, its questions
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  begin insert into public.fx_studies (code, title, instruments) values ('ZQTA', 'Tools test study', '{x_nosuchform}'); r := r || ('FAIL a form that does not exist was accepted')::text;
  exception when others then r := r || ('ok a form that does not exist is refused')::text; end;
  begin insert into public.fx_studies (code, title, focus, join_form) values ('ZQTA', 'Tools test study', 'dry', '{"questions":[{"k":"q1","type":"one","label":["x","",""],"options":[]}]}'); r := r || ('FAIL a question with no choices was accepted')::text;
  exception when others then r := r || ('ok a question with no choices is refused')::text; end;
  insert into public.fx_studies (code, title, visits, instruments, focus, join_form) values ('ZQTA', 'Tools test study', '{0,14}', array['itch_nrs', 'iga', k, ka], 'dry', form) returning id into st;
  insert into public.fx_studies (code, title) values ('ZQTB', 'Tools test study two') returning id into se;
  update public.fx_studies set status = 'open' where id = st;
  insert into public.fx_study_access (study_id, email) values (st, 'tools.pa@test.invalid'), (st, 'tools.pb@test.invalid'), (st, 'tools.dr@test.invalid');
  insert into public.fx_study_clinics (study_id, clinic_id) values (st, ca);
  begin delete from public.fx_studies where id = se; r := r || ('FAIL staff deleted a study from the browser')::text;
  exception when others then r := r || ('ok a study cannot be deleted from the browser')::text; end;
  reset role;

  -- joining: the questions are checked, a doctor is refused, a pair is a skin type
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.fx_enrol(st, d || '{"answers":{"q1":0}}', 'Test Person Alpha', 'en', ''); r := r || ('FAIL a doctor joined')::text;
  exception when others then r := r || (case when sqlerrm like 'A doctor or assessor account cannot join%' then 'ok a doctor account cannot join' else 'FAIL doctor: ' || sqlerrm end)::text; end;
  select count(*) into n from public.fx_doctor_studies() x where x.id = st; r := r || (case when n = 1 then 'ok the clinic''s doctor sees the study with no patient yet' else 'FAIL doctor A studies ' || n end)::text;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', dx, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_doctor_studies() x where x.id = st; r := r || (case when n = 0 then 'ok another clinic''s doctor does not' else 'FAIL doctor B studies ' || n end)::text;
  select count(*) into n from public.fx_study_clinics x where x.study_id = st; r := r || (case when n = 0 then 'ok ...nor the clinics of it' else 'FAIL doctor B reads study clinics' end)::text;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.fx_enrol(st, d, 'Test Person Alpha', 'en', ''); r := r || ('FAIL joined without a required answer')::text;
  exception when others then r := r || (case when sqlerrm like 'Please answer: Test choice?%' then 'ok a required question must be answered' else 'FAIL required: ' || sqlerrm end)::text; end;
  begin perform public.fx_enrol(st, d || '{"answers":{"q1":7}}', 'Test Person Alpha', 'en', ''); r := r || ('FAIL a choice that is not there')::text;
  exception when others then r := r || ('ok a choice that is not there is refused')::text; end;
  begin perform public.fx_enrol(st, d || '{"answers":{"q1":1},"clinic_name":"Test Unlisted Clinic"}', 'Test Person Alpha', 'en', ''); r := r || ('FAIL an unlisted clinic with no number')::text;
  exception when others then r := r || ('ok an unlisted clinic needs its number')::text; end;
  select x.id into ea from public.fx_enrol(st, d || '{"skin_type":"normal_dry","answers":{"q1":1,"q2":[0,2],"q3":12.5,"q4":true,"q5":"  words  ","q9":"ignored"},"clinic_name":"Test Unlisted Clinic","clinic_phone":"030000002"}', 'Test Person Alpha', 'en', '') x;
  j := public.fx_ticket_extra(ea);
  r := r || (case when j -> 'answers' -> 0 ->> 'a' = 'Second' and j -> 'answers' -> 1 ->> 'a' = 'A; C' and (j -> 'answers' -> 2 ->> 'a')::numeric = 12.5 and j -> 'answers' -> 3 ->> 'a' = 'Yes' and j -> 'answers' -> 4 ->> 'a' = 'words' and jsonb_array_length(j -> 'answers') = 5
    then 'ok the answers are kept with their words' else 'FAIL answers ' || (j -> 'answers')::text end)::text;
  r := r || (case when j ->> 'clinic_name' = 'Test Unlisted Clinic' and j ->> 'clinic_phone' = '030000002' then 'ok ...and the unlisted clinic with its number' else 'FAIL typed clinic' end)::text;
  -- the clinics of the study, enforced
  begin perform public.fx_set_clinic(ea, cb, null); r := r || ('FAIL a clinic outside the study was taken')::text;
  exception when others then r := r || (case when sqlerrm like 'This case study does not run at that clinic%' then 'ok only the study''s clinics can be chosen' else 'FAIL clinic: ' || sqlerrm end)::text; end;
  perform public.fx_set_clinic(ea, ca, null);
  j := public.fx_ticket_extra(ea); r := r || (case when j ->> 'clinic_name' = '' then 'ok choosing a listed clinic clears the typed one' else 'FAIL typed clinic stayed' end)::text;
  reset role;
  select e.skin_type into t from public.fx_enrolments e where e.id = ea; r := r || (case when t = 'normal_dry' then 'ok a pair is kept as the skin type' else 'FAIL skin ' || t end)::text;

  -- the doctor of that clinic reads the answers, never a typed clinic; the other doctor reads nothing
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); set local role authenticated;
  j := public.fx_ticket_extra(ea); r := r || (case when jsonb_array_length(j -> 'answers') = 5 and not j ? 'clinic_name' then 'ok the clinic''s doctor reads the answers only' else 'FAIL doctor A ' || j::text end)::text;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', dx, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.fx_ticket_extra(ea); r := r || ('FAIL another clinic''s doctor read the answers')::text; exception when others then r := r || ('ok another clinic''s doctor is refused')::text; end;
  reset role;

  -- the typed clinic takes the ticket off the listed one
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.fx_set_clinic_note(ea, 'Test Unlisted Clinic', '03-000 0003');
  reset role;
  select count(*) into n from public.fx_enrolment_clinic l where l.enrolment_id = ea; r := r || (case when n = 0 then 'ok an unlisted clinic opens the ticket to no doctor' else 'FAIL still linked' end)::text;

  -- nobody changes the answers afterwards; staff cannot write the typed clinic past its function
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_enrolments set answers = '[]', clinic_name = 'Changed', status = 'active' where id = ea;
  select e.answers, e.clinic_name into j, t from public.fx_enrolments e where e.id = ea;
  r := r || (case when jsonb_array_length(j) = 5 and t = 'Test Unlisted Clinic' then 'ok answers cannot be changed afterwards' else 'FAIL answers changed' end)::text;
  reset role;

  -- an own participant form counts as due, is filled in, and is then frozen
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  select public.fx_my_forms_due() into n; r := r || (case when n = 2 then 'ok an own form counts among the forms due' else 'FAIL forms due (want 2) ' || n end)::text;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (ea, 0, k, 'patient', '{"a":1,"b":3,"c":1}', 5);
  select public.fx_my_forms_due() into n; r := r || (case when n = 1 then 'ok ...and no longer once filled in' else 'FAIL forms due after (want 1) ' || n end)::text;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  begin update public.fx_forms set items = '[{"k":"a","type":"yesno","label":["Other","",""]}]' where key = k; r := r || ('FAIL a filled in form was changed')::text;
  exception when others then r := r || ('ok a form that was filled in cannot change its questions')::text; end;
  update public.fx_forms set title_ms = 'Tajuk ujian', active = false where key = k; get diagnostics n = row_count; r := r || (case when n = 1 then 'ok ...but can be renamed and archived' else 'FAIL archive form' end)::text;
  begin delete from public.fx_forms where key = k; r := r || ('FAIL a used form was deleted')::text; exception when others then r := r || ('ok a used form cannot be deleted')::text; end;
  update public.fx_studies set summary = 'Still saves' where id = st;   -- a study keeps a form that was archived after it was ticked
  begin update public.fx_studies set instruments = array[k] where id = se; r := r || ('FAIL an archived form was taken by another study')::text;
  exception when others then r := r || ('ok an archived form cannot be taken by another study')::text; end;

  -- a person's copy holds the answers and the gift journey; the marks and the archive
  update public.fx_studies set journey = '{"gifts":[0]}' where id = st;
  update public.fx_enrolments set status = 'accepted' where id = ea;
  perform public.fx_journey_mark(ea, 'gift:0', 'given');
  j := public.fx_export_person(pa);
  r := r || (case when jsonb_array_length(j -> 'journey') = 1 and jsonb_array_length(j -> 'tickets' -> 0 -> 'answers') = 5 and j -> 'tickets' -> 0 ->> 'clinic_phone' = '03-000 0003' then 'ok a person''s copy holds the answers, the typed clinic and the gift journey' else 'FAIL export' end)::text;
  reset role;
  insert into public.fx_study_requests (study_id, user_id, email, full_name) values (st, pb, 'tools.pb@test.invalid', 'Test Person Bravo');
  select count(*) into n from public.fx__telegram_waiting() w where w.target = st::text || ':' || pb::text; r := r || (case when n = 1 then 'ok a request waits for Telegram while the study is open' else 'FAIL telegram waiting ' || n end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;

  -- removing: not with a ticket, not with the wrong code; without one, it goes with its invitations
  update public.fx_studies set status = 'archived' where id = st;
  reset role;
  select count(*) into n from public.fx__telegram_waiting() w where w.target = st::text || ':' || pb::text; r := r || (case when n = 0 then 'ok ...and is cleared when the study is archived' else 'FAIL telegram still waiting' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.fx_remove_study(st, 'ZQTA'); r := r || ('FAIL a study with a ticket was removed')::text;
  exception when others then r := r || (case when sqlerrm like 'This case study has 1 ticket%' then 'ok a study with a ticket cannot be removed' else 'FAIL remove: ' || sqlerrm end)::text; end;
  insert into public.fx_study_access (study_id, email) values (se, 'tools.pb@test.invalid');
  begin perform public.fx_remove_study(se, 'WRONG'); r := r || ('FAIL removed with the wrong code')::text; exception when others then r := r || ('ok the code must be typed')::text; end;
  perform public.fx_remove_study(se, 'zqtb');
  select count(*) into n from public.fx_studies s where s.id = se; r := r || (case when n = 0 then 'ok a study nobody joined is removed' else 'FAIL not removed' end)::text;
  reset role;
  select count(*) into n from public.fx_study_access a where a.study_id = se; r := r || (case when n = 0 then 'ok ...with its invitations' else 'FAIL invitations left' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.fx_remove_study(st, 'ZQTA'); r := r || ('FAIL staff removed a study')::text; exception when others then r := r || (case when sqlerrm like 'Only an admin%' then 'ok only an admin removes a study' else 'FAIL staff remove: ' || sqlerrm end)::text; end;
  reset role;

  -- archived: gone from the cards and the join form, the ticket still readable
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_study_cards() c where c.id = st; r := r || (case when n = 0 then 'ok an archived study has no card' else 'FAIL card' end)::text;
  select count(*) into n from public.fx_my_enrolments() e where e.id = ea; r := r || (case when n = 1 then 'ok ...and its ticket is still readable' else 'FAIL ticket gone' end)::text;
  select public.fx_my_forms_due() into n; r := r || (case when n = 0 then 'ok ...with no form due' else 'FAIL due on archived ' || n end)::text;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pb, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.fx_enrol(st, d || '{"full_name":"Test Person Bravo","answers":{"q1":0}}', 'Test Person Bravo', 'en', ''); r := r || ('FAIL joined an archived study')::text;
  exception when others then r := r || ('ok nobody joins an archived study')::text; end;
  reset role;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
-- (Run once on a throwaway local Postgres 16 holding migrations 0001 to 0053 and a stand-in for Supabase's auth and
--  storage schemas: every item said ok. It has not been run on the live database.)

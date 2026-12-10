-- Hardening after a security and bug review of 0001.

-- 1. A member edits their own name and phone: neither may be used to store an unlimited amount of text.
alter table public.fx_profiles
  add constraint fx_profiles_full_name_len check (full_name is null or length(full_name) <= 120),
  add constraint fx_profiles_phone_len check (phone is null or length(phone) <= 40),
  add constraint fx_profiles_staff_note_len check (staff_note is null or length(staff_note) <= 300);

-- 2. Withdrawal is a dated fact. Whoever records it (the patient, or staff on the patient's word), the
--    date is set once by the database, the optional "show without my name" consent ends with it, and
--    neither the date nor the reason can be rewritten afterwards.
create or replace function public.fx_guard_enrolment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare keep public.fx_enrolments;
begin
  keep := old;
  keep.status := new.status; keep.staff_note := left(coalesce(new.staff_note, ''), 2000);
  keep.consent_publish := new.consent_publish and old.consent_publish;   -- can be taken back, never added by someone else
  keep.updated_at := now(); keep.updated_by := auth.uid();
  if old.status = 'withdrawn' and new.status <> 'withdrawn' then
    raise exception 'This patient withdrew. They would have to join again themselves.';
  end if;
  if new.status = 'withdrawn' and old.status <> 'withdrawn' then
    keep.withdrawn_at := now(); keep.withdrawn_reason := left(coalesce(new.withdrawn_reason, ''), 500); keep.consent_publish := false;
  end if;
  if old.status <> new.status then
    perform public.fx_log('enrolment.status', old.ticket, jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return keep;
end;
$$;

-- 3. Joining: the state is required, and the browser's user-agent string is no longer kept. The notice
--    does not list it, so it is not collected.
create or replace function public.fx_enrol(p_study uuid, p_details jsonb, p_signature text, p_lang text, p_user_agent text)
returns table (id uuid, ticket text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.fx_profiles;
  st public.fx_studies;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  lang text := case when p_lang = 'ms' then 'ms' else 'en' end;
  ver text; notice text; ctl jsonb; yr integer; nm text; sig text; n integer; tk text; new_id uuid;
  this_year integer := extract(year from now() at time zone 'Asia/Kuala_Lumpur')::integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into me from public.fx_profiles p where p.id = auth.uid();
  if not found or me.status <> 'active' then raise exception 'Your account is not active.'; end if;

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
  select value into ctl from public.fx_content where key = 'pdpa.controller';
  if coalesce(ver, '') = '' or coalesce(notice, '') = '' then raise exception 'The consent notice is not ready yet.'; end if;
  notice := replace(replace(replace(notice, '{name}', coalesce(ctl ->> 'name', '')), '{address}', coalesce(ctl ->> 'address', '')),
                    '{contact}', coalesce(ctl ->> 'contact', ''));

  select * into st from public.fx_studies s where s.id = p_study for update;
  if not found or st.status <> 'open' then raise exception 'This case study is not open.'; end if;
  if exists (select 1 from public.fx_enrolments e where e.study_id = st.id and e.user_id = me.id) then
    raise exception 'You have already joined this case study.';
  end if;

  insert into public.fx_ticket_counters as c (study_id, n) values (st.id, 1)
    on conflict (study_id) do update set n = c.n + 1
    returning c.n into n;
  tk := st.code || '-' || to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YY') || '-' || lpad(n::text, 4, '0');

  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type,
      concerns, concern_note, current_treatment, allergies, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, consent_publish,
      signature_name, consent_version, consent_lang, consent_notice, user_agent)
  values (tk, st.id, me.id, left(nm, 120), me.email, left(btrim(d ->> 'phone'), 40), yr,
      coalesce(nullif(d ->> 'gender', ''), 'undisclosed'), left(btrim(d ->> 'state'), 60),
      coalesce(nullif(d ->> 'skin_type', ''), 'unsure'),
      coalesce((select array_agg(left(x, 40)) from jsonb_array_elements_text(coalesce(d -> 'concerns', '[]'::jsonb)) x), '{}'),
      left(coalesce(d ->> 'concern_note', ''), 1000), left(coalesce(d ->> 'current_treatment', ''), 1000),
      left(coalesce(d ->> 'allergies', ''), 1000), coalesce(nullif(d ->> 'pregnant_or_nursing', ''), 'na'),
      true, true, true, coalesce((d ->> 'consent_publish')::boolean, false),
      left(sig, 120), ver, lang, notice, null)
  returning fx_enrolments.id into new_id;

  perform public.fx_log('enrolment.join', tk, jsonb_build_object('study', st.code));
  return query select new_id, tk;
end;
$$;
revoke execute on function public.fx_enrol(uuid, jsonb, text, text, text), public.fx_guard_enrolment() from public, anon;

-- 4. A function that came with the project (it switches row-level security on for new tables) could be
--    called by any visitor. It only ever runs as an event trigger, so nobody needs to call it.
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- 5. The online form is for adults. The draft notice now says so (only where it is still the first draft).
update public.fx_content set value = to_jsonb(replace(value #>> '{}',
    'Taking part is voluntary.', 'Taking part is voluntary, and this online form is for people aged 18 and above.'))
 where key = 'pdpa.notice_en' and (value #>> '{}') not like '%aged 18 and above%';
update public.fx_content set value = to_jsonb(replace(value #>> '{}',
    'Penyertaan adalah secara sukarela.', 'Penyertaan adalah secara sukarela, dan borang dalam talian ini adalah untuk mereka yang berumur 18 tahun ke atas.'))
 where key = 'pdpa.notice_ms' and (value #>> '{}') not like '%18 tahun ke atas%';

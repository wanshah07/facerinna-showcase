-- Chinese (Simplified, as Malaysia uses) as a third language of the portal and the main page.
--
-- The words of the pages are in the code. What the database holds is the legal wording a participant agrees to,
-- and the language it was shown in. This migration only ADDS:
--   1. three empty content rows for an approved Chinese PDPA notice and the two optional consent wordings.
--      Nothing here writes a Chinese legal text: an admin pastes an approved one under Admin > Content.
--      The English and Bahasa Malaysia wordings are not touched.
--   2. fx_enrol() records 'zh' and the Chinese notice ONLY when a Chinese notice exists. While pdpa.notice_zh is
--      empty, a person reading in Chinese is shown the English notice (the portal says so, in Chinese) and the
--      record keeps 'en' and the English text: the language recorded is the language shown.
--   3. a subscriber's language may be 'zh'.

-- 1. The rows. Empty means "not approved yet": the portal falls back to English.
insert into public.fx_content (key, value) values
  ('pdpa.notice_zh', to_jsonb(''::text)),
  ('consent.testimonial_zh', to_jsonb(''::text)),
  ('consent.media_zh', to_jsonb(''::text))
on conflict (key) do nothing;

-- 2. Joining: the same function as in 0034, with the language chosen as described above.
create or replace function public.fx_enrol(p_study uuid, p_details jsonb, p_signature text, p_lang text, p_user_agent text)
returns table (id uuid, ticket text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.fx_profiles;
  st public.fx_studies;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  lang text := case when p_lang in ('ms', 'zh') then p_lang else 'en' end;
  ver text; notice text; ctl jsonb; yr integer; nm text; sig text; n integer; tk text; new_id uuid; prods text[];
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

  insert into public.fx_ticket_counters as c (study_id, n) values (st.id, 1)
    on conflict (study_id) do update set n = c.n + 1
    returning c.n into n;
  tk := st.code || '-' || to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YY') || '-' || lpad(n::text, 4, '0');

  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type,
      concerns, concern_note, current_treatment, allergies, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, consent_publish,
      signature_name, consent_version, consent_lang, consent_notice, user_agent, products)
  values (tk, st.id, me.id, left(nm, 120), me.email, left(btrim(d ->> 'phone'), 40), yr,
      coalesce(nullif(d ->> 'gender', ''), 'undisclosed'), left(btrim(d ->> 'state'), 60),
      coalesce(nullif(d ->> 'skin_type', ''), 'unsure'),
      coalesce((select array_agg(left(x, 40)) from jsonb_array_elements_text(coalesce(d -> 'concerns', '[]'::jsonb)) x), '{}'),
      left(coalesce(d ->> 'concern_note', ''), 1000), left(coalesce(d ->> 'current_treatment', ''), 1000),
      left(coalesce(d ->> 'allergies', ''), 1000), coalesce(nullif(d ->> 'pregnant_or_nursing', ''), 'na'),
      true, true, true, coalesce((d ->> 'consent_publish')::boolean, false),
      left(sig, 120), ver, lang, notice, null, prods)
  returning fx_enrolments.id into new_id;

  perform public.fx_log('enrolment.join', tk, jsonb_build_object('study', st.code));
  -- the two optional consents: the answer is recorded either way, with the wording's version and the time
  perform public.fx_set_consent(new_id, 'testimonial', coalesce((d ->> 'consent_testimonial')::boolean, false), coalesce((d ->> 'consent_testimonial_named')::boolean, false));
  perform public.fx_set_consent(new_id, 'media', coalesce((d ->> 'consent_media')::boolean, false), false);
  return query select new_id, tk;
end;
$$;
revoke execute on function public.fx_enrol(uuid, jsonb, text, text, text) from public, anon;
grant execute on function public.fx_enrol(uuid, jsonb, text, text, text) to authenticated;

-- 3. Subscribers: the language the visitor was reading the main page in.
alter table public.fx_subscribers drop constraint if exists fx_subscribers_lang_check;
alter table public.fx_subscribers add constraint fx_subscribers_lang_check check (lang in ('en', 'ms', 'zh'));
create or replace function public.fx_subscribe(p_email text, p_lang text default 'en', p_agreed boolean default false) returns boolean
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
  insert into public.fx_subscribers (email, lang) values (e, case when p_lang in ('ms', 'zh') then p_lang else 'en' end)
  on conflict (email) do nothing;
  return true;
end;
$$;
revoke execute on function public.fx_subscribe(text, text, boolean) from public;
grant execute on function public.fx_subscribe(text, text, boolean) to anon, authenticated;

/* A self-check to run by hand in the SQL editor after this migration. It makes one test account and one open
   test study, joins three times as that account (once per language case), and then throws everything away: the
   last line raises on purpose, which rolls the whole block back. Read the RESULTS line; every item should say ok.
   Nothing here is a real person, and the Chinese text it uses is a placeholder, not a notice.

do $t$
declare
  pa uuid := gen_random_uuid(); st uuid; r text[] := '{}'; row_ public.fx_enrolments; en_text text; n int;
  d jsonb := '{"full_name":"Test Patient Zh","phone":"0123456789","state":"Selangor","birth_year":1990,
               "consent_pdpa":true,"consent_sensitive":true,"consent_photos":true}';
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (pa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient.zh@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values (pa, 'patient.zh@test.invalid', 'Test Patient Zh', 'public', '{}')
    on conflict (id) do update set full_name = excluded.full_name;
  update public.fx_content set value = '{"name":"Test Co","address":"1 Test Road","contact":"privacy@test.invalid"}'::jsonb where key = 'pdpa.controller';
  insert into public.fx_studies (code, title) values ('ZQZH', 'Language test study') returning id into st;
  update public.fx_studies set status = 'open' where id = st;
  insert into public.fx_study_access (study_id, email) values (st, 'patient.zh@test.invalid');

  select count(*) into n from public.fx_content where key in ('pdpa.notice_zh', 'consent.testimonial_zh', 'consent.media_zh');
  r := r || (case when n = 3 then 'ok the three Chinese rows exist' else 'FAIL Chinese rows missing' end)::text;
  select value #>> '{}' into en_text from public.fx_content where key = 'pdpa.notice_en';

  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  -- a. Chinese asked for, no Chinese notice: English is recorded
  update public.fx_content set value = to_jsonb(''::text) where key = 'pdpa.notice_zh';
  set local role authenticated;
  perform public.fx_enrol(st, d, 'Test Patient Zh', 'zh', '');
  reset role;
  select * into row_ from public.fx_enrolments where study_id = st and user_id = pa;
  r := r || (case when row_.consent_lang = 'en' and row_.consent_notice not like '%{name}%' and row_.consent_notice like left(replace(en_text, '{name}', 'Test Co'), 40) || '%'
    then 'ok no Chinese notice: recorded as English' else 'FAIL no Chinese notice: recorded ' || coalesce(row_.consent_lang, 'null') end)::text;
  delete from public.fx_enrolments where id = row_.id;

  -- b. Chinese asked for, a Chinese notice exists: Chinese is recorded, with the controller filled in
  update public.fx_content set value = to_jsonb('ZH PLACEHOLDER by {name}.'::text) where key = 'pdpa.notice_zh';
  set local role authenticated;
  perform public.fx_enrol(st, d, 'Test Patient Zh', 'zh', '');
  reset role;
  select * into row_ from public.fx_enrolments where study_id = st and user_id = pa;
  r := r || (case when row_.consent_lang = 'zh' and row_.consent_notice = 'ZH PLACEHOLDER by Test Co.'
    then 'ok Chinese notice: recorded as Chinese' else 'FAIL Chinese notice: recorded ' || coalesce(row_.consent_lang, 'null') end)::text;
  delete from public.fx_enrolments where id = row_.id;

  -- c. Bahasa Malaysia and anything unknown behave as before
  set local role authenticated;
  perform public.fx_enrol(st, d, 'Test Patient Zh', 'ms', '');
  reset role;
  select * into row_ from public.fx_enrolments where study_id = st and user_id = pa;
  r := r || (case when row_.consent_lang = 'ms' then 'ok Bahasa Malaysia unchanged' else 'FAIL Bahasa Malaysia recorded ' || coalesce(row_.consent_lang, 'null') end)::text;
  delete from public.fx_enrolments where id = row_.id;
  set local role authenticated;
  perform public.fx_enrol(st, d, 'Test Patient Zh', 'xx', '');
  reset role;
  select * into row_ from public.fx_enrolments where study_id = st and user_id = pa;
  r := r || (case when row_.consent_lang = 'en' then 'ok unknown language is English' else 'FAIL unknown language recorded ' || coalesce(row_.consent_lang, 'null') end)::text;

  -- d. a subscriber's language
  perform public.fx_subscribe('sub.zh@test.invalid', 'zh', true);
  select count(*) into n from public.fx_subscribers where email = 'sub.zh@test.invalid' and lang = 'zh';
  r := r || (case when n = 1 then 'ok subscriber kept as zh' else 'FAIL subscriber language' end)::text;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
-- (The block above has not been run: this migration was written without access to the database. If an item
--  says FAIL, or the block stops before RESULTS, read the message: it names the step.)

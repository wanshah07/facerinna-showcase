-- The optional consents at joining become one set of three, with no overlap.
--
-- Before this, a participant met three optional ticks that ran into each other:
--   * the old tick on the join form, "FACERINNA may show my photographs and results without my name for education
--     and marketing" (column consent_publish, from 0001: no wording version, no date, no way to give it or take it
--     back on the ticket, and nothing in the portal read it when saying what the photographs may be used for);
--   * "testimonial" (0034), with or without the name;
--   * "media" (0034), which covered two different things at once: being photographed or filmed, AND the use of the
--     before-and-after photographs added in the study, with the face possibly recognisable.
--
-- From here on there are three, each its own tick, each with its own wording, version and date, each given or
-- withdrawn only by the participant through fx_set_consent():
--   testimonial   what the participant says or writes, with or without their name            (wording unchanged)
--   publish       the study photographs and results shown WITHOUT the name                    (new wording)
--   media         being photographed or filmed at a content shooting, possibly recognisable   (narrower wording)
--
-- What existing records keep (nothing is widened, and no "no" becomes a "yes"):
--   * consent_publish = true stays true and is marked as given under the join form's wording: version 'join-v1',
--     date = the day they joined (the only moment that tick could be given). It is NOT moved to the new wording.
--   * consent_publish = false stays false, with no version and no date (it is not known whether that was a "no" at
--     joining or a yes taken back later, so no date is invented).
--   * consent_media = true stays true with the version and date it had, and consent_media_covers_photos = true
--     records that this yes was given under the earlier wording, which also covered the study photographs. A media
--     yes given after this migration is for the content shooting only, and has covers_photos = false.
--   * consent_media = false, and everything about the testimonial, are untouched.
--   * the earlier wordings are kept readable in fx_content (consent.media_v1_*, consent.publish_v1_*), so a record
--     made under them can still show what was agreed.
-- No column is dropped. The notice a participant signs to take part (pdpa.notice_*) and pdpa.version are not touched.

-- 1. The record: the wording version and the date for "publish", and the marker for an earlier media yes.
alter table public.fx_enrolments
  add column consent_publish_version text,
  add column consent_publish_at timestamptz,                               -- null with a "no": no date on record
  add column consent_media_covers_photos boolean not null default false;   -- true: a media yes under the earlier, wider wording

-- The guard would put a migration's own write back (it only lets the participant change a consent), so it is
-- switched off for these two statements and on again straight after. Both run inside this migration's transaction.
alter table public.fx_enrolments disable trigger fx_guard_enrolment;
update public.fx_enrolments set consent_publish_version = 'join-v1', consent_publish_at = consented_at where consent_publish;
update public.fx_enrolments set consent_media_covers_photos = true where consent_media;
alter table public.fx_enrolments enable trigger fx_guard_enrolment;
alter table public.fx_enrolments
  add constraint fx_enrolments_covers_needs_media check (consent_media or not consent_media_covers_photos);

-- 2. The wordings.
--    a. The earlier ones are kept, exactly as they stand at this moment, under their own keys.
insert into public.fx_content (key, value)
select replace(key, 'consent.media_', 'consent.media_v1_'), value from public.fx_content
 where key in ('consent.media_version', 'consent.media_en', 'consent.media_ms', 'consent.media_zh')
on conflict (key) do nothing;
insert into public.fx_content (key, value) values
  ('consent.publish_v1_version', to_jsonb('join-v1'::text)),
  ('consent.publish_v1_en', to_jsonb('Optional: FACERINNA may show my photographs and results without my name for education and marketing.'::text)),
  ('consent.publish_v1_ms', to_jsonb('Pilihan: FACERINNA boleh menunjukkan gambar dan keputusan saya tanpa nama saya untuk tujuan pendidikan dan pemasaran.'::text))
on conflict (key) do nothing;

--    b. "publish": new. A row saved empty before this ran is filled in; wording someone has written is left alone.
insert into public.fx_content (key, value) values
  ('consent.publish_version', to_jsonb('2026-12-20'::text)),
  ('consent.publish_en', to_jsonb($en$If you agree, FACERINNA (MY VIRTUE RINNA SDN. BHD. 1582683K / 202401036836) may show the photographs of the skin area that you add in this case study, and your results in this case study, without your name. It may show them in its educational and marketing materials (including printed materials and advertisements), on its website, on its social media pages and at its events. Your name is not shown with them. A photograph of the skin on your face may show part or all of your face, so a person who knows you may still recognise you.

Without this permission your photographs and results are kept for the study record only. They are seen only by you, by the FACERINNA case study team and, if your ticket is linked to a clinic, by that clinic's approved doctors.

This is voluntary. Saying no does not affect your place in the case study in any way.

You can withdraw this permission at any time, on your ticket in the portal or by contacting us. From then on we will not use your photographs or results in anything new. Something already published or printed before you withdraw may not be fully recallable, but we will take it down from our own pages when you ask.$en$::text)),
  ('consent.publish_ms', to_jsonb($ms$Jika anda bersetuju, FACERINNA (MY VIRTUE RINNA SDN. BHD. 1582683K / 202401036836) boleh menunjukkan gambar bahagian kulit yang anda tambah dalam kajian kes ini, dan keputusan anda dalam kajian kes ini, tanpa nama anda. Ia boleh ditunjukkan dalam bahan pendidikan dan pemasarannya (termasuk bahan bercetak dan iklan), di laman webnya, di laman media sosialnya dan di acaranya. Nama anda tidak ditunjukkan bersamanya. Gambar kulit pada muka anda mungkin menunjukkan sebahagian atau seluruh wajah anda, jadi orang yang mengenali anda mungkin masih dapat mengecam anda.

Tanpa kebenaran ini, gambar dan keputusan anda disimpan untuk rekod kajian sahaja. Ia hanya dilihat oleh anda, oleh pasukan kajian kes FACERINNA dan, jika tiket anda dikaitkan dengan sebuah klinik, oleh doktor klinik itu yang telah diluluskan.

Ini adalah sukarela. Jika anda tidak bersetuju, penyertaan anda dalam kajian kes tidak terjejas sama sekali.

Anda boleh menarik balik kebenaran ini pada bila-bila masa, pada tiket anda dalam portal atau dengan menghubungi kami. Selepas itu kami tidak akan menggunakan gambar atau keputusan anda dalam apa-apa bahan baharu. Bahan yang telah diterbitkan atau dicetak sebelum anda menarik balik mungkin tidak dapat ditarik semula sepenuhnya, tetapi kami akan menurunkannya daripada laman kami sendiri apabila anda meminta.$ms$::text)),
  ('consent.publish_zh', to_jsonb(''::text))
on conflict (key) do update set value = excluded.value where btrim(coalesce(public.fx_content.value #>> '{}', '')) = '';

--    c. "media": the wording is replaced, because what the tick means has changed (the study photographs are now
--       under "publish"). This overwrites whatever stands there, also wording an admin rewrote: the earlier text
--       is the copy kept in (a). A Chinese version of the earlier wording is emptied for the same reason, so a
--       reader in Chinese is shown the English wording until an approved Chinese one is entered under Content.
update public.fx_content set value = to_jsonb($en$If you agree, FACERINNA (MY VIRTUE RINNA SDN. BHD. 1582683K / 202401036836) may photograph or film you at a content shooting, and may use those photographs and videos in content for its social media pages, its website, its advertisements, its printed materials and its events. Your face may be recognisable in this content. Your name is not shown unless you have also agreed to that.

This permission is only about photographs and videos taken at a content shooting. It does not cover the photographs you add in this case study: that is a separate permission.

This is voluntary. Saying no does not affect your place in the case study in any way.

You can withdraw this permission at any time, on your ticket in the portal or by contacting us. From then on we will not photograph or film you, and we will not use your photographs or videos in anything new. Something already published before you withdraw may not be fully recallable, but we will take it down from our own pages when you ask.$en$::text)
 where key = 'consent.media_en';
update public.fx_content set value = to_jsonb($ms$Jika anda bersetuju, FACERINNA (MY VIRTUE RINNA SDN. BHD. 1582683K / 202401036836) boleh mengambil gambar atau merakam video anda dalam sesi penggambaran kandungan, dan boleh menggunakan gambar dan video itu dalam kandungan untuk laman media sosial, laman web, iklan, bahan bercetak dan acaranya. Wajah anda mungkin dapat dikenali dalam kandungan ini. Nama anda tidak ditunjukkan melainkan anda juga bersetuju dengannya.

Kebenaran ini hanya untuk gambar dan video yang diambil dalam sesi penggambaran kandungan. Ia tidak meliputi gambar yang anda tambah dalam kajian kes ini: itu ialah kebenaran yang berasingan.

Ini adalah sukarela. Jika anda tidak bersetuju, penyertaan anda dalam kajian kes tidak terjejas sama sekali.

Anda boleh menarik balik kebenaran ini pada bila-bila masa, pada tiket anda dalam portal atau dengan menghubungi kami. Selepas itu kami tidak akan mengambil gambar atau merakam video anda, dan tidak akan menggunakan gambar atau video anda dalam apa-apa bahan baharu. Bahan yang telah diterbitkan sebelum anda menarik balik mungkin tidak dapat ditarik semula sepenuhnya, tetapi kami akan menurunkannya daripada laman kami sendiri apabila anda meminta.$ms$::text)
 where key = 'consent.media_ms';
update public.fx_content set value = to_jsonb(''::text) where key = 'consent.media_zh';
-- the version moves on because the wording changed (and is never left equal to the earlier one)
update public.fx_content
   set value = to_jsonb((case when (value #>> '{}') = '2026-12-20' then '2026-12-20b' else '2026-12-20' end)::text)
 where key = 'consent.media_version';

-- 3. What may change on a ticket after it is made. As in 0034, plus: "publish" is now given or withdrawn by the
--    participant through fx_set_consent() like the other two, with its version and date. As before, anyone who may
--    change the ticket can still take "publish" back (never add it), and withdrawing from the study ends all three.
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

-- 4. Giving or withdrawing one of the three consents. Only on the caller's own ticket. A consent can be withdrawn
--    on any ticket of theirs, also a closed one; it can be given only while the ticket is open. A yes is stamped
--    with the version of the wording in force now. A withdrawal keeps the version that had been agreed to, so the
--    record still shows which wording the earlier yes was given under; a plain "no" is stamped with the version shown.
create or replace function public.fx_set_consent(p_enrolment uuid, p_kind text, p_on boolean, p_named boolean default false) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments; ver text; body text; yes boolean := coalesce(p_on, false); named boolean; had boolean; was text; stamp text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_kind is null or p_kind not in ('testimonial', 'publish', 'media') then raise exception 'Unknown consent.'; end if;
  select * into e from public.fx_enrolments x where x.id = p_enrolment and x.user_id = auth.uid() for update;
  if not found then raise exception 'Not found'; end if;
  if yes and e.status in ('withdrawn', 'declined') then raise exception 'This ticket is closed, so a new consent cannot be added to it.'; end if;
  select value #>> '{}' into ver from public.fx_content where key = 'consent.' || p_kind || '_version';
  select value #>> '{}' into body from public.fx_content where key = 'consent.' || p_kind || '_en';
  if yes and (coalesce(btrim(ver), '') = '' or coalesce(btrim(body), '') = '') then raise exception 'This consent is not ready yet.'; end if;
  named := yes and p_kind = 'testimonial' and coalesce(p_named, false);
  had := case p_kind when 'testimonial' then e.consent_testimonial when 'publish' then e.consent_publish else e.consent_media end;
  was := case p_kind when 'testimonial' then e.consent_testimonial_version when 'publish' then e.consent_publish_version else e.consent_media_version end;
  stamp := case when not yes and had and coalesce(btrim(was), '') <> '' then was else left(ver, 60) end;
  perform set_config('fx.consent_write', '1', true);
  if p_kind = 'testimonial' then
    update public.fx_enrolments x set consent_testimonial = yes, consent_testimonial_named = named,
           consent_testimonial_version = stamp, consent_testimonial_at = now() where x.id = e.id;
  elsif p_kind = 'publish' then
    update public.fx_enrolments x set consent_publish = yes, consent_publish_version = stamp, consent_publish_at = now() where x.id = e.id;
  else
    -- a yes given from now on is for the content shooting only: it never covers the study photographs
    update public.fx_enrolments x set consent_media = yes, consent_media_covers_photos = false,
           consent_media_version = stamp, consent_media_at = now() where x.id = e.id;
  end if;
  perform set_config('fx.consent_write', '', true);
  perform public.fx_log('consent.' || p_kind, e.ticket,
    jsonb_build_object('value', yes, 'version', stamp) || case when p_kind = 'testimonial' then jsonb_build_object('named', named) else '{}'::jsonb end);
  return true;
end;
$$;
revoke execute on function public.fx_set_consent(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.fx_set_consent(uuid, text, boolean, boolean) to authenticated;

-- 5. Joining: the same function as in 0041, except for "publish". The old join form sent its tick as
--    consent_publish, under the old one-line wording. That key is no longer read: a page still open from before
--    this change cannot record a yes to a wording it did not show. The join form now sends consent_show_unnamed,
--    and the answer goes through fx_set_consent() like the other two, so it carries its version and date.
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
      true, true, true, false,
      left(sig, 120), ver, lang, notice, null, prods)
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

-- 6. What a participant sees of their own tickets now also carries the version and date of "publish", and whether
--    a media yes is one given under the earlier wording. Still never the staff note.
drop function public.fx_my_enrolments();
create function public.fx_my_enrolments()
returns table (id uuid, ticket text, study_id uuid, study_title text, study_code text, status text,
               consented_at timestamptz, consent_version text, consent_publish boolean, withdrawn_at timestamptz,
               visits int[], instruments text[], started_on date, stop_intent_at timestamptz,
               consent_testimonial boolean, consent_testimonial_named boolean, consent_testimonial_version text, consent_testimonial_at timestamptz,
               consent_media boolean, consent_media_version text, consent_media_at timestamptz,
               products text[], products_locked boolean, study_products text,
               consent_publish_version text, consent_publish_at timestamptz, consent_media_covers_photos boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id, e.ticket, e.study_id, s.title, s.code, e.status, e.consented_at, e.consent_version, e.consent_publish, e.withdrawn_at,
         s.visits, s.instruments, coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date), e.stop_intent_at,
         e.consent_testimonial, e.consent_testimonial_named, e.consent_testimonial_version, e.consent_testimonial_at,
         e.consent_media, e.consent_media_version, e.consent_media_at,
         e.products, e.products_locked, s.products,
         e.consent_publish_version, e.consent_publish_at, e.consent_media_covers_photos
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
   where e.user_id = auth.uid()
   order by e.consented_at desc;
$$;
revoke execute on function public.fx_my_enrolments() from public, anon;
grant execute on function public.fx_my_enrolments() to authenticated;

/* A self-check to run by hand in the SQL editor after this migration. It makes two test accounts and one open test
   study, writes two tickets the way they stood BEFORE this migration (one with the old publish tick and the old
   media yes, one with neither), joins once the new way, and then throws everything away: the last line raises on
   purpose, which rolls the whole block back. Read the RESULTS line; every item should say ok.
   Nothing here is a real person.

do $t$
declare
  pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); st uuid; st2 uuid; ea uuid; eb uuid; ec uuid; n int; t text;
  r text[] := '{}'; row_ public.fx_enrolments; mine record;
  d jsonb := '{"full_name":"Test Patient One","phone":"0123456789","state":"Selangor","birth_year":1990,
               "consent_pdpa":true,"consent_sensitive":true,"consent_photos":true}';
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (pa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient.one@test.invalid', now(), '{}'),
    (pb, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient.two@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (pa, 'patient.one@test.invalid', 'Test Patient One', 'public', '{}'), (pb, 'patient.two@test.invalid', 'Test Patient Two', 'public', '{}')
    on conflict (id) do update set full_name = excluded.full_name;
  update public.fx_content set value = '{"name":"Test Co","address":"1 Test Road","contact":"privacy@test.invalid"}'::jsonb where key = 'pdpa.controller';
  insert into public.fx_studies (code, title) values ('ZQCT', 'Consent test study') returning id into st;
  insert into public.fx_studies (code, title) values ('ZQCU', 'Consent test study two') returning id into st2;
  update public.fx_studies set status = 'open' where id in (st, st2);
  insert into public.fx_study_access (study_id, email) values (st, 'patient.one@test.invalid'), (st, 'patient.two@test.invalid'), (st2, 'patient.one@test.invalid');

  -- the wordings
  select count(*) into n from public.fx_content where key in ('consent.publish_version', 'consent.publish_en', 'consent.publish_ms', 'consent.publish_zh',
    'consent.publish_v1_en', 'consent.publish_v1_ms', 'consent.media_v1_en', 'consent.media_v1_ms', 'consent.media_v1_version');
  r := r || (case when n = 9 then 'ok the publish wording and the kept earlier wordings exist' else 'FAIL wording rows: ' || n end)::text;
  select count(*) into n from public.fx_content where key in ('consent.publish_zh', 'consent.media_zh', 'consent.testimonial_zh') and btrim(value #>> '{}') = '';
  r := r || (case when n >= 2 then 'ok no Chinese wording was written for publish or media' else 'FAIL a Chinese wording is filled' end)::text;
  select value #>> '{}' into t from public.fx_content where key = 'consent.media_version';
  r := r || (case when t is distinct from (select value #>> '{}' from public.fx_content where key = 'consent.media_v1_version') then 'ok the media version moved on' else 'FAIL media version unchanged' end)::text;
  select count(*) into n from public.fx_content where key = 'pdpa.version';
  r := r || ('note pdpa.version is not touched by this migration (rows: ' || n || ')')::text;

  -- two tickets as they stood before: written with the guard off, exactly as step 1 of the migration found them
  alter table public.fx_enrolments disable trigger fx_guard_enrolment;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, consent_publish, signature_name, consent_version, consent_lang, consent_notice, consented_at,
      consent_media, consent_media_version, consent_media_at)
    values ('ZQCT-00-0001', st, pa, 'Test Patient One', 'patient.one@test.invalid', '0123456789', 1990, 'undisclosed', 'Selangor', 'unsure', 'na',
      true, true, true, true, 'Test Patient One', 'v-test', 'en', 'Notice.', now() - interval '3 days', true, '2026-12-18b', now() - interval '3 days')
    returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, consent_publish, signature_name, consent_version, consent_lang, consent_notice)
    values ('ZQCT-00-0002', st, pb, 'Test Patient Two', 'patient.two@test.invalid', '0123456789', 1990, 'undisclosed', 'Selangor', 'unsure', 'na',
      true, true, true, false, 'Test Patient Two', 'v-test', 'en', 'Notice.')
    returning id into eb;
  -- the same two statements as step 1
  update public.fx_enrolments set consent_publish_version = 'join-v1', consent_publish_at = consented_at where consent_publish and id in (ea, eb);
  update public.fx_enrolments set consent_media_covers_photos = true where consent_media and id in (ea, eb);
  alter table public.fx_enrolments enable trigger fx_guard_enrolment;

  select * into row_ from public.fx_enrolments where id = ea;
  r := r || (case when row_.consent_publish and row_.consent_publish_version = 'join-v1' and row_.consent_publish_at = row_.consented_at
                   and row_.consent_media and row_.consent_media_covers_photos and row_.consent_media_version = '2026-12-18b'
    then 'ok an old yes stays a yes, marked with the wording it was given under' else 'FAIL old yes mapping' end)::text;
  select * into row_ from public.fx_enrolments where id = eb;
  r := r || (case when not row_.consent_publish and row_.consent_publish_version is null and row_.consent_publish_at is null
                   and not row_.consent_media and not row_.consent_media_covers_photos and not row_.consent_testimonial
    then 'ok an old no stays a no, with no date invented' else 'FAIL old no mapping' end)::text;

  -- someone else cannot give, and staff-style writes cannot add, a consent
  perform set_config('request.jwt.claims', json_build_object('sub', pb, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin perform public.fx_set_consent(ea, 'publish', true); r := r || ('FAIL another member changed a consent')::text;
  exception when others then r := r || ('ok another member cannot change a consent')::text; end;
  begin perform public.fx_set_consent(eb, 'something', true); r := r || ('FAIL unknown kind accepted')::text;
  exception when others then r := r || ('ok an unknown kind is refused')::text; end;
  reset role;
  update public.fx_enrolments set consent_publish = true, consent_media = true, consent_media_covers_photos = true where id = eb;
  select * into row_ from public.fx_enrolments where id = eb;
  r := r || (case when not row_.consent_publish and not row_.consent_media and not row_.consent_media_covers_photos
    then 'ok a write that is not the participant''s own cannot add a consent' else 'FAIL a consent was added from outside' end)::text;

  -- the second patient gives publish and media under the new wordings
  set local role authenticated;
  perform public.fx_set_consent(eb, 'publish', true);
  perform public.fx_set_consent(eb, 'media', true);
  reset role;
  select * into row_ from public.fx_enrolments where id = eb;
  r := r || (case when row_.consent_publish and row_.consent_publish_version = (select value #>> '{}' from public.fx_content where key = 'consent.publish_version')
                   and row_.consent_media and not row_.consent_media_covers_photos
                   and row_.consent_media_version = (select value #>> '{}' from public.fx_content where key = 'consent.media_version')
    then 'ok a new yes carries the new version, and a new media yes does not cover the study photographs' else 'FAIL new yes' end)::text;

  -- the first patient withdraws the old publish yes and the old media yes: both end, the versions stay
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  perform public.fx_set_consent(ea, 'publish', false);
  perform public.fx_set_consent(ea, 'media', false);
  select m.consent_publish, m.consent_publish_version, m.consent_media, m.consent_media_covers_photos into mine from public.fx_my_enrolments() m where m.id = ea;
  reset role;
  select * into row_ from public.fx_enrolments where id = ea;
  r := r || (case when not row_.consent_publish and row_.consent_publish_version = 'join-v1' and row_.consent_publish_at > row_.consented_at
                   and not row_.consent_media and not row_.consent_media_covers_photos and row_.consent_media_version = '2026-12-18b'
    then 'ok an old yes can be withdrawn, and the record still names the wording it was given under' else 'FAIL withdrawing an old yes' end)::text;
  r := r || (case when mine.consent_publish = false and mine.consent_publish_version = 'join-v1' and mine.consent_media = false and mine.consent_media_covers_photos = false
    then 'ok the participant''s own view carries the new fields' else 'FAIL fx_my_enrolments' end)::text;
  select count(*) into n from public.fx_audit where target = 'ZQCT-00-0001' and action in ('consent.publish', 'consent.media');
  r := r || (case when n = 2 then 'ok both withdrawals are logged' else 'FAIL log entries: ' || n end)::text;

  -- ...and gives publish again: now under the new wording
  set local role authenticated;
  perform public.fx_set_consent(ea, 'publish', true);
  reset role;
  select * into row_ from public.fx_enrolments where id = ea;
  r := r || (case when row_.consent_publish and row_.consent_publish_version <> 'join-v1' then 'ok given again, it is under the new wording' else 'FAIL giving again' end)::text;

  -- joining the new way: the old key is ignored, the new key is recorded with its version
  set local role authenticated;
  select e.id into ec from public.fx_enrol(st2, d || '{"consent_publish":true}', 'Test Patient One', 'en', '') e;
  reset role;
  select * into row_ from public.fx_enrolments where id = ec;
  r := r || (case when not row_.consent_publish and row_.consent_publish_at is not null and row_.consent_publish_version is not null
    then 'ok the old join key records a no, never a yes' else 'FAIL the old join key was accepted' end)::text;
  delete from public.fx_enrolments where id = ec;
  set local role authenticated;
  select e.id into ec from public.fx_enrol(st2, d || '{"consent_show_unnamed":true,"consent_testimonial":true,"consent_testimonial_named":true}', 'Test Patient One', 'en', '') e;
  reset role;
  select * into row_ from public.fx_enrolments where id = ec;
  r := r || (case when row_.consent_publish and row_.consent_publish_version = (select value #>> '{}' from public.fx_content where key = 'consent.publish_version')
                   and row_.consent_testimonial and row_.consent_testimonial_named and not row_.consent_media and row_.consent_media_at is not null
    then 'ok joining records each of the three answers on its own' else 'FAIL joining' end)::text;

  -- withdrawing from the study ends all three
  set local role authenticated;
  perform public.fx_withdraw(ec, 'test');
  reset role;
  select * into row_ from public.fx_enrolments where id = ec;
  r := r || (case when row_.status = 'withdrawn' and not row_.consent_publish and not row_.consent_testimonial and not row_.consent_media and not row_.consent_media_covers_photos
    then 'ok withdrawing from the study ends all three' else 'FAIL study withdrawal' end)::text;
  set local role authenticated;
  begin perform public.fx_set_consent(ec, 'publish', true); r := r || ('FAIL a consent was added to a closed ticket')::text;
  exception when others then r := r || ('ok nothing can be added to a closed ticket')::text; end;
  reset role;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
-- (The block above has not been run: this migration was written without access to the database. If an item
--  says FAIL, or the block stops before RESULTS, read the message: it names the step.)

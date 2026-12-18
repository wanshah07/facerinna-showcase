-- Two more consents at joining, each its own tick and each optional: using the participant's testimonial, and
-- photographing or filming them (and using their before-and-after photos) for social media and marketing.
-- Neither is needed to take part, and the notice a participant signs to take part is not changed here.
-- Also: the FACERINNA product(s) a participant is testing, chosen by them from the site's product list.
--
-- Each consent keeps: yes or no, the version of the wording that was shown, and when. Only the participant can
-- give or withdraw one, through fx_set_consent() with their own sign-in; staff can read them and nothing else.

-- 1. The record, on the ticket.
alter table public.fx_enrolments
  add column consent_testimonial boolean not null default false,
  add column consent_testimonial_named boolean not null default false,   -- may their name be shown with it
  add column consent_testimonial_version text,
  add column consent_testimonial_at timestamptz,                         -- null: never asked (joined before this)
  add column consent_media boolean not null default false,
  add column consent_media_version text,
  add column consent_media_at timestamptz,
  add column products text[] not null default '{}' check (cardinality(products) <= 12),
  add column products_locked boolean not null default false,             -- staff lock the choice once it is checked
  add constraint fx_enrolments_named_needs_testimonial check (consent_testimonial or not consent_testimonial_named);

-- 2. The wording, editable under Admin > Content. Change the version whenever the wording changes.
insert into public.fx_content (key, value) values
  ('consent.testimonial_version', to_jsonb('2026-12-18'::text)),
  ('consent.testimonial_en', to_jsonb($en$If you agree, FACERINNA may use what you say or write about the product (your testimonial) on its website, its social media pages, its printed materials and at its events. You choose whether your name is shown with it. Without your name, it is shown as the words of a case study participant.

This is voluntary. Saying no does not affect your place in the case study in any way.

You can withdraw this permission at any time, on your ticket in the portal or by contacting us. From then on we will not use your testimonial in anything new. Something already published or printed before you withdraw may not be fully recallable, but we will take it down from our own pages when you ask.$en$::text)),
  ('consent.testimonial_ms', to_jsonb($ms$Jika anda bersetuju, FACERINNA boleh menggunakan apa yang anda katakan atau tulis tentang produk (testimoni anda) di laman web, laman media sosial, bahan bercetak dan acaranya. Anda memilih sama ada nama anda ditunjukkan bersamanya. Tanpa nama anda, ia ditunjukkan sebagai kata-kata seorang peserta kajian kes.

Ini adalah sukarela. Jika anda tidak bersetuju, penyertaan anda dalam kajian kes tidak terjejas sama sekali.

Anda boleh menarik balik kebenaran ini pada bila-bila masa, pada tiket anda dalam portal atau dengan menghubungi kami. Selepas itu kami tidak akan menggunakan testimoni anda dalam apa-apa bahan baharu. Bahan yang telah diterbitkan atau dicetak sebelum anda menarik balik mungkin tidak dapat ditarik semula sepenuhnya, tetapi kami akan menurunkannya daripada laman kami sendiri apabila anda meminta.$ms$::text)),
  ('consent.media_version', to_jsonb('2026-12-18'::text)),
  ('consent.media_en', to_jsonb($en$If you agree, FACERINNA may photograph or film you, and may use the before-and-after photos you add in this case study, in content for its social media pages, its website, its advertisements, its printed materials and its events. Your face may be recognisable in this content. Your name is not shown unless you have also agreed to that.

Without this permission your photos are kept for the study record only, and are seen only by you and the FACERINNA case study team.

This is voluntary. Saying no does not affect your place in the case study in any way.

You can withdraw this permission at any time, on your ticket in the portal or by contacting us. From then on we will not use your photos or video in anything new. Something already published before you withdraw may not be fully recallable, but we will take it down from our own pages when you ask.$en$::text)),
  ('consent.media_ms', to_jsonb($ms$Jika anda bersetuju, FACERINNA boleh mengambil gambar atau merakam video anda, dan boleh menggunakan gambar sebelum dan selepas yang anda tambah dalam kajian kes ini, dalam kandungan untuk laman media sosial, laman web, iklan, bahan bercetak dan acaranya. Wajah anda mungkin dapat dikenali dalam kandungan ini. Nama anda tidak ditunjukkan melainkan anda juga bersetuju dengannya.

Tanpa kebenaran ini, gambar anda disimpan untuk rekod kajian sahaja, dan hanya dilihat oleh anda dan pasukan kajian kes FACERINNA.

Ini adalah sukarela. Jika anda tidak bersetuju, penyertaan anda dalam kajian kes tidak terjejas sama sekali.

Anda boleh menarik balik kebenaran ini pada bila-bila masa, pada tiket anda dalam portal atau dengan menghubungi kami. Selepas itu kami tidak akan menggunakan gambar atau video anda dalam apa-apa bahan baharu. Bahan yang telah diterbitkan sebelum anda menarik balik mungkin tidak dapat ditarik semula sepenuhnya, tetapi kami akan menurunkannya daripada laman kami sendiri apabila anda meminta.$ms$::text))
-- a row saved empty before this ran is filled in; wording someone has written is left alone
on conflict (key) do update set value = excluded.value where btrim(coalesce(public.fx_content.value #>> '{}', '')) = '';

-- 3. What may change on a ticket after it is made. As before, plus:
--    the two consents, only from fx_set_consent() run by the participant themselves (never by staff);
--    the products, by staff who manage case studies, or by the participant through fx_set_products() until locked;
--    the lock, by staff only. Withdrawing from the study withdraws both consents too.
create or replace function public.fx_guard_enrolment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare keep public.fx_enrolments; staff boolean := public.fx_can('case_studies');
  own boolean := auth.uid() is not null and auth.uid() = old.user_id;
begin
  keep := old;
  keep.status := new.status; keep.staff_note := left(coalesce(new.staff_note, ''), 2000);
  keep.consent_publish := new.consent_publish and old.consent_publish;   -- can be taken back, never added by someone else
  keep.stop_intent_at := new.stop_intent_at; keep.stop_intent_note := left(coalesce(new.stop_intent_note, ''), 1000);
  keep.started_on := new.started_on;
  if own and coalesce(current_setting('fx.consent_write', true), '') = '1' then
    keep.consent_testimonial := new.consent_testimonial; keep.consent_testimonial_named := new.consent_testimonial and new.consent_testimonial_named;
    keep.consent_testimonial_version := new.consent_testimonial_version; keep.consent_testimonial_at := new.consent_testimonial_at;
    keep.consent_media := new.consent_media; keep.consent_media_version := new.consent_media_version; keep.consent_media_at := new.consent_media_at;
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
      keep.consent_media := false; keep.consent_media_at := now();
      perform public.fx_log('consent.media', old.ticket, jsonb_build_object('value', false, 'why', 'withdrew from the study'));
    end if;
  end if;
  if old.status <> new.status then
    perform public.fx_log('enrolment.status', old.ticket, jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return keep;
end;
$$;
revoke execute on function public.fx_guard_enrolment() from public, anon, authenticated;

-- 4. Giving or withdrawing one of the two consents. Only on the caller's own ticket. A consent can be withdrawn
--    on any ticket of theirs, also a closed one; it can be given only while the ticket is open.
create function public.fx_set_consent(p_enrolment uuid, p_kind text, p_on boolean, p_named boolean default false) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments; ver text; body text; yes boolean := coalesce(p_on, false); named boolean;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_kind is null or p_kind not in ('testimonial', 'media') then raise exception 'Unknown consent.'; end if;
  select * into e from public.fx_enrolments x where x.id = p_enrolment and x.user_id = auth.uid() for update;
  if not found then raise exception 'Not found'; end if;
  if yes and e.status in ('withdrawn', 'declined') then raise exception 'This ticket is closed, so a new consent cannot be added to it.'; end if;
  select value #>> '{}' into ver from public.fx_content where key = 'consent.' || p_kind || '_version';
  select value #>> '{}' into body from public.fx_content where key = 'consent.' || p_kind || '_en';
  if yes and (coalesce(btrim(ver), '') = '' or coalesce(btrim(body), '') = '') then raise exception 'This consent is not ready yet.'; end if;
  named := yes and p_kind = 'testimonial' and coalesce(p_named, false);
  perform set_config('fx.consent_write', '1', true);
  if p_kind = 'testimonial' then
    update public.fx_enrolments x set consent_testimonial = yes, consent_testimonial_named = named,
           consent_testimonial_version = left(ver, 60), consent_testimonial_at = now() where x.id = e.id;
  else
    update public.fx_enrolments x set consent_media = yes, consent_media_version = left(ver, 60), consent_media_at = now() where x.id = e.id;
  end if;
  perform set_config('fx.consent_write', '', true);
  perform public.fx_log('consent.' || p_kind, e.ticket,
    jsonb_build_object('value', yes, 'version', ver) || case when p_kind = 'testimonial' then jsonb_build_object('named', named) else '{}'::jsonb end);
  return true;
end;
$$;
revoke execute on function public.fx_set_consent(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.fx_set_consent(uuid, text, boolean, boolean) to authenticated;

-- 5. The participant's own choice of the product(s) they are testing, until staff lock it.
create function public.fx_set_products(p_enrolment uuid, p_products text[]) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments; list text[];
begin
  if not public.fx_my_open_enrolment(p_enrolment) then raise exception 'Not found'; end if;
  select * into e from public.fx_enrolments x where x.id = p_enrolment for update;
  if e.products_locked then raise exception 'The study team has confirmed your product, so it can no longer be changed here. Please ask the team.'; end if;
  list := coalesce((select array_agg(distinct left(btrim(x), 120)) from unnest(coalesce(p_products, '{}')) x where btrim(x) <> ''), '{}');
  if cardinality(list) > 12 then raise exception 'Choose up to 12 products.'; end if;
  perform set_config('fx.products_write', '1', true);
  update public.fx_enrolments x set products = list where x.id = e.id;
  perform set_config('fx.products_write', '', true);
  perform public.fx_log('enrolment.products', e.ticket, jsonb_build_object('products', to_jsonb(list)));
  return true;
end;
$$;
revoke execute on function public.fx_set_products(uuid, text[]) from public, anon;
grant execute on function public.fx_set_products(uuid, text[]) to authenticated;

-- 6. Joining: as before (the same checks, the same notice), and it now also keeps the products chosen and
--    records the answer, yes or no, to each of the two optional consents.
create or replace function public.fx_enrol(p_study uuid, p_details jsonb, p_signature text, p_lang text, p_user_agent text)
returns table (id uuid, ticket text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.fx_profiles;
  st public.fx_studies;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  lang text := case when p_lang = 'ms' then 'ms' else 'en' end;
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

-- 7. What a participant sees of their own tickets now carries the two consents, the products they chose, whether
--    that choice is locked, and the products the study names. Still never the staff note.
drop function public.fx_my_enrolments();
create function public.fx_my_enrolments()
returns table (id uuid, ticket text, study_id uuid, study_title text, study_code text, status text,
               consented_at timestamptz, consent_version text, consent_publish boolean, withdrawn_at timestamptz,
               visits int[], instruments text[], started_on date, stop_intent_at timestamptz,
               consent_testimonial boolean, consent_testimonial_named boolean, consent_testimonial_version text, consent_testimonial_at timestamptz,
               consent_media boolean, consent_media_version text, consent_media_at timestamptz,
               products text[], products_locked boolean, study_products text)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id, e.ticket, e.study_id, s.title, s.code, e.status, e.consented_at, e.consent_version, e.consent_publish, e.withdrawn_at,
         s.visits, s.instruments, coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date), e.stop_intent_at,
         e.consent_testimonial, e.consent_testimonial_named, e.consent_testimonial_version, e.consent_testimonial_at,
         e.consent_media, e.consent_media_version, e.consent_media_at,
         e.products, e.products_locked, s.products
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
   where e.user_id = auth.uid()
   order by e.consented_at desc;
$$;
revoke execute on function public.fx_my_enrolments() from public, anon;
grant execute on function public.fx_my_enrolments() to authenticated;

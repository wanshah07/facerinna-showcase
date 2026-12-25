-- What nobody was told: a notification that runs out, a product update that did not come, a newsletter address nobody confirmed.
-- And the row rules, made faster. Runs after 0066.
--
--   fx_sync_keys.last_ok    when the product list last came in from the registry, whoever started it. A refused or missing night leaves
--                           no row anywhere (the whole call is undone), so what is watched is how long ago the last good one was.
--   fx_products_state()     for an admin: whether the nightly update is on, and when the list last came in
--   fx_digest_counts()      three more numbers for the daily mail: hours since the list last came in (null while the nightly update is
--                           off), active products whose notification ends within 90 days or has ended, and those for which today is a
--                           day to say so (90, 60, 30, 14, 7 or 1 day left, or the day itself)
--   fx_subscribers          an address counts only once its owner has pressed Confirm in the mail sent to it. Unconfirmed ones get no
--                           news and are removed after 30 days.
--   row rules               the same people see and change the same rows as before. A question about the person (who they are, whether they are
--                           an admin) is asked once for a whole reading, not once for every row, and two or three rules for one
--                           action are one rule with "or" between them.

-- ---------------------------------------------------------------------------------------------
-- 1. The product list: when it last came in
-- ---------------------------------------------------------------------------------------------
alter table public.fx_sync_keys add column last_ok timestamptz not null default now();

create or replace function public.fx_products_apply(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can update the product list.'; end if;
  v := public.fx__products_apply(p_rows);
  update public.fx_sync_keys set last_ok = now() where name = 'myra';
  return v;
end;
$$;
create or replace function public.fx_products_sync(p_secret text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare h text; v jsonb;
begin
  select hash into h from public.fx_sync_keys where name = 'myra';
  if h is null or p_secret is null or length(p_secret) < 32
     or encode(sha256(convert_to(p_secret, 'UTF8')), 'hex') <> h then
    raise exception 'Not allowed.';
  end if;
  v := public.fx__products_apply(p_rows);
  update public.fx_sync_keys set last_ok = now() where name = 'myra';
  return v;
end;
$$;
create function public.fx_products_state() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare k record;
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  select last_ok into k from public.fx_sync_keys where name = 'myra';
  return jsonb_build_object('on', found, 'last_ok', case when found then k.last_ok end);
end;
$$;
revoke execute on function public.fx_products_state() from public, anon;
grant execute on function public.fx_products_state() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. When a product's notification ends ("Notification expiry: DD/MM/YYYY" in its notes). A day that does not exist is no day.
-- ---------------------------------------------------------------------------------------------
create function public.fx__expiry(p_summary text) returns date
language plpgsql immutable set search_path = public, pg_temp as $$
declare m text[] := regexp_match(coalesce(p_summary, ''), '(?:^|\n)Notification expiry: (\d{1,2})/(\d{1,2})/(\d{4})(?:\n|$)');
begin
  if m is null then return null; end if;
  return make_date(m[3]::int, m[2]::int, m[1]::int);
exception when others then return null;
end;
$$;
revoke execute on function public.fx__expiry(text) from public, anon, authenticated;

create or replace function public.fx_digest_counts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with ends as (
    select public.fx__expiry(summary) - (now() at time zone 'Asia/Kuala_Lumpur')::date as days
      from public.fx_items where kind = 'product' and status = 'Active'
  )
  select jsonb_build_object(
    'reaction',    (select count(*) from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id where r.status = 'open' and not e.is_test),
    'ticket',      (select count(*) from public.fx_enrolments where status = 'submitted' and not is_test),
    'data',        (select count(*) from public.fx_data_requests where status = 'open'),
    'staff',       (select count(*) from public.fx_profiles where wants_staff and role = 'public' and status = 'active'),
    'doctor',      (select count(*) from public.fx_doctors where status = 'pending') + (select count(*) from public.fx_forms where review = 'pending'),
    'clinic',      (select count(*) from public.fx_clinics where review = 'pending'),
    'testimonial', (select count(*) from public.fx_testimonials where status = 'pending'),
    'study',       (select count(*) from public.fx_study_requests),
    'report',      (select count(*) from public.fx_vault_requests where status = 'pending'),
    'failures',    (select count(*) from public.fx_job_failures where at > now() - interval '24 hours'),
    -- whole hours since the newest completed backup; null when none has ever reported
    'backup_hours', (select floor(extract(epoch from (now() - max(at))) / 3600) from public.fx_backup_log where action = 'report' and ok is true),
    'products_hours', (select floor(extract(epoch from (now() - last_ok)) / 3600) from public.fx_sync_keys where name = 'myra'),
    'expiring',    (select count(*) from ends where days <= 90),
    'expiry_today', (select count(*) from ends where days in (90, 60, 30, 14, 7, 1, 0))
  );
$$;
revoke execute on function public.fx_digest_counts() from public, anon, authenticated;
grant execute on function public.fx_digest_counts() to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. The newsletter: an address is on the list once its owner has confirmed it
-- ---------------------------------------------------------------------------------------------
alter table public.fx_subscribers
  add column confirmed_at timestamptz,
  add column confirm uuid not null default gen_random_uuid() unique,   -- the key in the Confirm link; no use once pressed
  add column asked_at timestamptz,                                     -- when the last confirmation mail was handed over
  add column asks int not null default 0;
-- an admin reads the list, not the keys that would confirm or unsubscribe somebody in their name
revoke select on public.fx_subscribers from authenticated;
grant select (id, email, lang, source, agreed_at, created_at, confirmed_at) on public.fx_subscribers to authenticated;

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
  delete from public.fx_subscribers where confirmed_at is null and created_at < now() - interval '30 days';
  insert into public.fx_subscribers (email, lang) values (e, case when p_lang in ('ms', 'zh') then p_lang else 'en' end)
  on conflict (email) do update set lang = excluded.lang, agreed_at = now() where public.fx_subscribers.confirmed_at is null;
  return true;
end;
$$;

-- For the fx-mail function (service role) only: hands over the key for one confirmation mail, or nothing when none is due. One address gets
-- at most three, ten minutes apart, and all of them together a hundred a day, so this cannot be used to fill somebody's inbox.
create function public.fx_subscribe_claim(p_email text) returns table (email text, lang text, confirm uuid)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('fx_subscribe_claim'));
  if (select count(*) from public.fx_subscribers s where s.asked_at > now() - interval '24 hours') >= 100 then return; end if;
  return query
  update public.fx_subscribers s set asked_at = now(), asks = s.asks + 1
   where s.email = lower(btrim(coalesce(p_email, ''))) and s.confirmed_at is null and s.asks < 3
     and (s.asked_at is null or s.asked_at < now() - interval '10 minutes')
  returning s.email, s.lang, s.confirm;
end;
$$;
revoke execute on function public.fx_subscribe_claim(text) from public, anon, authenticated;
grant execute on function public.fx_subscribe_claim(text) to service_role;

-- The Confirm link. false: no such key (never was, unsubscribed, or removed after 30 days), so the page can say to subscribe again.
create function public.fx_subscribe_confirm(p_key uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.fx_subscribers set confirmed_at = coalesce(confirmed_at, now()) where confirm = p_key;
  return found;
end;
$$;
revoke execute on function public.fx_subscribe_confirm(uuid) from public;
grant execute on function public.fx_subscribe_confirm(uuid) to anon, authenticated;

create or replace function public.fx_news_due(p_news uuid)
returns table (subscriber_id uuid, email text, lang text, unsub uuid, subject text, body text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  return query
  select s.id, s.email, s.lang, s.unsub, n.subject, n.body
    from public.fx_news n cross join public.fx_subscribers s
   where n.id = p_news and s.confirmed_at is not null
     and not exists (select 1 from public.fx_news_sent x where x.news_id = n.id and x.subscriber_id = s.id)
   order by s.agreed_at
   limit 80;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Row rules: one rule for one action
-- ---------------------------------------------------------------------------------------------
drop policy fx_assessments_read on public.fx_assessments;
drop policy fx_assessments_doctor_read on public.fx_assessments;
create policy fx_assessments_read on public.fx_assessments for select to authenticated
  using ((public.fx_my_enrolment(enrolment_id) or (select public.fx_can('case_studies')))
    or public.fx_doctor_sees(enrolment_id));
drop policy fx_assessments_patient_add on public.fx_assessments;
drop policy fx_assessments_doctor_add on public.fx_assessments;
drop policy fx_assessments_staff_add on public.fx_assessments;
create policy fx_assessments_add on public.fx_assessments for insert to authenticated
  with check (((rater = 'patient') and public.fx_my_open_enrolment(enrolment_id))
    or ((rater = 'assessor') and public.fx_doctor_sees_open(enrolment_id))
    or ((rater = 'assessor') and (select public.fx_can('case_studies'))));
drop policy fx_assessments_patient_change on public.fx_assessments;
drop policy fx_assessments_doctor_change on public.fx_assessments;
drop policy fx_assessments_staff_change on public.fx_assessments;
create policy fx_assessments_change on public.fx_assessments for update to authenticated
  using (((rater = 'patient') and public.fx_my_open_enrolment(enrolment_id))
    or ((rater = 'assessor') and (user_id = (select auth.uid())) and public.fx_doctor_sees_open(enrolment_id))
    or ((rater = 'assessor') and (select public.fx_can('case_studies'))))
  with check (((rater = 'patient') and public.fx_my_open_enrolment(enrolment_id))
    or ((rater = 'assessor') and (user_id = (select auth.uid())) and public.fx_doctor_sees_open(enrolment_id))
    or ((rater = 'assessor') and (select public.fx_can('case_studies'))));
drop policy fx_clinics_read on public.fx_clinics;
drop policy fx_clinics_read_own on public.fx_clinics;
create policy fx_clinics_read on public.fx_clinics for select to authenticated
  using (((select public.fx_is_admin()) or (active and (exists (select 1 from public.fx_profiles p where ((p.id = (select auth.uid())) and (p.status = 'active'))))))
    or (proposed_by = (select auth.uid())));
drop policy fx_feedback_read on public.fx_feedback;
drop policy fx_feedback_doctor_read on public.fx_feedback;
create policy fx_feedback_read on public.fx_feedback for select to authenticated
  using ((public.fx_my_enrolment(enrolment_id) or (select public.fx_can('case_studies')))
    or public.fx_doctor_sees(enrolment_id));
drop policy fx_forms_remove on public.fx_forms;
drop policy fx_forms_doctor_remove on public.fx_forms;
create policy fx_forms_remove on public.fx_forms for delete to authenticated
  using ((select public.fx_is_admin())
    or ((select public.fx_is_doctor()) and (created_by = (select auth.uid())) and (review <> 'listed')));
drop policy fx_forms_add on public.fx_forms;
drop policy fx_forms_doctor_add on public.fx_forms;
create policy fx_forms_add on public.fx_forms for insert to authenticated
  with check ((select public.fx_is_admin())
    or ((select public.fx_is_doctor()) and (created_by = (select auth.uid())) and (review = 'pending')));
drop policy fx_forms_change on public.fx_forms;
drop policy fx_forms_doctor_change on public.fx_forms;
create policy fx_forms_change on public.fx_forms for update to authenticated
  using ((select public.fx_is_admin())
    or ((select public.fx_is_doctor()) and (created_by = (select auth.uid())) and (review <> 'listed')))
  with check ((select public.fx_is_admin())
    or ((select public.fx_is_doctor()) and (created_by = (select auth.uid())) and (review = 'pending')));
drop policy fx_uploads_remove on public.fx_uploads;
drop policy fx_uploads_clinic_remove on public.fx_uploads;
create policy fx_uploads_remove on public.fx_uploads for delete to authenticated
  using (((source = 'participant') and (user_id = (select auth.uid())) and public.fx_my_enrolment(enrolment_id))
    or ((source = 'clinic') and public.fx_doctor_sees_open(enrolment_id)));
drop policy fx_uploads_add on public.fx_uploads;
drop policy fx_uploads_clinic_add on public.fx_uploads;
create policy fx_uploads_add on public.fx_uploads for insert to authenticated
  with check (public.fx_my_open_enrolment(enrolment_id)
    or ((source = 'clinic') and public.fx_doctor_sees_open(enrolment_id)));
drop policy fx_uploads_read on public.fx_uploads;
drop policy fx_uploads_doctor_read on public.fx_uploads;
create policy fx_uploads_read on public.fx_uploads for select to authenticated
  using ((public.fx_my_enrolment(enrolment_id) or (select public.fx_can('case_studies')))
    or public.fx_doctor_sees(enrolment_id));
drop policy fx_content_write on public.fx_content;
drop policy fx_content_read on public.fx_content;
drop policy fx_content_read_idle on public.fx_content;
create policy fx_content_read on public.fx_content for select to authenticated
  using ((is_public or (select public.fx_is_staff()))
    or (key = 'security.idle_minutes')
    or (select public.fx_can('content')));
create policy fx_content_add on public.fx_content for insert to authenticated with check ((select public.fx_can('content')));
create policy fx_content_change on public.fx_content for update to authenticated using ((select public.fx_can('content'))) with check ((select public.fx_can('content')));
create policy fx_content_remove on public.fx_content for delete to authenticated using ((select public.fx_can('content')));
drop policy fx_studies_read on public.fx_studies;   -- fx_studies_write says the same for reading
-- the same conditions, asked once for a whole reading
alter policy fx_assessment_history_read on public.fx_assessment_history using ((public.fx_my_enrolment(enrolment_id) or (select public.fx_can('case_studies')) or public.fx_doctor_sees(enrolment_id)));
alter policy fx_assessments_staff_remove on public.fx_assessments using (((rater = 'assessor') and (select public.fx_can('case_studies'))));
alter policy fx_audit_read on public.fx_audit using ((select public.fx_is_admin()));
alter policy fx_backup_log_read on public.fx_backup_log using ((select public.fx_is_admin()));
alter policy fx_clinics_add on public.fx_clinics with check ((select public.fx_is_admin()));
alter policy fx_clinics_change on public.fx_clinics using ((select public.fx_is_admin())) with check ((select public.fx_is_admin()));
alter policy fx_consent_stubs_read on public.fx_consent_stubs using ((select public.fx_is_admin()));
alter policy fx_data_log_read on public.fx_data_log using ((select public.fx_is_admin()));
alter policy fx_data_requests_read on public.fx_data_requests using (((user_id = (select auth.uid())) or (select public.fx_is_admin())));
alter policy fx_digest_log_read on public.fx_digest_log using ((select public.fx_is_admin()));
alter policy fx_doctor_invites_admin on public.fx_doctor_invites using ((select public.fx_is_admin())) with check ((select public.fx_is_admin()));
alter policy fx_doctors_read on public.fx_doctors using (((id = (select auth.uid())) or (select public.fx_is_admin())));
alter policy fx_doctors_change on public.fx_doctors using (((id = (select auth.uid())) or (select public.fx_is_admin()))) with check (((id = (select auth.uid())) or (select public.fx_is_admin())));
alter policy fx_enrolment_clinic_read on public.fx_enrolment_clinic using ((public.fx_my_enrolment(enrolment_id) or (select public.fx_can('case_studies')) or public.fx_doctor_sees(enrolment_id)));
alter policy fx_enrolments_staff_read on public.fx_enrolments using ((select public.fx_can('case_studies')));
alter policy fx_enrolments_staff_update on public.fx_enrolments using ((select public.fx_can('case_studies'))) with check ((select public.fx_can('case_studies')));
alter policy fx_feedback_remove on public.fx_feedback using (((user_id = (select auth.uid())) and public.fx_my_enrolment(enrolment_id)));
alter policy fx_feedback_change on public.fx_feedback using (((user_id = (select auth.uid())) and public.fx_my_open_enrolment(enrolment_id))) with check (((user_id = (select auth.uid())) and public.fx_my_open_enrolment(enrolment_id)));
alter policy fx_forms_read on public.fx_forms using (((exists (select 1 from public.fx_profiles p where ((p.id = (select auth.uid())) and (p.status = 'active')))) and ((review = 'listed') or (created_by = (select auth.uid())) or (select public.fx_can('case_studies')))));
alter policy fx_invites_admin on public.fx_invites using ((select public.fx_is_admin())) with check ((select public.fx_is_admin()));
alter policy fx_posts_remove on public.fx_item_posts using (((select public.fx_is_admin()) or ((select public.fx_is_staff()) and (user_id = (select auth.uid())))));
alter policy fx_posts_add on public.fx_item_posts with check ((select public.fx_is_staff()));
alter policy fx_posts_read on public.fx_item_posts using ((select public.fx_is_staff()));
alter policy fx_items_remove on public.fx_items using (((select public.fx_is_admin()) or ((kind <> 'product') and (select public.fx_is_staff()) and (created_by = (select auth.uid())))));
alter policy fx_items_add on public.fx_items with check (((select public.fx_is_staff()) and ((kind <> 'product') or (select public.fx_is_admin()))));
alter policy fx_items_read on public.fx_items using (((select public.fx_is_staff()) or ((kind = 'product') and (select public.fx_can_products()))));
alter policy fx_items_edit on public.fx_items using (((select public.fx_is_staff()) and ((kind <> 'product') or (select public.fx_is_admin())))) with check (((select public.fx_is_staff()) and ((kind <> 'product') or (select public.fx_is_admin()))));
alter policy fx_job_failures_read on public.fx_job_failures using ((select public.fx_is_admin()));
alter policy fx_news_remove on public.fx_news using ((select public.fx_is_admin()));
alter policy fx_news_add on public.fx_news with check ((select public.fx_is_admin()));
alter policy fx_news_read on public.fx_news using ((select public.fx_is_admin()));
alter policy fx_news_sent_read on public.fx_news_sent using ((select public.fx_is_admin()));
alter policy fx_people_remove on public.fx_people using ((select public.fx_is_admin()));
alter policy fx_people_add on public.fx_people with check ((select public.fx_is_admin()));
alter policy fx_people_read on public.fx_people using ((select public.fx_is_staff()));
alter policy fx_people_edit on public.fx_people using ((select public.fx_is_admin())) with check ((select public.fx_is_admin()));
alter policy fx_private_pages_remove on public.fx_private_pages using ((select public.fx_is_admin()));
alter policy fx_private_pages_add on public.fx_private_pages with check ((select public.fx_is_admin()));
alter policy fx_private_pages_read on public.fx_private_pages using ((select public.fx_is_staff()));
alter policy fx_private_pages_edit on public.fx_private_pages using ((select public.fx_is_admin())) with check ((select public.fx_is_admin()));
alter policy fx_profiles_read on public.fx_profiles using (((id = (select auth.uid())) or (select public.fx_is_admin())));
alter policy fx_profiles_update on public.fx_profiles using (((id = (select auth.uid())) or (select public.fx_is_admin()))) with check (((id = (select auth.uid())) or (select public.fx_is_admin())));
alter policy fx_record_views_read on public.fx_record_views using ((select public.fx_is_admin()));
alter policy fx_reminders_read on public.fx_reminders using ((select public.fx_can('case_studies')));
alter policy fx_site_remove on public.fx_site using ((select public.fx_can('content')));
alter policy fx_site_add on public.fx_site with check ((select public.fx_can('content')));
alter policy fx_site_read on public.fx_site using ((live or (select public.fx_can('content'))));
alter policy fx_site_change on public.fx_site using ((select public.fx_can('content'))) with check ((select public.fx_can('content')));
alter policy fx_studies_write on public.fx_studies using ((select public.fx_can('case_studies'))) with check ((select public.fx_can('case_studies')));
alter policy fx_access_staff on public.fx_study_access using ((select public.fx_can('case_studies'))) with check ((select public.fx_can('case_studies')));
alter policy fx_study_clinics_remove on public.fx_study_clinics using ((select public.fx_can('case_studies')));
alter policy fx_study_clinics_add on public.fx_study_clinics with check (((select public.fx_can('case_studies')) and (exists (select 1 from public.fx_clinics c where ((c.id = fx_study_clinics.clinic_id) and c.active and (c.review = 'listed'))))));
alter policy fx_requests_staff_remove on public.fx_study_requests using ((select public.fx_can('case_studies')));
alter policy fx_requests_staff on public.fx_study_requests using ((select public.fx_can('case_studies')));
alter policy fx_subscribers_remove on public.fx_subscribers using ((select public.fx_is_admin()));
alter policy fx_subscribers_read on public.fx_subscribers using ((select public.fx_is_admin()));
alter policy fx_testimonials_remove on public.fx_testimonials using (((user_id = (select auth.uid())) or (select public.fx_can('content'))));
alter policy fx_testimonials_add on public.fx_testimonials with check ((user_id = (select auth.uid())));
alter policy fx_testimonials_read on public.fx_testimonials using (((user_id = (select auth.uid())) or (select public.fx_can('content'))));
alter policy fx_testimonials_change on public.fx_testimonials using (((user_id = (select auth.uid())) or (select public.fx_can('content')))) with check (((user_id = (select auth.uid())) or (select public.fx_can('content'))));
alter policy fx_vault_requests_read on public.fx_vault_requests using ((select public.fx_is_admin()));

-- checks itself: run `select public.fx_watch_selftest();` once after applying, then drop it. It leaves nothing behind.
create function public.fx_watch_selftest() returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare r text[] := '{}'; n int; k uuid; v jsonb; was jsonb; failed boolean; d date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  r := r || (case when public.fx__expiry(E'SKU: A\nNotification expiry: 05/03/2027\nHalal ID: X') = date '2027-03-05' and public.fx__expiry('Notification expiry: 31/02/2027') is null
    and public.fx__expiry('Notification expiry: soon') is null and public.fx__expiry(null) is null then 'ok reads an expiry date, and no date from what is not one' else 'FAIL expiry' end)::text;
  was := public.fx_digest_counts();
  begin
    insert into public.fx_items (kind, title, category, status, summary) values
      ('product', 'selftest 30', 'Range', 'Active', 'Notification expiry: ' || to_char(d + 30, 'DD/MM/YYYY')), ('product', 'selftest 31', 'Range', 'Active', 'Notification expiry: ' || to_char(d + 31, 'DD/MM/YYYY')),
      ('product', 'selftest 91', 'Range', 'Active', 'Notification expiry: ' || to_char(d + 91, 'DD/MM/YYYY')), ('product', 'selftest out', 'Range', 'Discontinued', 'Notification expiry: ' || to_char(d + 7, 'DD/MM/YYYY'));
    v := public.fx_digest_counts();
    raise exception using errcode = 'P0999';
  exception when sqlstate 'P0999' then null; end;
  r := r || (case when (v ->> 'expiring')::int = (was ->> 'expiring')::int + 2 and (v ->> 'expiry_today')::int = (was ->> 'expiry_today')::int + 1
    then 'ok counts what ends within 90 days, and what is to be said today' else 'FAIL counts ' || v::text end)::text;
  begin
    perform public.fx_subscribe('Selftest.67@test.invalid', 'ms', true);
    select count(*) into n from public.fx_subscribers where email = 'selftest.67@test.invalid' and confirmed_at is null and lang = 'ms';
    r := r || (case when n = 1 then 'ok a new address starts unconfirmed' else 'FAIL new address' end)::text;
    select c.confirm into k from public.fx_subscribe_claim('selftest.67@test.invalid') c;
    select count(*) into n from public.fx_subscribe_claim('selftest.67@test.invalid');
    r := r || (case when k is not null and n = 0 then 'ok one confirmation mail, not a second at once' else 'FAIL claim' end)::text;
    failed := public.fx_subscribe_confirm(gen_random_uuid()) or not public.fx_subscribe_confirm(k) or not public.fx_subscribe_confirm(k);
    r := r || (case when not failed and exists (select 1 from public.fx_subscribers where email = 'selftest.67@test.invalid' and confirmed_at is not null) then 'ok confirmed by its own key only' else 'FAIL confirm' end)::text;
    select count(*) into n from public.fx_subscribe_claim('selftest.67@test.invalid');
    r := r || (case when n = 0 then 'ok a confirmed address is asked no more' else 'FAIL asked again' end)::text;
    raise exception using errcode = 'P0999';
  exception when sqlstate 'P0999' then null; end;
  select count(*) into n from (select tablename, cmd from pg_policies where schemaname = 'public' and permissive = 'PERMISSIVE' and 'authenticated' = any (roles) group by 1, 2 having count(*) > 1) x;
  r := r || (case when n = 0 then 'ok one row rule for one action' else 'FAIL ' || n || ' actions have more than one' end)::text;
  select count(*) into n from pg_policies where schemaname = 'public' and regexp_replace(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT auth\.uid\(\)', '', 'g') ~ 'auth\.uid\(\)';
  r := r || (case when n = 0 then 'ok who is asking is asked once' else 'FAIL ' || n || ' rules ask for every row' end)::text;
  failed := not has_function_privilege('anon', 'public.fx_subscribe_claim(text)', 'execute') and not has_function_privilege('authenticated', 'public.fx_subscribe_claim(text)', 'execute')
    and not has_function_privilege('authenticated', 'public.fx_digest_counts()', 'execute') and has_function_privilege('anon', 'public.fx_subscribe_confirm(uuid)', 'execute')
    and not has_column_privilege('authenticated', 'public.fx_subscribers', 'confirm', 'select') and not has_column_privilege('authenticated', 'public.fx_subscribers', 'unsub', 'select');
  r := r || (case when failed then 'ok keys and counts stay with the mail function' else 'FAIL rights' end)::text;
  return r;
end;
$$;
revoke execute on function public.fx_watch_selftest() from public, anon, authenticated;

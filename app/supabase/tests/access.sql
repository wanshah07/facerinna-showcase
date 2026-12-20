-- Access rules, checked as each kind of person. Everything runs in one transaction that ends by raising
-- its results, so nothing it creates is kept. Every line of the result should start with "ok" or state a
-- value; a line starting with FAIL is a hole.
do $t$
declare
  a uuid := gen_random_uuid(); s uuid := gen_random_uuid(); p uuid := gen_random_uuid(); q uuid := gen_random_uuid(); g uuid := gen_random_uuid();
  r text := ''; n int; t text; st uuid; e uuid; base int; u uuid;
  det jsonb := '{"full_name":"Test Patient","phone":"0123456789","birth_year":1990,"gender":"female","state":"Selangor","skin_type":"dry","concerns":["dryness"],"pregnant_or_nursing":"no","consent_pdpa":true,"consent_sensitive":true,"consent_photos":true,"consent_show_unnamed":true}';
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
    (a,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','a@test.invalid',now()),
    (s,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','s@test.invalid',now()),
    (p,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','p@test.invalid',now()),
    (q,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','q@test.invalid',now());
  insert into public.fx_invites (email, role) values ('a@test.invalid','admin');
  select count(*) into base from public.fx_profiles;   -- real members already here; counts below are on top of them

  -- nobody signed in
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  begin select count(*) into n from public.fx_enrolments; r := r || E'\n' || ('FAIL anon read enrolments '||n); exception when insufficient_privilege then r := r || E'\n' || 'ok anon cannot read enrolments'; end;
  begin select count(*) into n from public.fx_profiles; r := r || E'\n' || ('FAIL anon read profiles '||n); exception when insufficient_privilege then r := r || E'\n' || 'ok anon cannot read profiles'; end;
  begin perform public.fx_join('x','1',false,null); r := r || E'\n' || 'FAIL anon join'; exception when insufficient_privilege then r := r || E'\n' || 'ok anon cannot join'; end;
  select count(*) into n from public.fx_content where key='pdpa.notice_en'; r := r || E'\n' || ('anon reads the notice (want 1): '||n);
  begin select count(*) into n from public.fx_studies; r := r || E'\n' || ('FAIL anon read case studies '||n); exception when insufficient_privilege then r := r || E'\n' || 'ok anon cannot read case studies'; end;
  execute 'reset role';

  -- joining
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  select f.role into t from public.fx_join('Admin A','1',false,null) f; r := r || E'\n' || ('invited admin joins as (want admin): '||t);
  -- for the length of this test only (all of it is rolled back): the test admin is the only admin and nobody
  -- is named as responsible, so the two rules that depend on that can be seen to hold
  update public.fx_profiles set role='public' where role='admin' and id <> a;
  update public.fx_content set value = '{"name":"","address":"","contact":""}' where key='pdpa.controller';
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  select f.role||'/'||f.wants_staff into t from public.fx_join('Staff S','2',true,'Marketing') f; r := r || E'\n' || ('staff applicant joins as (want public/true): '||t);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  select f.role into t from public.fx_join('Test Patient','0123456789',false,null) f; r := r || E'\n' || ('patient joins as (want public): '||t);
  update public.fx_profiles set role='admin', areas='{case_studies}' where id = p;
  select x.role||'/'||coalesce(array_length(x.areas,1),0) into t from public.fx_profiles x where x.id=p; r := r || E'\n' || ('patient after trying to promote themself (want public/0): '||t);
  select count(*) into n from public.fx_profiles; r := r || E'\n' || ('patient sees profiles (want 1): '||n);
  begin insert into public.fx_studies (code,title) values ('HACK','Hack study'); r := r || E'\n' || 'FAIL patient made a study'; exception when others then r := r || E'\n' || ('ok patient cannot make a study: '||sqlstate); end;
  begin insert into public.fx_content (key,value) values ('x.y','1'); r := r || E'\n' || 'FAIL patient wrote content'; exception when others then r := r || E'\n' || ('ok patient cannot write content: '||sqlstate); end;
  begin insert into public.fx_invites (email,role) values ('p@test.invalid','admin'); r := r || E'\n' || 'FAIL patient invited themself'; exception when others then r := r || E'\n' || ('ok patient cannot invite: '||sqlstate); end;
  execute 'reset role';

  -- admin
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) - base into n from public.fx_profiles; r := r || E'\n' || ('admin sees the three new profiles (want 3): '||n);
  update public.fx_profiles set role='staff', areas='{case_studies}' where id = s;
  insert into public.fx_studies (code,title,summary) values ('ZQXT','Barrier repair case study','x') returning id into st;
  begin update public.fx_studies set status='open' where id=st; r := r || E'\n' || 'FAIL opened with nobody named as responsible'; exception when others then r := r || E'\n' || ('ok cannot open yet: '||sqlerrm); end;
  update public.fx_content set value = '{"name":"Test Sdn Bhd","address":"KL","contact":"x@test.invalid"}' where key='pdpa.controller';
  update public.fx_studies set status='open' where id=st; r := r || E'\n' || 'ok admin opened the study';
  begin update public.fx_content set value = '"https://example.com/collect"' where key='uploads.drive_url'; r := r || E'\n' || 'FAIL photographs pointed at an arbitrary address'; exception when others then r := r || E'\n' || ('ok photograph address must be an Apps Script: '||sqlerrm); end;
  update public.fx_content set value = '"https://script.google.com/macros/s/AKfycbTESTTESTTESTTESTTESTTEST/exec"' where key='uploads.drive_url'; r := r || E'\n' || 'ok admin set the photograph script address';
  update public.fx_profiles set role='staff', areas='{content}' where id = p;
  begin update public.fx_profiles set role='staff' where id=a; r := r || E'\n' || 'FAIL last admin demoted'; exception when others then r := r || E'\n' || ('ok last admin kept: '||sqlerrm); end;
  execute 'reset role';

  -- staff with the Content area may edit wording, but not where photographs (and sign-in tokens) are sent
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_content set value = '"https://script.google.com/macros/s/AKfycbOTHEROTHEROTHEROTHEROTHER/exec"' where key='uploads.drive_url'; r := r || E'\n' || 'FAIL content staff moved the photographs'; exception when others then r := r || E'\n' || ('ok content staff cannot: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_profiles set role='public' where id = p;
  execute 'reset role';

  -- the study is open, but private: nobody sees it or joins it without an invitation
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_studies; r := r || E'\n' || ('a member reading the studies table (want 0): '||n);
  select count(*) into n from public.fx_my_studies(); r := r || E'\n' || ('a member not invited sees case studies (want 0): '||n);
  begin perform public.fx_enrol(st, det, 'Test Patient', 'en', 'ua'); r := r || E'\n' || 'FAIL joined without an invitation'; exception when others then r := r || E'\n' || ('ok no invitation, no joining: '||sqlerrm); end;
  begin insert into public.fx_study_access (study_id, email) values (st, 'p@test.invalid'); r := r || E'\n' || 'FAIL a member invited themself'; exception when others then r := r || E'\n' || ('ok a member cannot invite themself: '||sqlstate); end;
  begin select count(*) into n from public.fx_study_access; r := r || E'\n' || ('a member reads the invitation list (want 0): '||n); exception when others then r := r || E'\n' || ('ok invitation list closed: '||sqlstate); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  insert into public.fx_study_access (study_id, email) values (st, ' P@Test.Invalid '), (st, 'q@test.invalid');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_my_studies(); r := r || E'\n' || ('once invited they see their case study (want 1): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_my_studies(); r := r || E'\n' || ('someone else still sees none (want 0): '||n);
  execute 'reset role';

  -- a patient joins the study
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.fx_enrol(st, det, 'Wrong Name', 'en', 'ua'); r := r || E'\n' || 'FAIL bad signature'; exception when others then r := r || E'\n' || ('ok signature: '||sqlerrm); end;
  begin perform public.fx_enrol(st, det || '{"birth_year":2015}', 'Test Patient', 'en', 'ua'); r := r || E'\n' || 'FAIL minor'; exception when others then r := r || E'\n' || ('ok minor: '||sqlerrm); end;
  begin perform public.fx_enrol(st, det || '{"consent_sensitive":false}', 'Test Patient', 'en', 'ua'); r := r || E'\n' || 'FAIL consent'; exception when others then r := r || E'\n' || ('ok consent: '||sqlerrm); end;
  select f.ticket, f.id into t, e from public.fx_enrol(st, det, 'test  patient', 'ms', 'ua') f; r := r || E'\n' || ('patient ticket (want ZQXT-YY-0001): '||t);
  begin perform public.fx_enrol(st, det, 'Test Patient', 'en', 'ua'); r := r || E'\n' || 'FAIL joined twice'; exception when others then r := r || E'\n' || ('ok twice: '||sqlerrm); end;
  select count(*) into n from public.fx_enrolments; r := r || E'\n' || ('patient reading the enrolments table directly (want 0): '||n);
  select count(*) into n from public.fx_my_enrolments(); r := r || E'\n' || ('patient my tickets (want 1): '||n);
  -- photographs and results on the ticket
  insert into public.fx_uploads (enrolment_id, kind, path, caption, user_id) values (e, 'before', e::text||'/a.jpg', 'day 0', a) returning id into u;
  select (x.user_id = p)::text into t from public.fx_uploads x where x.id = u; r := r || E'\n' || ('upload is recorded under the patient, whatever was sent (want true): '||t);
  insert into public.fx_uploads (enrolment_id, kind, note) values (e, 'result', 'less tight');
  begin insert into public.fx_uploads (enrolment_id, kind, path) values (e, 'after', gen_random_uuid()::text||'/b.jpg'); r := r || E'\n' || 'FAIL file filed under another ticket'; exception when others then r := r || E'\n' || ('ok file must sit under its ticket: '||sqlerrm); end;
  begin insert into public.fx_uploads (enrolment_id, kind) values (e, 'after'); r := r || E'\n' || 'FAIL empty entry'; exception when check_violation then r := r || E'\n' || 'ok an entry needs a file or a note'; end;
  select public.fx_my_open_enrolment(e)::text into t; r := r || E'\n' || ('storage rule for the patient on their ticket (want true): '||t);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',q,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.fx_enrol(st, det, 'Test Patient', 'en', 'ua'); r := r || E'\n' || 'FAIL enrolled without an account profile'; exception when others then r := r || E'\n' || ('ok not a member: '||sqlerrm); end;
  perform public.fx_join('Second Patient','0111111111',false,null);
  select f.ticket into t from public.fx_enrol(st, det || '{"full_name":"Second Patient"}', 'Second Patient', 'en', 'ua') f; r := r || E'\n' || ('second ticket (want ZQXT-YY-0002): '||t);
  select count(*) into n from public.fx_my_enrolments(); r := r || E'\n' || ('second patient my tickets (want 1): '||n);
  begin perform public.fx_withdraw(e, 'x'); r := r || E'\n' || 'FAIL withdrew another patient'; exception when others then r := r || E'\n' || ('ok cannot withdraw another patient: '||sqlerrm); end;
  select count(*) into n from public.fx_uploads; r := r || E'\n' || ('second patient sees the first patient''s uploads (want 0): '||n);
  begin insert into public.fx_uploads (enrolment_id, kind, note) values (e, 'result', 'not mine'); r := r || E'\n' || 'FAIL added to another patient''s ticket'; exception when others then r := r || E'\n' || ('ok cannot add to another ticket: '||sqlstate); end;
  delete from public.fx_uploads where enrolment_id = e; get diagnostics n = row_count; r := r || E'\n' || ('second patient removed rows from the first ticket (want 0): '||n);
  select (public.fx_my_enrolment(e) or public.fx_can('case_studies'))::text into t; r := r || E'\n' || ('storage read rule for the second patient on the first ticket (want false): '||t);
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  begin select count(*) into n from public.fx_uploads; r := r || E'\n' || ('FAIL anon read uploads '||n); exception when insufficient_privilege then r := r || E'\n' || 'ok anon cannot read uploads'; end;
  execute 'reset role';

  -- staff with the case studies area only
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_enrolments; r := r || E'\n' || ('staff sees enrolments (want 2): '||n);
  update public.fx_enrolments set status='accepted', full_name='Changed', consent_publish=true, staff_note='ok' where id=e;
  select x.status||'/'||x.full_name||'/'||x.consent_lang||'/'||(x.consent_notice like '%Test Sdn Bhd%')::text into t from public.fx_enrolments x where x.id=e;
  r := r || E'\n' || ('after staff edit (want accepted/Test Patient/ms/true): '||t);
  update public.fx_content set value='"x"' where key='portal.welcome'; get diagnostics n = row_count; r := r || E'\n' || ('staff without the content area changed rows (want 0): '||n);
  select count(*) into n from public.fx_profiles; r := r || E'\n' || ('staff sees profiles (want 1): '||n);
  select count(*) into n from public.fx_audit; r := r || E'\n' || ('staff sees audit rows (want 0): '||n);
  select count(*) into n from public.fx_uploads where enrolment_id = e; r := r || E'\n' || ('staff sees the uploads on the ticket (want 2): '||n);
  begin insert into public.fx_uploads (enrolment_id, kind, note) values (e, 'result', 'staff'); r := r || E'\n' || 'FAIL staff added an upload'; exception when others then r := r || E'\n' || ('ok staff cannot add: '||sqlstate); end;
  delete from public.fx_uploads where enrolment_id = e; get diagnostics n = row_count; r := r || E'\n' || ('staff removed uploads (want 0): '||n);
  execute 'reset role';

  -- the patient withdraws; staff cannot undo it
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  perform public.fx_withdraw(e, 'changed my mind');
  select m.status||'/'||m.consent_publish::text into t from public.fx_my_enrolments() m where m.id=e; r := r || E'\n' || ('after withdraw (want withdrawn/false): '||t);
  begin insert into public.fx_uploads (enrolment_id, kind, note) values (e, 'result', 'late'); r := r || E'\n' || 'FAIL added after withdrawing'; exception when others then r := r || E'\n' || ('ok nothing added after withdrawing: '||sqlstate); end;
  delete from public.fx_uploads where enrolment_id = e; get diagnostics n = row_count; r := r || E'\n' || ('patient removes their own entries after withdrawing (want 2): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_enrolments set status='active' where id=e; r := r || E'\n' || 'FAIL un-withdrew'; exception when others then r := r || E'\n' || ('ok withdrawn stays: '||sqlerrm); end;
  -- staff records a withdrawal for the second patient: the date is the database's, and publishing consent ends
  select x.id into e from public.fx_enrolments x where x.ticket like 'ZQXT-%-0002';
  update public.fx_enrolments set status='withdrawn', withdrawn_at='2000-01-01', withdrawn_reason='asked by phone' where id=e;
  select (x.withdrawn_at > now() - interval '1 minute')::text||'/'||x.consent_publish::text||'/'||x.withdrawn_reason into t from public.fx_enrolments x where x.id=e;
  r := r || E'\n' || ('staff-recorded withdrawal (want true/false/asked by phone): '||t);
  execute 'reset role';
  -- a member cannot stuff their own profile, and a join without a state is refused
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_profiles set full_name = repeat('x', 5000) where id = p; r := r || E'\n' || 'FAIL oversized name stored'; exception when check_violation then r := r || E'\n' || 'ok oversized name refused'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  begin perform public.rls_auto_enable(); r := r || E'\n' || 'FAIL anon ran rls_auto_enable'; exception when insufficient_privilege then r := r || E'\n' || 'ok anon cannot run rls_auto_enable'; when others then r := r || E'\n' || ('ok rls_auto_enable not callable: '||sqlstate); end;
  execute 'reset role';
  -- the staff workspace (projects, events, training, brand activation, products)
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  insert into public.fx_items (kind, title, status, created_by) values ('project', '  Shelf talker  ', 'Idea', a) returning id into u;
  select (x.created_by = s)::text||'/'||x.title into t from public.fx_items x where x.id = u; r := r || E'\n' || ('staff adds a project, recorded under themself (want true/Shelf talker): '||t);
  begin update public.fx_items set links = '[{"label":"x","url":"javascript:alert(1)"}]' where id = u; r := r || E'\n' || 'FAIL a javascript link was stored'; exception when others then r := r || E'\n' || ('ok links must be https: '||sqlerrm); end;
  update public.fx_items set links = '[{"label":"Folder","url":"https://drive.google.com/drive/folders/abc"}]', status = 'Planning' where id = u;
  insert into public.fx_item_posts (item_id, body, author, user_id) values (u, 'First note', 'Someone Else', a);
  select p2.author||'/'||(p2.user_id = s)::text into t from public.fx_item_posts p2 where p2.item_id = u; r := r || E'\n' || ('a comment carries the real author (want Staff S/true): '||t);
  begin insert into public.fx_item_posts (item_id, body, file_path) values (u, 'x', gen_random_uuid()::text||'/a.pdf'); r := r || E'\n' || 'FAIL attachment filed under another record'; exception when others then r := r || E'\n' || ('ok attachment must sit under its record: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_items; r := r || E'\n' || ('a public user sees work records (want 0): '||n);
  select count(*) into n from public.fx_item_posts; r := r || E'\n' || ('a public user sees the discussion (want 0): '||n);
  begin insert into public.fx_items (kind, title) values ('project', 'Mine'); r := r || E'\n' || 'FAIL a public user added a project'; exception when others then r := r || E'\n' || ('ok a public user cannot add: '||sqlstate); end;
  update public.fx_items set title = 'Changed' where id = u; get diagnostics n = row_count; r := r || E'\n' || ('a public user changed rows (want 0): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  begin select count(*) into n from public.fx_items; r := r || E'\n' || ('FAIL anon read work records '||n); exception when insufficient_privilege then r := r || E'\n' || 'ok anon cannot read work records'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  insert into public.fx_items (kind, title) values ('event', 'Admin event') returning id into e;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_items set place = 'Hall' where id = e; get diagnostics n = row_count; r := r || E'\n' || ('staff edits a record someone else added (want 1): '||n);
  delete from public.fx_items where id = e; get diagnostics n = row_count; r := r || E'\n' || ('staff removes a record someone else added (want 0): '||n);
  update public.fx_items set assignees = array[s, a] where id = u;
  select (x.assigned_by = s)::text||'/'||cardinality(x.assignees) into t from public.fx_items x where x.id = u; r := r || E'\n' || ('assigning work records the assigner (want true/2): '||t);
  begin update public.fx_items set assignees = array[p] where id = u; r := r || E'\n' || 'FAIL work assigned to a public user'; exception when others then r := r || E'\n' || ('ok only staff can be assigned: '||sqlerrm); end;
  select count(*) into n from public.fx_staff_directory(); r := r || E'\n' || ('staff see the staff directory (the test admin and staff at least, want >=2): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',p,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_staff_directory(); r := r || E'\n' || ('a public user sees the staff directory (want 0): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  delete from public.fx_items where id = u; get diagnostics n = row_count; r := r || E'\n' || ('staff removes their own (want 1): '||n);
  execute 'reset role';
  -- the main page's sections (fx_site): visitors and members read only what is switched on; only the Content area writes
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
  update public.fx_profiles set role='staff', status='active', areas='{case_studies}' where id = s;
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin insert into public.fx_site (key, data) values ('zz_test', '{}'); r := r || E'\n' || 'FAIL staff without the Content area wrote the main page'; exception when others then r := r || E'\n' || ('ok staff without the Content area cannot write the main page: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
  update public.fx_profiles set areas='{content}' where id = s;
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  insert into public.fx_site (key, live, data) values ('zz_draft', false, '{"title":"Draft"}'), ('zz_live', true, '{"title":"Live"}');
  select count(*) into n from public.fx_site where key like 'zz_%'; r := r || E'\n' || ('Content staff see drafts and live sections (want 2): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',q,'role','authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_site where key like 'zz_%'; r := r || E'\n' || ('a member without the Content area sees only live sections (want 1): '||n);
  update public.fx_site set data = '{}' where key = 'zz_live'; get diagnostics n = row_count; r := r || E'\n' || ('a member without the Content area changed sections (want 0): '||n);
  delete from public.fx_site where key = 'zz_live'; get diagnostics n = row_count; r := r || E'\n' || ('a member without the Content area removed sections (want 0): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  select count(*) into n from public.fx_site where key like 'zz_%'; r := r || E'\n' || ('a visitor sees only live sections (want 1): '||n);
  begin insert into public.fx_site (key, live, data) values ('zz_anon', true, '{}'); r := r || E'\n' || 'FAIL a visitor wrote the main page'; exception when others then r := r || E'\n' || 'ok a visitor cannot write the main page'; end;
  execute 'reset role';
  select count(*) into n from public.fx_audit where action = 'site.save' and target in ('zz_draft','zz_live'); r := r || E'\n' || ('saving a section is audited (want 2): '||n);
  select (public and 'application/pdf' = any(allowed_mime_types) and not ('text/html' = any(allowed_mime_types)))::text into t from storage.buckets where id = 'fx-site'; r := r || E'\n' || ('page pictures bucket is public, pictures and PDFs only (want true): '||t);
  -- sign-up guards: a guest's agreement is copied into the profile and cannot be changed; only an admin sets the Turnstile key
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (g,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','g@test.invalid',now(),
     '{"agreed":{"privacy":"2026-12-10T10:00:00Z","cookies":"2026-12-10T10:00:00Z","terms":"2026-12-10T10:00:00Z","lang":"en"}}');
  perform set_config('request.jwt.claims', json_build_object('sub',g,'role','authenticated')::text, true); execute 'set local role authenticated';
  perform public.fx_join('Guest G','0111111111',false,null);
  select (x.agreed ->> 'terms') into t from public.fx_profiles x where x.id = g; r := r || E'\n' || ('a guest''s agreement is in their profile (want 2026-12-10T10:00:00Z): '||coalesce(t,'none'));
  update public.fx_profiles set agreed = '{"privacy":"x"}', full_name = 'Guest G2' where id = g;
  select (x.agreed ->> 'terms')||'/'||x.full_name into t from public.fx_profiles x where x.id = g; r := r || E'\n' || ('...and stays when they edit their profile (want 2026-12-10T10:00:00Z/Guest G2): '||coalesce(t,'none'));
  begin update public.fx_content set value = '"0x4AAAAAAAhacked"' where key = 'auth.turnstile_site_key'; get diagnostics n = row_count;
    r := r || E'\n' || ('a guest changed the Turnstile key (want 0): '||n); exception when others then r := r || E'\n' || ('ok a guest cannot change the Turnstile key: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_content set value = '"0x4AAAAAAAstaffkey"' where key = 'auth.turnstile_site_key'; r := r || E'\n' || 'FAIL Content staff changed the Turnstile key'; exception when others then r := r || E'\n' || ('ok only an admin sets the Turnstile key: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_content set value = '"<script>"' where key = 'auth.turnstile_site_key'; r := r || E'\n' || 'FAIL a malformed Turnstile key was accepted'; exception when others then r := r || E'\n' || ('ok a malformed key is refused: '||sqlerrm); end;
  update public.fx_content set value = '"0x4AAAAAAATestSiteKey"' where key = 'auth.turnstile_site_key'; r := r || E'\n' || 'ok an admin sets the Turnstile key';
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  select value #>> '{}' into t from public.fx_content where key = 'auth.turnstile_site_key'; r := r || E'\n' || ('the log in page can read the site key (want 0x4AAAAAAATestSiteKey): '||coalesce(t,'none'));
  execute 'reset role';
  -- review fixes: protected settings cannot be renamed onto, removed or hidden; deactivated assignees do not block edits
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  insert into public.fx_content (key, value, is_public) values ('zz.bad', '"https://evil.example/exec"', true);
  begin update public.fx_content set key = 'uploads.drive_url' where key = 'zz.bad'; r := r || E'\n' || 'FAIL a row was renamed onto a protected setting'; exception when others then r := r || E'\n' || ('ok no renaming onto a protected setting: '||sqlerrm); end;
  begin delete from public.fx_content where key = 'auth.turnstile_site_key'; get diagnostics n = row_count; r := r || E'\n' || ('Content staff removed the Turnstile key (want 0): '||n); exception when others then r := r || E'\n' || ('ok the Turnstile key cannot be removed: '||sqlerrm); end;
  begin update public.fx_content set is_public = false where key = 'auth.turnstile_site_key'; r := r || E'\n' || 'FAIL the Turnstile key was hidden'; exception when others then r := r || E'\n' || ('ok the Turnstile key stays readable: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin delete from public.fx_content where key = 'uploads.drive_url'; r := r || E'\n' || 'FAIL an admin removed the photograph setting'; exception when others then r := r || E'\n' || ('ok even an admin empties it rather than removing it: '||sqlerrm); end;
  insert into public.fx_items (kind, title, assignees) values ('project', 'Assigned then deactivated', array[s]) returning id into u;
  update public.fx_profiles set status = 'disabled' where id = s;
  update public.fx_items set title = 'Edited after the assignee left' where id = u; get diagnostics n = row_count;
  r := r || E'\n' || ('a project assigned to someone deactivated can still be edited (want 1): '||n);
  begin update public.fx_items set assignees = array[a, p] where id = u; r := r || E'\n' || 'FAIL a public user newly assigned'; exception when others then r := r || E'\n' || ('ok a newly added assignee must be staff: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  begin select count(updated_by) into n from public.fx_site; r := r || E'\n' || 'FAIL a visitor read who saved the main page'; exception when insufficient_privilege then r := r || E'\n' || 'ok a visitor cannot see who saved the main page'; end;
  select count(*) into n from public.fx_site where live and key like 'zz_%'; r := r || E'\n' || ('a visitor still reads live sections (want 1): '||n);
  execute 'reset role';
  -- the brand activation script address: staff read it, only an admin sets it, visitors never see it
  update public.fx_profiles set status = 'active' where id = s;
  perform set_config('request.jwt.claims', json_build_object('sub',s,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_content set value = '"https://script.google.com/macros/s/AKfycbSTAFFSTAFFSTAFFSTAFFSTAFF/exec"' where key = 'activation.sheet_url'; r := r || E'\n' || 'FAIL staff set the brand activation address'; exception when others then r := r || E'\n' || ('ok only an admin sets the brand activation address: '||sqlerrm); end;
  select count(*) into n from public.fx_content where key = 'activation.sheet_url'; r := r || E'\n' || ('staff can read the brand activation address (want 1): '||n);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_content set value = '"https://evil.example/exec"' where key = 'activation.sheet_url'; r := r || E'\n' || 'FAIL the brand activation address took a non-Google address'; exception when others then r := r || E'\n' || ('ok it must be an Apps Script address: '||sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); execute 'set local role anon';
  select count(*) into n from public.fx_content where key = 'activation.sheet_url'; r := r || E'\n' || ('a visitor sees the brand activation address (want 0): '||n);
  execute 'reset role';
  -- avatars: a built-in one or a picture in your own folder, nothing else
  perform set_config('request.jwt.claims', json_build_object('sub',q,'role','authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_profiles set avatar = 'preset:4' where id = q; select x.avatar into t from public.fx_profiles x where x.id = q; r := r || E'\n' || ('a member picks a built-in avatar (want preset:4): '||coalesce(t,'none'));
  begin update public.fx_profiles set avatar = 'https://evil.example/x.png' where id = q; r := r || E'\n' || 'FAIL an avatar from another site was accepted'; exception when others then r := r || E'\n' || 'ok an avatar from another site is refused'; end;
  begin update public.fx_profiles set avatar = 'https://hjnqcunyjfnpnunkiacw.supabase.co/storage/v1/object/public/fx-avatars/'||a::text||'/x.png' where id = q; r := r || E'\n' || 'FAIL a picture from someone else''s folder was accepted'; exception when others then r := r || E'\n' || ('ok only your own folder: '||sqlerrm); end;
  update public.fx_profiles set avatar = 'https://hjnqcunyjfnpnunkiacw.supabase.co/storage/v1/object/public/fx-avatars/'||q::text||'/me.png' where id = q; r := r || E'\n' || 'ok a picture in your own folder is accepted';
  select count(*) into n from public.fx_staff_directory(); r := r || E'\n' || ('a guest sees the staff directory with avatars (want 0): '||n);
  execute 'reset role';
  select count(*) into n from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname like 'fx_online_%' and coalesce(qual::text,'') || coalesce(with_check::text,'') like '%fx_is_staff%';
  r := r || E'\n' || ('the online channel is for staff only (want 2 rules): '||n);
  select count(*) into n from public.fx_enrolments where user_agent is not null; r := r || E'\n' || ('enrolments holding a user-agent (want 0): '||n);
  select count(*) into n from public.fx_audit; r := r || E'\n' || ('audit rows written: '||n);
  raise exception E'RESULTS (rolled back):%', r;
end $t$;

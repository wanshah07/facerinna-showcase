-- The laboratory's report behind a study on a product's clinical data sheet (Main page editor, "Clinical data sheets"). The study
-- itself is a row of fx_site, which every visitor reads once it is live; the PDF is not for visitors. It goes into a bucket of its
-- own, private, that only those who may edit the main page can read, add to and clean up. The row holds nothing but the file's
-- random name. A report that visitors may open is uploaded a second time, on purpose, to the public bucket fx-site.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-lab-reports', 'fx-lab-reports', false, 26214400, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy fx_lab_reports_read on storage.objects for select to authenticated using (bucket_id = 'fx-lab-reports' and (select public.fx_can('content')));
create policy fx_lab_reports_add on storage.objects for insert to authenticated with check (bucket_id = 'fx-lab-reports' and (select public.fx_can('content')) and name ~ '^[0-9a-f]{8}-[0-9a-f-]{27}\.pdf$');
create policy fx_lab_reports_remove on storage.objects for delete to authenticated using (bucket_id = 'fx-lab-reports' and (select public.fx_can('content')));

/* self-check, in a transaction that is rolled back
do $t$
declare r text[] := '{}'; ad uuid := gen_random_uuid(); no uuid := gen_random_uuid(); f text := gen_random_uuid() || '.pdf'; i int;
begin
  insert into auth.users (id, email) values (ad, 'lab-admin@test.invalid'), (no, 'lab-none@test.invalid');
  insert into public.fx_profiles (id, email, role, status) values (ad, 'lab-admin@test.invalid', 'admin', 'active'), (no, 'lab-none@test.invalid', 'public', 'active') on conflict (id) do update set role = excluded.role, status = 'active';
  select count(*) into i from storage.buckets where id = 'fx-lab-reports' and not public; r := r || (case when i = 1 then 'ok the bucket is private' else 'FAIL bucket' end)::text;
  set local role authenticated; perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  begin insert into storage.objects (bucket_id, name) values ('fx-lab-reports', f); r := r || 'ok an editor adds a report'::text; exception when others then r := r || ('FAIL add ' || sqlerrm)::text; end;
  begin insert into storage.objects (bucket_id, name) values ('fx-lab-reports', 'Client name.pdf'); r := r || 'FAIL a readable name'::text; exception when others then r := r || 'ok a name that says something is refused'::text; end;
  select count(*) into i from storage.objects where bucket_id = 'fx-lab-reports' and name = f; r := r || (case when i = 1 then 'ok and reads it' else 'FAIL read' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', no, 'role', 'authenticated')::text, true);
  select count(*) into i from storage.objects where bucket_id = 'fx-lab-reports'; r := r || (case when i = 0 then 'ok a member sees none' else 'FAIL member' end)::text;
  begin insert into storage.objects (bucket_id, name) values ('fx-lab-reports', gen_random_uuid() || '.pdf'); r := r || 'FAIL member adds'::text; exception when others then r := r || 'ok and adds none'::text; end;
  reset role; set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true); select count(*) into i from storage.objects where bucket_id = 'fx-lab-reports'; r := r || (case when i = 0 then 'ok a visitor sees none' else 'FAIL visitor' end)::text; reset role;
  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/

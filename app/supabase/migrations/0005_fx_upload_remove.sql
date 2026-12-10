-- A subject may remove what they added at any time, including after they withdraw or are declined:
-- taking part ending is exactly when someone wants their photographs gone. Adding stays closed then.
drop policy fx_uploads_remove on public.fx_uploads;
create policy fx_uploads_remove on public.fx_uploads for delete to authenticated
  using (user_id = auth.uid() and public.fx_my_enrolment(enrolment_id));
drop policy fx_case_remove on storage.objects;
create policy fx_case_remove on storage.objects for delete to authenticated
  using (bucket_id = 'fx-case' and public.fx_my_enrolment(((storage.foldername(name))[1])::uuid));

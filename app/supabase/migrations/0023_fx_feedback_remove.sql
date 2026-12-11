-- A patient who has withdrawn (or was declined) can still remove their own feedback, as they can their photos:
-- taking your words back must not depend on still being in the study. Adding and changing stay closed.
drop policy fx_feedback_remove on public.fx_feedback;
create policy fx_feedback_remove on public.fx_feedback for delete to authenticated
  using (user_id = auth.uid() and public.fx_my_enrolment(enrolment_id));

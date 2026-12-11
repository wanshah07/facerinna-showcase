-- A patient's own feedback on their case study: short notes they can add, change and remove under their ticket.
-- A patient sees and touches only the feedback on their own ticket. Staff who manage case studies can read it;
-- nobody else can. A ticket that is withdrawn or declined can no longer be written to.
create table public.fx_feedback (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fx_feedback_enrolment_idx on public.fx_feedback (enrolment_id, created_at);

create function public.fx_guard_feedback() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid(); new.created_at := now(); new.updated_at := now();
    if (select count(*) from public.fx_feedback f where f.enrolment_id = new.enrolment_id) >= 100 then
      raise exception 'This ticket already holds 100 notes. Remove one before adding another.';
    end if;
  else
    -- only the words can change: not whose note it is, nor which ticket it sits under
    new.id := old.id; new.enrolment_id := old.enrolment_id; new.user_id := old.user_id; new.created_at := old.created_at; new.updated_at := now();
  end if;
  return new;
end;
$$;
create trigger fx_guard_feedback before insert or update on public.fx_feedback for each row execute function public.fx_guard_feedback();
revoke execute on function public.fx_guard_feedback() from public, anon, authenticated;

alter table public.fx_feedback enable row level security;
create policy fx_feedback_read on public.fx_feedback for select to authenticated
  using (public.fx_my_enrolment(enrolment_id) or public.fx_can('case_studies'));
create policy fx_feedback_add on public.fx_feedback for insert to authenticated
  with check (public.fx_my_open_enrolment(enrolment_id));
create policy fx_feedback_change on public.fx_feedback for update to authenticated
  using (user_id = auth.uid() and public.fx_my_open_enrolment(enrolment_id))
  with check (user_id = auth.uid() and public.fx_my_open_enrolment(enrolment_id));
create policy fx_feedback_remove on public.fx_feedback for delete to authenticated
  using (user_id = auth.uid() and public.fx_my_open_enrolment(enrolment_id));
revoke all on public.fx_feedback from anon, authenticated;
grant select, insert, update, delete on public.fx_feedback to authenticated;

-- A person's own day: the notes they pin to a day of the Calendar page, and the tasks they write on Home. Runs after 0064.
--   fx_day_notes     one note a day, at most 120 letters, with the colour of its paper
--   fx_todos         a list: a task, whether it is done, and its place in the list
-- Each row belongs to the person who wrote it, and nobody else reads it: not a colleague, not an admin, not in a count. They go
-- with the account. What the portal already knows (visits, forms, due dates) is not copied here: it is read where it is kept.
create table public.fx_day_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null check (day between date '2020-01-01' and date '2100-12-31'),
  body text not null check (char_length(btrim(body)) between 1 and 120),
  color text not null default 'yellow' check (color in ('yellow', 'pink', 'mint', 'sky')),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table public.fx_todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  place integer not null default 0,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index fx_todos_user_idx on public.fx_todos (user_id, place);

-- whose it is never changes, and one account cannot fill the database
create function public.fx_guard_my_day() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  if auth.uid() is null then return new; end if;
  new.user_id := auth.uid();
  if tg_table_name = 'fx_day_notes' then new.updated_at := now(); end if;
  if tg_op = 'INSERT' then
    execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into n using auth.uid();
    if n >= 1000 then raise exception 'That is the most notes and tasks one person can keep. Remove some old ones first.'; end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.fx_guard_my_day() from public, anon, authenticated;
create trigger fx_guard_my_day before insert or update on public.fx_day_notes for each row execute function public.fx_guard_my_day();
create trigger fx_guard_my_day before insert or update on public.fx_todos for each row execute function public.fx_guard_my_day();

create function public.fx_active_me() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status = 'active');
$$;
revoke execute on function public.fx_active_me() from public, anon;
grant execute on function public.fx_active_me() to authenticated;
alter table public.fx_day_notes enable row level security;
alter table public.fx_todos enable row level security;
create policy fx_day_notes_own on public.fx_day_notes for all to authenticated using (user_id = (select auth.uid()) and (select public.fx_active_me())) with check (user_id = (select auth.uid()) and (select public.fx_active_me()));
create policy fx_todos_own on public.fx_todos for all to authenticated using (user_id = (select auth.uid()) and (select public.fx_active_me())) with check (user_id = (select auth.uid()) and (select public.fx_active_me()));
revoke all on public.fx_day_notes, public.fx_todos from anon, authenticated;
grant select, insert, update, delete on public.fx_day_notes, public.fx_todos to authenticated;

-- both are part of the copy of their data a person can ask for
create or replace function public.fx_export_trail(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'assessment_history', coalesce((select jsonb_agg(to_jsonb(h) - 'entered_by' - 'changed_by' order by h.id)
       from public.fx_assessment_history h join public.fx_enrolments e on e.id = h.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'record_views', coalesce((select jsonb_agg(jsonb_build_object('ticket', e.ticket, 'at', v.at, 'what', v.what, 'by', v.viewer_kind) order by v.id)
       from public.fx_record_views v join public.fx_enrolments e on e.id = v.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'appointments', coalesce((select jsonb_agg((to_jsonb(a) - 'set_by') || jsonb_build_object('ticket', e.ticket) order by a.starts_at)
       from public.fx_appointments a join public.fx_enrolments e on e.id = a.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'product_batches', coalesce((select jsonb_agg((to_jsonb(b) - 'by_user') || jsonb_build_object('ticket', e.ticket) order by b.created_at)
       from public.fx_product_batches b join public.fx_enrolments e on e.id = b.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'form_drafts', coalesce((select jsonb_agg((to_jsonb(d) - 'user_id') || jsonb_build_object('ticket', e.ticket) order by d.updated_at)
       from public.fx_assessment_drafts d join public.fx_enrolments e on e.id = d.enrolment_id where e.user_id = p_user and d.user_id = p_user), '[]'::jsonb),
    'day_notes', coalesce((select jsonb_agg(jsonb_build_object('day', n.day, 'note', n.body) order by n.day) from public.fx_day_notes n where n.user_id = p_user), '[]'::jsonb),
    'own_tasks', coalesce((select jsonb_agg(jsonb_build_object('task', t.label, 'added', t.created_at, 'done', t.done_at) order by t.created_at) from public.fx_todos t where t.user_id = p_user), '[]'::jsonb));
$$;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); ad uuid := gen_random_uuid(); u uuid; n int; msg text; j jsonb; k uuid;
begin
  foreach u in array array[a, b, ad] loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); insert into public.fx_profiles (id, email, full_name, role, areas) values (u, u || '@test.invalid', 'Test My', 'public', '{}') on conflict (id) do nothing; end loop;
  update public.fx_profiles set role = 'admin' where id = ad;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_day_notes (day, body) values (current_date, 'Test note'); insert into public.fx_todos (label) values ('Test task') returning id into k; select count(*) into n from public.fx_day_notes x, public.fx_todos t where x.user_id = a and t.user_id = a;
  r := r || (case when n = 1 then 'ok a person keeps a note and a task' else 'FAIL own ' || n end)::text;
  insert into public.fx_todos (label, user_id) values ('For somebody else', b); select count(*) into n from public.fx_todos where user_id = a; r := r || (case when n = 2 then 'ok a task written for somebody else is one''s own' else 'FAIL forged ' || n end)::text;
  begin insert into public.fx_day_notes (day, body) values (current_date + 1, repeat('x', 121)); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg <> 'none' then 'ok a note has a length' else 'FAIL long' end)::text;
  update public.fx_todos set done_at = now() where id = k; select count(*) into n from public.fx_todos where done_at is not null; r := r || (case when n = 1 then 'ok a task is ticked' else 'FAIL tick' end)::text;
  foreach u in array array[b, ad] loop perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    select (select count(*) from public.fx_day_notes) + (select count(*) from public.fx_todos) into n; update public.fx_todos set label = 'x' where id = k; delete from public.fx_day_notes where user_id = a; r := r || (case when n = 0 then 'ok nobody else sees them' else 'FAIL seen ' || n end)::text; end loop;
  reset role; select count(*) into n from public.fx_todos t, public.fx_day_notes x where t.id = k and t.label = 'Test task' and x.user_id = a; r := r || (case when n = 1 then 'ok ...nor changes or removes them, an admin neither' else 'FAIL changed' end)::text;
  j := public.fx_export_trail(a); r := r || (case when jsonb_array_length(j -> 'day_notes') = 1 and jsonb_array_length(j -> 'own_tasks') = 2 and j ? 'form_drafts' then 'ok they are in the copy of their data' else 'FAIL copy ' || j::text end)::text;
  perform set_config('request.jwt.claims', '{}', true); update public.fx_profiles set status = 'disabled' where id = a; perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_todos; r := r || (case when n = 0 then 'ok an account that was switched off reaches nothing' else 'FAIL off' end)::text;
  reset role; delete from auth.users where id = a; select (select count(*) from public.fx_day_notes where user_id = a) + (select count(*) from public.fx_todos where user_id = a) into n; r := r || (case when n = 0 then 'ok they go with the account' else 'FAIL kept ' || n end)::text;
  r := r || (case when not has_table_privilege('anon', 'public.fx_todos', 'select') and not has_table_privilege('anon', 'public.fx_day_notes', 'select') and not has_function_privilege('anon', 'public.fx_active_me()', 'execute') then 'ok closed to a visitor' else 'FAIL grants' end)::text;
  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/

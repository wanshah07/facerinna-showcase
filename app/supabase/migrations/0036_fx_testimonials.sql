-- Testimonials: a member's own star rating and words about FACERINNA or one of its products.
--
-- Who can do what:
--   a member     writes one testimonial per product (and one about FACERINNA in general), sees only their own,
--                changes the words while it waits for review, and can take it away at any time;
--   a moderator  (an admin, or staff with the 'content' area) reads them all and decides: approved, hidden, or
--                back to pending, with a note. A moderator cannot change a member's words, and cannot decide on
--                a testimonial of their own;
--   the public   reads nothing from the table. One function (fx_testimonials_public) hands out the approved ones
--                with the fields that are safe to show: stars, words, the name as the member chose it, product
--                and month. Never the member's id or e-mail.
-- Nothing a member writes is public until a moderator approves it. Every decision and every removal is logged.
create table public.fx_testimonials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  product text not null default '' check (char_length(product) <= 120),          -- '' is FACERINNA in general
  body text not null check (char_length(btrim(body)) between 10 and 600),
  show_as text not null default 'initial' check (show_as in ('full', 'initial', 'anon')),
  display_name text not null default '' check (char_length(display_name) <= 80), -- worked out here, never sent in
  agreed boolean not null default false check (agreed),                          -- the publish agreement tick
  agreed_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  mod_note text not null default '' check (char_length(mod_note) <= 500),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product)
);
create index fx_testimonials_status_idx on public.fx_testimonials (status, decided_at desc);

-- The name as the member chose to be shown: their full name, their first name and the initial of their last
-- one, or nothing at all (the page then says "Anonymous").
create function public.fx__testimonial_name(p_user uuid, p_show text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_show = 'anon' or n = '' then ''
    when p_show = 'full' or array_length(w, 1) = 1 then left(n, 80)
    else left(w[1], 60) || ' ' || upper(left(w[array_length(w, 1)], 1)) || '.'
  end
  from (select n, string_to_array(n, ' ') as w
          from (select btrim(regexp_replace(coalesce((select full_name from public.fx_profiles where id = p_user), ''), '\s+', ' ', 'g')) as n) a) b;
$$;
revoke execute on function public.fx__testimonial_name(uuid, text) from public, anon, authenticated;

create function public.fx_guard_testimonial() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); words boolean;
begin
  if tg_op = 'INSERT' then
    if me is not null then
      if not exists (select 1 from public.fx_profiles where id = me and status = 'active') then
        raise exception 'Only an active member can leave a testimonial.' using errcode = '42501';
      end if;
      -- a new testimonial is always the writer's own and always waits for review
      new.user_id := me; new.status := 'pending'; new.mod_note := ''; new.decided_by := null; new.decided_at := null;
    end if;
    if new.agreed is not true then raise exception 'Please tick the box to agree first.' using errcode = '22023'; end if;
    if (select count(*) from public.fx_testimonials t where t.user_id = new.user_id) >= 30 then
      raise exception 'You already have 30 testimonials. Withdraw one before adding another.' using errcode = '54000';
    end if;
    new.product := btrim(new.product); new.body := btrim(new.body);
    new.agreed_at := now(); new.created_at := now(); new.updated_at := now();
    new.display_name := public.fx__testimonial_name(new.user_id, new.show_as);
    return new;
  end if;

  new.id := old.id; new.user_id := old.user_id; new.created_at := old.created_at; new.agreed := old.agreed; new.updated_at := now();
  new.product := btrim(new.product); new.body := btrim(new.body);
  words := (new.rating, new.product, new.body, new.show_as) is distinct from (old.rating, old.product, old.body, old.show_as);
  if me is null then   -- the database owner, outside the portal
    new.display_name := public.fx__testimonial_name(new.user_id, new.show_as);
    return new;
  end if;

  if (new.status, new.mod_note) is distinct from (old.status, old.mod_note) then
    -- a decision
    if not public.fx_can('content') then
      raise exception 'Only a FACERINNA moderator can approve or hide a testimonial.' using errcode = '42501';
    end if;
    if old.user_id = me then
      raise exception 'You cannot decide on your own testimonial. Ask another moderator.' using errcode = '42501';
    end if;
    if words then raise exception 'A moderator cannot change a member''s words.' using errcode = '42501'; end if;
    new.display_name := old.display_name; new.agreed_at := old.agreed_at;
    new.decided_by := me; new.decided_at := now();
    perform public.fx_log('testimonial.' || new.status, new.id::text,
      jsonb_build_object('from', old.status, 'to', new.status, 'note', new.mod_note));
    return new;
  end if;

  -- the member's own change to the words
  if old.user_id <> me then
    raise exception 'Only the member who wrote a testimonial can change its words.' using errcode = '42501';
  end if;
  if old.status <> 'pending' then
    raise exception 'A testimonial can be changed only while it waits for review. Withdraw it and write a new one.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.fx_profiles where id = me and status = 'active') then
    raise exception 'Only an active member can change a testimonial.' using errcode = '42501';
  end if;
  new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  new.agreed_at := case when words then now() else old.agreed_at end;
  new.display_name := public.fx__testimonial_name(new.user_id, new.show_as);
  return new;
end;
$$;
create trigger fx_guard_testimonial before insert or update on public.fx_testimonials
  for each row execute function public.fx_guard_testimonial();
revoke execute on function public.fx_guard_testimonial() from public, anon, authenticated;

-- A testimonial taken away is logged: by its writer (withdrawn) or by a moderator (removed). The words are not kept.
create function public.fx_log_testimonial_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null then
    perform public.fx_log(case when old.user_id = auth.uid() then 'testimonial.withdrawn' else 'testimonial.removed' end,
      old.id::text, jsonb_build_object('status', old.status, 'note', old.mod_note));
  end if;
  return old;
end;
$$;
create trigger fx_log_testimonial_gone before delete on public.fx_testimonials
  for each row execute function public.fx_log_testimonial_gone();
revoke execute on function public.fx_log_testimonial_gone() from public, anon, authenticated;

alter table public.fx_testimonials enable row level security;
create policy fx_testimonials_read on public.fx_testimonials for select to authenticated
  using (user_id = auth.uid() or public.fx_can('content'));
create policy fx_testimonials_add on public.fx_testimonials for insert to authenticated
  with check (user_id = auth.uid());
create policy fx_testimonials_change on public.fx_testimonials for update to authenticated
  using (user_id = auth.uid() or public.fx_can('content'))
  with check (user_id = auth.uid() or public.fx_can('content'));
create policy fx_testimonials_remove on public.fx_testimonials for delete to authenticated
  using (user_id = auth.uid() or public.fx_can('content'));
-- Only the columns a person may send in can be written at all; the guard above settles the rest.
revoke all on public.fx_testimonials from anon, authenticated;
grant select, delete on public.fx_testimonials to authenticated;
grant insert (rating, product, body, show_as, agreed) on public.fx_testimonials to authenticated;
grant update (rating, product, body, show_as, status, mod_note) on public.fx_testimonials to authenticated;

-- What the main page and the portal show: approved testimonials only, newest decision first, with the count and
-- the average of ALL approved ones (so the figure never depends on how many are listed). Nothing approved gives
-- count 0, average null and an empty list: the page then shows nothing.
create function public.fx_testimonials_public(p_limit integer default 24) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'count', (select count(*) from public.fx_testimonials where status = 'approved'),
    'average', (select round(avg(rating), 1) from public.fx_testimonials where status = 'approved'),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('rating', t.rating, 'body', t.body, 'name', t.display_name, 'product', t.product,
               'month', to_char(t.created_at at time zone 'Asia/Kuala_Lumpur', 'YYYY-MM'))
             order by t.decided_at desc nulls last, t.created_at desc)
        from (select rating, body, display_name, product, created_at, decided_at from public.fx_testimonials
               where status = 'approved' order by decided_at desc nulls last, created_at desc
               limit least(greatest(coalesce(p_limit, 24), 1), 60)) t), '[]'::jsonb));
$$;
revoke execute on function public.fx_testimonials_public(integer) from public;
grant execute on function public.fx_testimonials_public(integer) to anon, authenticated;

/* A self-check to run by hand in the SQL editor after this migration. It writes as two existing accounts (one
   admin, one guest), reads as a visitor, and then throws everything away: the last line raises on purpose, which
   rolls the whole block back. Read the RESULTS line; every item should say ok.

do $$
declare
  adm uuid; mem uuid; tid uuid; r text[] := '{}'; pub jsonb; n int; before jsonb;
begin
  select id into adm from public.fx_profiles where role = 'admin' and status = 'active' order by created_at limit 1;
  select id into mem from public.fx_profiles where role = 'public' and status = 'active' order by created_at limit 1;
  if adm is null or mem is null then raise exception 'RESULTS cannot run: needs one active admin and one active guest account'; end if;
  before := public.fx_testimonials_public();

  -- as the guest
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin
    insert into public.fx_testimonials (rating, product, body, show_as, agreed) values (5, 'SELF-CHECK', 'Self-check words, not a real review.', 'anon', false);
    r := r || 'FAIL no tick was accepted'::text;
  exception when others then r := r || 'ok no tick is refused'::text; end;
  insert into public.fx_testimonials (rating, product, body, show_as, agreed) values (5, 'SELF-CHECK', 'Self-check words, not a real review.', 'anon', true) returning id into tid;
  select count(*) into n from public.fx_testimonials where id = tid and status = 'pending' and user_id = mem and display_name = '';
  r := r || (case when n = 1 then 'ok member adds, pending, anonymous' else 'FAIL member add' end)::text;
  begin
    insert into public.fx_testimonials (rating, product, body, show_as, agreed) values (4, 'SELF-CHECK', 'A second one for the same product.', 'anon', true);
    r := r || 'FAIL two for one product'::text;
  exception when unique_violation then r := r || 'ok one per product'::text; end;
  begin
    update public.fx_testimonials set status = 'approved' where id = tid;
    r := r || 'FAIL member approved their own'::text;
  exception when others then r := r || 'ok member cannot approve'::text; end;
  update public.fx_testimonials set body = 'Self-check words, changed while pending.', rating = 4 where id = tid;
  r := r || 'ok member edits while pending'::text;
  reset role;
  pub := public.fx_testimonials_public();
  r := r || (case when (pub ->> 'count')::int = (before ->> 'count')::int then 'ok pending is not public' else 'FAIL pending is public' end)::text;

  -- as the admin
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_testimonials where id = tid;
  r := r || (case when n = 1 then 'ok moderator reads it' else 'FAIL moderator cannot read' end)::text;
  begin
    update public.fx_testimonials set status = 'approved', body = 'Words a moderator wrote.' where id = tid;
    r := r || 'FAIL moderator changed the words'::text;
  exception when others then r := r || 'ok moderator cannot change words'::text; end;
  update public.fx_testimonials set status = 'approved', mod_note = 'self-check' where id = tid;
  reset role;
  pub := public.fx_testimonials_public();
  r := r || (case when (pub ->> 'count')::int = (before ->> 'count')::int + 1 then 'ok approved is public' else 'FAIL approved not public' end)::text;
  r := r || (case when not exists (select 1 from jsonb_array_elements(pub -> 'items') i where i ?| array['id', 'user_id', 'email', 'mod_note', 'decided_by'])
    then 'ok public fields are display-safe' else 'FAIL public fields leak' end)::text;
  select count(*) into n from public.fx_audit where action = 'testimonial.approved' and target = tid::text and actor = adm;
  r := r || (case when n = 1 then 'ok decision is logged' else 'FAIL decision not logged' end)::text;

  -- a visitor reads nothing from the table itself
  set local role anon;
  begin
    select count(*) into n from public.fx_testimonials;
    r := r || 'FAIL visitor read the table'::text;
  exception when insufficient_privilege then r := r || 'ok visitor cannot read the table'::text; end;
  reset role;

  -- back as the guest: no edit once approved, another member's row is unseen, withdrawing takes it off
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin
    update public.fx_testimonials set body = 'Changed after approval, which is not allowed.' where id = tid;
    r := r || 'FAIL edited after approval'::text;
  exception when others then r := r || 'ok no edit after approval'::text; end;
  select count(*) into n from public.fx_testimonials where user_id <> mem;
  r := r || (case when n = 0 then 'ok member sees only their own' else 'FAIL member sees others' end)::text;
  delete from public.fx_testimonials where id = tid;
  reset role;
  pub := public.fx_testimonials_public();
  r := r || (case when (pub ->> 'count')::int = (before ->> 'count')::int then 'ok withdrawn is off the page' else 'FAIL withdrawn still public' end)::text;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $$;
*/

-- Deciding a waiting request from Telegram.
--
-- An admin may connect their own Telegram chat. When somebody asks for staff access, for the doctor workspace, for a
-- clinic to be listed or to open a case study, that chat gets a short message with Approve and Decline. It is OFF until
-- an admin switches it on (telegram.on), because names then pass through Telegram, a company outside Malaysia.
--
-- What this adds
--   telegram.on           the switch. Readable by every page (each page that files a request must know whether to tell the
--                         function), changed by an admin only, never removed.
--   fx_telegram_codes     the one-time code that connects a chat: only its hash, ten minutes, one per admin, used once.
--   fx_telegram_links     which chat belongs to which admin, and the language to write to them in.
--   fx_telegram_tasks     one row per request and connected admin: what the buttons under that message may do. The
--                         buttons carry only this row's random id. A row works once and for seven days.
-- Nobody reads or writes these three tables from a browser: no policy, no grant.
--
-- Who may call what
--   an admin, signed in (with the second step, if they have one):  fx_telegram_code, fx_telegram_me, fx_telegram_unlink_me
--   the fx-telegram function (service role) only:                   everything else
--
-- How a decision is made. fx_telegram_act() is given a task and the chat the press came from. It checks, every time,
-- that the switch is on, that this chat still belongs to the admin the message was sent to and that this person is still
-- an active admin, that the task is unused and not expired, that the request is still the one the message described, and
-- only then does what the portal would do, AS THAT ADMIN: the same guards, triggers and functions run and the activity log
-- names them, with a second line saying it came by Telegram. An admin with two-step login used the second step when they
-- connected the chat; after that the chat itself is what proves them, so a lost phone must be disconnected (portal, or /stop).

-- ---------------------------------------------------------------------------------------------
-- 1. The switch
-- ---------------------------------------------------------------------------------------------
insert into public.fx_content (key, value, is_public) values ('telegram.on', 'false'::jsonb, true) on conflict (key) do nothing;
create function public.fx_guard_telegram_setting() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.key = 'telegram.on' then raise exception 'This setting cannot be removed. Switch it off instead.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.key is distinct from old.key and 'telegram.on' in (old.key, new.key) then raise exception 'A content key cannot be renamed.'; end if;
  if new.key <> 'telegram.on' then return new; end if;
  if jsonb_typeof(new.value) <> 'boolean' then raise exception 'telegram.on is on or off.'; end if;
  if not new.is_public then raise exception 'This setting must stay readable: every page that files a request reads it.'; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then raise exception 'Only an admin can switch Telegram approvals.'; end if;
  perform public.fx_log('telegram.switch', 'telegram.on', jsonb_build_object('on', new.value));
  return new;
end;
$$;
create trigger fx_guard_telegram_setting before insert or update or delete on public.fx_content for each row execute function public.fx_guard_telegram_setting();
revoke execute on function public.fx_guard_telegram_setting() from public, anon, authenticated;
create function public.fx__telegram_on() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select value = 'true'::jsonb from public.fx_content where key = 'telegram.on'), false);
$$;
revoke execute on function public.fx__telegram_on() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. The three tables
-- ---------------------------------------------------------------------------------------------
create table public.fx_telegram_codes (
  user_id uuid primary key references public.fx_profiles (id) on delete cascade,
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  lang text not null default 'en' check (lang in ('en', 'ms', 'zh')),
  expires_at timestamptz not null
);
create table public.fx_telegram_links (
  user_id uuid primary key references public.fx_profiles (id) on delete cascade,
  chat_id bigint not null unique,
  lang text not null default 'en' check (lang in ('en', 'ms', 'zh')),
  linked_at timestamptz not null default now(),
  told_at timestamptz not null default now()      -- the newest testimonial or personal data request already mentioned as a count
);
create table public.fx_telegram_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.fx_telegram_links (user_id) on delete cascade,
  kind text not null check (kind in ('staff', 'doctor', 'clinic', 'study')),
  target text not null check (length(target) <= 80),   -- ids only
  asked_at timestamptz not null,                       -- when that request was made: asking again is another request
  seen text not null default '',                       -- what the message showed that matters to the decision (the clinic)
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  unique (user_id, kind, target, asked_at)
);
alter table public.fx_telegram_codes enable row level security;
alter table public.fx_telegram_links enable row level security;
alter table public.fx_telegram_tasks enable row level security;
revoke all on public.fx_telegram_codes, public.fx_telegram_links, public.fx_telegram_tasks from anon, public, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Connecting a chat
-- ---------------------------------------------------------------------------------------------
create function public.fx_telegram_code(p_lang text default 'en') returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare code text := upper(substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 17, 8) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can connect Telegram.'; end if;
  delete from public.fx_telegram_codes c where c.expires_at < now() or c.user_id = auth.uid();
  insert into public.fx_telegram_codes (user_id, hash, lang, expires_at)
    values (auth.uid(), encode(sha256(convert_to(code, 'UTF8')), 'hex'), case when p_lang in ('ms', 'zh') then p_lang else 'en' end, now() + interval '10 minutes');
  return code;
end;
$$;
create function public.fx_telegram_me() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('linked', l.user_id is not null, 'linked_at', l.linked_at)
    from (select 1) one left join public.fx_telegram_links l on l.user_id = auth.uid() where auth.uid() is not null;
$$;
create function public.fx_telegram_unlink_me() returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from public.fx_telegram_codes where user_id = auth.uid();
  delete from public.fx_telegram_links where user_id = auth.uid();
  if found then perform public.fx_log('telegram.unlinked', auth.uid()::text, jsonb_build_object('by', 'portal')); end if;
  return true;
end;
$$;
revoke execute on function public.fx_telegram_code(text), public.fx_telegram_me(), public.fx_telegram_unlink_me() from public, anon;
grant execute on function public.fx_telegram_code(text), public.fx_telegram_me(), public.fx_telegram_unlink_me() to authenticated;

create function public.fx__telegram_admin(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles p where p.id = p_user and p.role = 'admin' and p.status = 'active');
$$;
revoke execute on function public.fx__telegram_admin(uuid) from public, anon, authenticated;

-- a chat sent /start with a code. Answers the language to reply in, or null when the code is wrong, used or too old.
create function public.fx_telegram_link(p_code text, p_chat bigint) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.fx_telegram_codes;
begin
  if p_chat is null or p_chat <= 0 then return null; end if;    -- a group or a channel has a negative id
  delete from public.fx_telegram_codes x where x.hash = encode(sha256(convert_to(upper(btrim(coalesce(p_code, ''))), 'UTF8')), 'hex') returning * into c;
  if c.user_id is null or c.expires_at < now() or not public.fx__telegram_admin(c.user_id) then return null; end if;
  delete from public.fx_telegram_links l where l.chat_id = p_chat or l.user_id = c.user_id;
  insert into public.fx_telegram_links (user_id, chat_id, lang) values (c.user_id, p_chat, c.lang);
  insert into public.fx_audit (actor, action, target, detail) values (c.user_id, 'telegram.linked', c.user_id::text, null);
  return c.lang;
end;
$$;
create function public.fx_telegram_unlink(p_chat bigint) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare l public.fx_telegram_links;
begin
  delete from public.fx_telegram_links x where x.chat_id = p_chat returning * into l;
  if l.user_id is null then return null; end if;
  insert into public.fx_audit (actor, action, target, detail) values (l.user_id, 'telegram.unlinked', l.user_id::text, jsonb_build_object('by', 'telegram'));
  return l.lang;
end;
$$;
-- the chat of one admin, for the test message
create function public.fx_telegram_chat(p_user uuid) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('chat', l.chat_id, 'lang', l.lang) from public.fx_telegram_links l where l.user_id = p_user and public.fx__telegram_admin(p_user);
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. What waits, as a message may show it: the kind, a name, an address with its first letter only, and the clinic a
--    decision would list or open. Never a phone number, a note, a registration number, a study or anything about health.
-- ---------------------------------------------------------------------------------------------
create function public.fx__telegram_mask(p_email text) returns text language sql immutable set search_path = public, pg_temp as $$
  select case when p_email ~ '^[^@]+@[^@]+$' then left(p_email, 1) || '***@' || split_part(p_email, '@', 2) else '' end;
$$;
create function public.fx__telegram_waiting() returns table (kind text, target text, asked_at timestamptz, who text, mail text, clinic text, seen text, can_approve boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select 'staff', p.id::text, p.created_at, coalesce(p.full_name, ''), public.fx__telegram_mask(p.email), '', '', true
    from public.fx_profiles p where p.wants_staff and p.role = 'public' and p.status = 'active'
  union all
  select case when d.kind = 'assessor' then 'assessor' else 'doctor' end, d.id::text, d.requested_at, coalesce(nullif(d.display_name, ''), p.full_name, ''), public.fx__telegram_mask(p.email),
         coalesce(c.name, ''), coalesce(c.id::text, ''), c.id is not null
    from public.fx_doctors d join public.fx_profiles p on p.id = d.id and p.status = 'active'
    left join public.fx_clinics c on c.id = coalesce(d.clinic_id, d.clinic_wanted) and c.active and c.review = 'listed'
   where d.status = 'pending'
  union all
  select 'clinic', c.id::text, c.created_at, coalesce(p.full_name, ''), public.fx__telegram_mask(p.email), concat_ws(', ', c.name, nullif(c.state, '')), concat_ws(', ', c.name, nullif(c.state, '')), true
    from public.fx_clinics c left join public.fx_profiles p on p.id = c.proposed_by where c.review = 'pending'
  union all
  select 'study', q.study_id::text || ':' || q.user_id::text, q.created_at, q.full_name, public.fx__telegram_mask(q.email), '', '', true
    from public.fx_study_requests q;
$$;
revoke execute on function public.fx__telegram_mask(text), public.fx__telegram_waiting() from public, anon, authenticated;

-- Files a task for each connected admin and request that has none, and answers the messages to send. Calling it again
-- answers nothing twice. Expired tasks are cleared first, so a request still waiting after seven days is mentioned again.
create function public.fx_telegram_pending() returns table (task uuid, chat_id bigint, lang text, kind text, who text, mail text, clinic text, can_approve boolean)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.fx_telegram_links l where not public.fx__telegram_admin(l.user_id);
  delete from public.fx_telegram_tasks t where t.expires_at < now();
  if not public.fx__telegram_on() then return; end if;
  -- decided once and waiting again: the person asked again, so the old answer's row makes room for a new message
  delete from public.fx_telegram_tasks t using public.fx__telegram_waiting() x where t.used_at is not null and x.target = t.target and x.asked_at = t.asked_at;
  return query
  with w as (select * from public.fx__telegram_waiting() x order by x.asked_at desc limit 25),
  made as (
    insert into public.fx_telegram_tasks as t (user_id, kind, target, asked_at, seen)
    select l.user_id, case when w.kind = 'assessor' then 'doctor' else w.kind end, w.target, w.asked_at, w.seen from w cross join public.fx_telegram_links l
    on conflict do nothing returning t.id, t.user_id, t.kind, t.target)
  select m.id, l.chat_id, l.lang, w.kind, w.who, w.mail, w.clinic, w.can_approve
    from made m join public.fx_telegram_links l on l.user_id = m.user_id
    join w on w.target = m.target and case when w.kind = 'assessor' then 'doctor' else w.kind end = m.kind
   order by w.asked_at;
end;
$$;
-- a message that could not be sent: forget its task, so the next sweep tries again
create function public.fx_telegram_unsent(p_task uuid) returns boolean language sql security definer set search_path = public, pg_temp as $$
  delete from public.fx_telegram_tasks t where t.id = p_task and t.used_at is null returning true;
$$;
-- Testimonials and personal data requests are decided in the portal only: how many wait, for each admin who has not been
-- told since the newest arrived.
create function public.fx_telegram_counts() returns table (chat_id bigint, lang text, testimonials int, data_requests int)
language plpgsql security definer set search_path = public, pg_temp as $$
declare nt int; nd int; newest timestamptz;
begin
  if not public.fx__telegram_on() then return; end if;
  select count(*)::int into nt from public.fx_testimonials x where x.status = 'pending';
  select count(*)::int into nd from public.fx_data_requests x where x.status = 'open';
  select greatest((select max(x.created_at) from public.fx_testimonials x where x.status = 'pending'), (select max(x.created_at) from public.fx_data_requests x where x.status = 'open')) into newest;
  if nt + nd = 0 then return; end if;
  return query update public.fx_telegram_links l set told_at = newest where l.told_at < newest and public.fx__telegram_admin(l.user_id) returning l.chat_id, l.lang, nt, nd;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. A press on a button
-- ---------------------------------------------------------------------------------------------
-- what a task's buttons may do now, without doing anything (for the "are you sure" step)
create function public.fx_telegram_task(p_task uuid, p_chat bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t public.fx_telegram_tasks; w record; lg text;
begin
  select l.lang into lg from public.fx_telegram_links l where l.chat_id = p_chat and public.fx__telegram_admin(l.user_id);
  if lg is null then return jsonb_build_object('result', 'stopped'); end if;
  if not public.fx__telegram_on() then return jsonb_build_object('result', 'off', 'lang', lg); end if;
  select x.* into t from public.fx_telegram_tasks x join public.fx_telegram_links l on l.user_id = x.user_id where x.id = p_task and l.chat_id = p_chat;
  if t.id is null or t.expires_at < now() then return jsonb_build_object('result', 'old', 'lang', lg); end if;
  if t.used_at is not null then return jsonb_build_object('result', 'already', 'lang', lg); end if;
  select * into w from public.fx__telegram_waiting() x where x.target = t.target and case when x.kind = 'assessor' then 'doctor' else x.kind end = t.kind;
  if not found or w.asked_at <> t.asked_at then return jsonb_build_object('result', 'already', 'lang', lg); end if;
  if w.seen <> t.seen then return jsonb_build_object('result', 'changed', 'lang', lg); end if;
  return jsonb_build_object('result', 'open', 'lang', lg, 'kind', w.kind, 'can_approve', w.can_approve);
end;
$$;

create function public.fx_telegram_act(p_task uuid, p_chat bigint, p_ok boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare chk jsonb; t public.fx_telegram_tasks; was text := coalesce(current_setting('request.jwt.claims', true), ''); was_sub text := coalesce(current_setting('request.jwt.claim.sub', true), ''); n int := 0; why text := '';
begin
  -- one press at a time for a task: a second one waits here, then finds it used
  select * into t from public.fx_telegram_tasks x where x.id = p_task for update;
  chk := public.fx_telegram_task(p_task, p_chat);
  if chk ->> 'result' <> 'open' then return chk; end if;
  if p_ok is null then return chk; end if;
  if p_ok and not (chk ->> 'can_approve')::boolean then return chk || '{"result":"noclinic"}'; end if;

  -- from here on, as that admin: the portal's own guards and functions decide
  perform set_config('request.jwt.claims', json_build_object('sub', t.user_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('request.jwt.claim.sub', t.user_id::text, true);
  begin
    if t.kind = 'staff' then
      if p_ok then update public.fx_profiles set role = 'staff', areas = '{}' where id = t.target::uuid and wants_staff and role = 'public' and status = 'active';
      else update public.fx_profiles set wants_staff = false where id = t.target::uuid and wants_staff and role = 'public'; end if;
      get diagnostics n = row_count;
    elsif t.kind = 'doctor' then
      if p_ok then update public.fx_doctors set status = 'approved', clinic_id = t.seen::uuid where id = t.target::uuid and status = 'pending';
      else update public.fx_doctors set status = 'declined' where id = t.target::uuid and status = 'pending'; end if;
      get diagnostics n = row_count;
    elsif t.kind = 'clinic' then
      perform public.fx_clinic_decide(t.target::uuid, p_ok); n := 1;
    else
      if p_ok then perform public.fx_grant_access(split_part(t.target, ':', 1)::uuid, split_part(t.target, ':', 2)::uuid); n := 1;
      else delete from public.fx_study_requests q where q.study_id = split_part(t.target, ':', 1)::uuid and q.user_id = split_part(t.target, ':', 2)::uuid; get diagnostics n = row_count; end if;
    end if;
    if n = 1 then perform public.fx_log(case when p_ok then 'telegram.approved' else 'telegram.declined' end, t.target, jsonb_build_object('kind', t.kind, 'by', 'telegram')); end if;
  exception when others then n := -1; why := left(sqlerrm, 200);
  end;
  perform set_config('request.jwt.claims', was, true); perform set_config('request.jwt.claim.sub', was_sub, true);
  if n = -1 then raise warning 'fx_telegram_act: %', why; return chk || '{"result":"refused"}'; end if;
  if n = 0 then return chk || '{"result":"already"}'; end if;
  update public.fx_telegram_tasks x set used_at = now() where x.kind = t.kind and x.target = t.target and x.used_at is null;
  return chk || jsonb_build_object('result', case when p_ok then 'approved' else 'declined' end);
end;
$$;
revoke execute on function public.fx_telegram_link(text, bigint), public.fx_telegram_unlink(bigint), public.fx_telegram_chat(uuid), public.fx_telegram_pending(), public.fx_telegram_unsent(uuid),
  public.fx_telegram_counts(), public.fx_telegram_task(uuid, bigint), public.fx_telegram_act(uuid, bigint, boolean) from public, anon, authenticated;
grant execute on function public.fx_telegram_link(text, bigint), public.fx_telegram_unlink(bigint), public.fx_telegram_chat(uuid), public.fx_telegram_pending(), public.fx_telegram_unsent(uuid),
  public.fx_telegram_counts(), public.fx_telegram_task(uuid, bigint), public.fx_telegram_act(uuid, bigint, boolean) to service_role;

/* A self-check to run by hand in the SQL editor after this migration. Made-up accounts, one of them an admin with a
   made-up chat number, and one request of each kind. It connects, sweeps, presses and presses again, as the function
   would, tries the same as a visitor and a signed-in person, and then throws everything away: the last line raises on
   purpose, which rolls the whole block back. Requests that really wait are counted, never touched. Read the RESULTS line;
   every item should say ok.

do $t$
declare
  ad uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); ws uuid := gen_random_uuid(); w2 uuid := gen_random_uuid(); dr uuid := gen_random_uuid(); d2 uuid := gen_random_uuid(); pt uuid := gen_random_uuid();
  ca uuid; cp uuid; st uuid; r text[] := '{}'; n int; v jsonb; code text; failed boolean; tk uuid; ch bigint := 990000000001; c2 bigint := 990000000002; rec record;
begin
  delete from public.fx_telegram_links; -- only inside this block: real connections come back when it is rolled back
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', m || '.tg@test.invalid', now(), '{}'
      from (values (ad, 'admin'), (a2, 'second'), (ws, 'staff'), (w2, 'other'), (dr, 'doctor'), (d2, 'later'), (pt, 'person')) a(x, m);
  insert into public.fx_profiles (id, email, full_name, phone, role, wants_staff, staff_note)
    select x, m || '.tg@test.invalid', 'Test Tg ' || m, '0123450009', ro, wa, 'a private note' from (values (ad, 'admin', 'admin', false), (a2, 'second', 'admin', false), (ws, 'staff', 'public', true), (w2, 'other', 'public', true),
      (dr, 'doctor', 'public', false), (d2, 'later', 'public', false), (pt, 'person', 'public', false)) a(x, m, ro, wa)
    on conflict (id) do update set role = excluded.role, wants_staff = excluded.wants_staff;
  insert into public.fx_clinics (name) values ('Test Clinic Tg') returning id into ca;
  insert into public.fx_clinics (name, state, active, review, proposed_by) values ('Test Proposal Tg', 'Kedah', false, 'pending', dr) returning id into cp;
  insert into public.fx_doctors (id, status, display_name, mmc_no, clinic_wanted) values (dr, 'pending', 'Dr. Test Tg', '00077', ca), (d2, 'pending', 'Dr. Later Tg', '00078', null);
  insert into public.fx_studies (code, title, status) values ('ZQTG', 'Test eczema study title', 'draft') returning id into st;
  insert into public.fx_study_requests (study_id, user_id, email, full_name) values (st, pt, 'person.tg@test.invalid', 'Test Tg person');
  r := r || (case when (select value from public.fx_content where key = 'telegram.on') = 'false'::jsonb then 'ok off to begin with' else 'NOTE telegram.on is already on' end)::text;

  -- a. connecting
  perform set_config('request.jwt.claims', json_build_object('sub', ws, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin perform public.fx_telegram_code(); exception when others then failed := true; end;
  r := r || (case when failed then 'ok only an admin gets a code' else 'FAIL a guest got a code' end)::text;
  failed := false; begin perform public.fx_telegram_pending(); exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok a signed-in person cannot call the sweep' else 'FAIL sweep callable' end)::text;
  failed := false; begin perform public.fx_telegram_act(gen_random_uuid(), ch, true); exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok a signed-in person cannot call the decision' else 'FAIL act callable' end)::text;
  failed := false; begin update public.fx_content set value = 'true' where key = 'telegram.on'; get diagnostics n = row_count; failed := n = 0; exception when others then failed := true; end;
  r := r || (case when failed then 'ok a guest cannot switch it on' else 'FAIL guest switched it on' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  code := public.fx_telegram_code('ms'); update public.fx_content set value = 'false' where key = 'telegram.on';
  failed := false; begin select count(*) into n from public.fx_telegram_codes; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok the codes are not readable, not even by an admin' else 'FAIL codes readable' end)::text; reset role;
  r := r || (case when length(code) = 20 and not exists (select 1 from public.fx_telegram_codes where hash = code) then 'ok a code of 20, kept as a hash' else 'FAIL code ' || length(code) end)::text;
  set local role service_role;
  r := r || (case when public.fx_telegram_link('WRONGWRONGWRONG', ch) is null then 'ok a wrong code connects nobody' else 'FAIL wrong code' end)::text;
  r := r || (case when public.fx_telegram_link(code, -100123) is null then 'ok a group is refused' else 'FAIL group connected' end)::text;
  r := r || (case when public.fx_telegram_link(lower(code), ch) = 'ms' then 'ok the code connects the chat, in the language chosen' else 'FAIL code refused' end)::text;
  r := r || (case when public.fx_telegram_link(code, c2) is null then 'ok a code works once' else 'FAIL code reused' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a2, 'role', 'authenticated')::text, true); set local role authenticated; code := public.fx_telegram_code(); reset role;
  update public.fx_telegram_codes set expires_at = now() - interval '1 second' where user_id = a2;
  set local role service_role; r := r || (case when public.fx_telegram_link(code, c2) is null then 'ok a code older than ten minutes is refused' else 'FAIL old code' end)::text;

  -- b. off: nothing is sent, and nothing can be pressed
  select count(*) into n from public.fx_telegram_pending(); reset role;
  r := r || (case when n = 0 then 'ok off: no message' else 'FAIL messages while off' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_content set value = 'true' where key = 'telegram.on'; reset role; perform set_config('request.jwt.claims', '', true);

  -- c. the messages
  set local role service_role; create temp table tgm on commit drop as select * from public.fx_telegram_pending(); reset role;
  select count(*) into n from tgm where who like 'Test Tg%' or who like 'Dr. % Tg' or clinic like 'Test Proposal%';
  r := r || (case when n = 6 then 'ok one message for each of the six requests' else 'FAIL messages ' || n end)::text;
  r := r || (case when not exists (select 1 from tgm where row_to_json(tgm)::text ~ 'a private note|0123450009|00077|eczema|ZQTG|staff\.tg@') and exists (select 1 from tgm where mail = 's***@test.invalid')
    then 'ok no note, phone, registration number, study or whole address in any of them' else 'FAIL something private in a message' end)::text;
  r := r || (case when (select can_approve and clinic = 'Test Clinic Tg' from tgm where who = 'Dr. Test Tg') and not (select can_approve from tgm where who = 'Dr. Later Tg') then 'ok a doctor can be approved only with a listed clinic' else 'FAIL doctor' end)::text;
  set local role service_role; select count(*) into n from public.fx_telegram_pending(); reset role; r := r || (case when n = 0 then 'ok nothing is sent twice' else 'FAIL sent twice ' || n end)::text;

  -- d. pressing
  select task into tk from tgm where who = 'Test Tg staff'; set local role service_role;
  r := r || (case when public.fx_telegram_act(tk, c2, true) ->> 'result' = 'stopped' then 'ok another chat cannot press it' else 'FAIL another chat pressed' end)::text;
  v := public.fx_telegram_act(tk, ch, true); reset role;
  r := r || (case when v ->> 'result' = 'approved' and (select role = 'staff' and areas = '{}' and not wants_staff from public.fx_profiles where id = ws) then 'ok staff approved, with no areas' else 'FAIL ' || v::text end)::text;
  r := r || (case when exists (select 1 from public.fx_audit where actor = ad and action = 'telegram.approved' and target = ws::text) and exists (select 1 from public.fx_audit where actor = ad and action = 'member.access' and target = ws::text)
    then 'ok both log lines name that admin' else 'FAIL log' end)::text;
  set local role service_role; v := public.fx_telegram_act(tk, ch, false); reset role;
  r := r || (case when v ->> 'result' = 'already' and (select role from public.fx_profiles where id = ws) = 'staff' then 'ok a second press does nothing' else 'FAIL second press ' || v::text end)::text;
  select task into tk from tgm where who = 'Test Tg other'; set local role service_role; v := public.fx_telegram_act(tk, ch, false); reset role;
  r := r || (case when v ->> 'result' = 'declined' and (select role = 'public' and not wants_staff from public.fx_profiles where id = w2) then 'ok staff declined' else 'FAIL ' || v::text end)::text;
  select task into tk from tgm where who = 'Dr. Later Tg'; set local role service_role; v := public.fx_telegram_act(tk, ch, true); reset role;
  r := r || (case when v ->> 'result' = 'noclinic' and (select status from public.fx_doctors where id = d2) = 'pending' then 'ok no clinic, no approval' else 'FAIL ' || v::text end)::text;
  select task into tk from tgm where who = 'Dr. Test Tg'; set local role service_role; v := public.fx_telegram_act(tk, ch, true); reset role;
  r := r || (case when v ->> 'result' = 'approved' and (select status = 'approved' and clinic_id = ca and not verified from public.fx_doctors where id = dr) then 'ok the doctor is approved for that clinic, not verified' else 'FAIL ' || v::text end)::text;
  select task into tk from tgm where clinic like 'Test Proposal%'; update public.fx_clinics set name = 'Test Other Name Tg' where id = cp;
  set local role service_role; v := public.fx_telegram_act(tk, ch, true); reset role;
  r := r || (case when v ->> 'result' = 'changed' and (select review from public.fx_clinics where id = cp) = 'pending' then 'ok a clinic renamed after the message is not approved by it' else 'FAIL ' || v::text end)::text;
  update public.fx_clinics set name = 'Test Proposal Tg' where id = cp; set local role service_role; v := public.fx_telegram_act(tk, ch, true); reset role;
  r := r || (case when v ->> 'result' = 'approved' and (select active and review = 'listed' from public.fx_clinics where id = cp) then 'ok the clinic is listed' else 'FAIL ' || v::text end)::text;
  select task into tk from tgm where kind = 'study' and who = 'Test Tg person'; update public.fx_telegram_tasks set expires_at = now() - interval '1 second' where id = tk;
  set local role service_role; v := public.fx_telegram_act(tk, ch, true); reset role;
  r := r || (case when v ->> 'result' = 'old' then 'ok a button older than seven days does nothing' else 'FAIL ' || v::text end)::text;
  update public.fx_telegram_tasks set expires_at = now() + interval '1 day' where id = tk; set local role service_role; v := public.fx_telegram_act(tk, ch, true); reset role;
  r := r || (case when v ->> 'result' = 'approved' and exists (select 1 from public.fx_study_access where study_id = st and email = 'person.tg@test.invalid') and not exists (select 1 from public.fx_study_requests where study_id = st) then 'ok access to the study given' else 'FAIL ' || v::text end)::text;
  r := r || (case when coalesce(current_setting('request.jwt.claims', true), '') = '' then 'ok nobody stays signed in afterwards' else 'FAIL claims left behind' end)::text;

  update public.fx_profiles set wants_staff = true where id = w2; set local role service_role; select count(*) into n from public.fx_telegram_pending() where who = 'Test Tg other'; reset role;
  r := r || (case when n = 1 then 'ok asking again after a refusal is mentioned again' else 'FAIL asked again: ' || n end)::text;

  -- e. no longer an admin, and the counts
  insert into public.fx_data_requests (user_id, kind) values (pt, 'export'); update public.fx_telegram_links set told_at = now() - interval '1 day';
  set local role service_role; select * into rec from public.fx_telegram_counts() where chat_id = ch; select count(*) into n from public.fx_telegram_counts(); reset role;
  r := r || (case when rec.data_requests >= 1 and n = 0 then 'ok data requests as a count, once' else 'FAIL counts' end)::text;
  select task into tk from tgm where who = 'Dr. Later Tg'; update public.fx_profiles set role = 'staff' where id = ad;
  set local role service_role; v := public.fx_telegram_act(tk, ch, false); select count(*) into n from public.fx_telegram_pending(); reset role;
  r := r || (case when v ->> 'result' = 'stopped' and (select status from public.fx_doctors where id = d2) = 'pending' and not exists (select 1 from public.fx_telegram_links where user_id = ad) then 'ok someone who is no longer an admin decides nothing, and is disconnected' else 'FAIL ' || v::text end)::text;
  set local role anon; failed := false; begin perform public.fx_telegram_me(); exception when insufficient_privilege then failed := true; end; reset role;
  r := r || (case when failed then 'ok a visitor is refused' else 'FAIL visitor' end)::text;
  raise exception 'RESULTS %', array_to_string(r, E'\n');
end
$t$;
*/

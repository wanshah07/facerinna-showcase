-- Asking for staff access, for someone who already has an account.
--
-- Until now the only moment a person could say "I am FACERINNA staff" was the sign-up form. Someone who had
-- signed up as a guest first (at the booth, say), or whose sign-up was finished on the "One more step" page,
-- had no way to ask afterwards: they stayed a public member and no admin was told.
--
-- This adds the one thing they need: fx_staff_request(), which records (or takes back) their own request.
-- It gives no access at all. The person stays a public member until an admin approves them under Members,
-- exactly as before; an admin's invite still makes an invited e-mail address staff on its first sign-in.
--
-- A member may not change wants_staff or staff_note themselves: fx_protect_profile puts both back for anyone
-- who is not an admin. So this function, and only this function, writes those two columns for the caller.
-- It does that by stepping out of the caller's sign-in for the one statement (the guard then sees the write
-- as the system's own, the way it sees a migration), and steps back in before anything else runs. Nothing
-- but wants_staff and staff_note is written, and only on the caller's own row, and only while that row is a
-- public, active one.
create function public.fx_staff_request(p_ask boolean, p_note text)
returns public.fx_profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.fx_profiles;
  uid uuid := auth.uid();
  note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
  claims text := current_setting('request.jwt.claims', true);
  sub text := current_setting('request.jwt.claim.sub', true);
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select * into me from public.fx_profiles where id = uid;
  if not found then raise exception 'Finish setting up your account first'; end if;
  if me.status <> 'active' then raise exception 'This account has been switched off. Please contact FACERINNA.'; end if;
  -- an admin has already put this person in a category: there is nothing to ask for
  if me.role <> 'public' then return me; end if;
  if coalesce(p_ask, false) and note is null then raise exception 'Please tell us your role or department.'; end if;

  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  update public.fx_profiles
     set wants_staff = coalesce(p_ask, false),
         staff_note = case when coalesce(p_ask, false) then note else staff_note end
   where id = uid and role = 'public' and status = 'active'
  returning * into me;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(sub, ''), true);

  perform public.fx_log(case when me.wants_staff then 'member.staff_asked' else 'member.staff_unasked' end, me.id::text, null);
  return me;
end;
$$;
revoke execute on function public.fx_staff_request(boolean, text) from public, anon;
grant execute on function public.fx_staff_request(boolean, text) to authenticated;

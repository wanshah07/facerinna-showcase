-- The test reports and claims page, opened from the portal.
-- Staff and admins may always open it. Anyone else (a guest, booth crew) only when an admin has allowed it for
-- that person. Only an admin can give or take that away: a member cannot change it on their own profile.
alter table public.fx_profiles add column vault boolean not null default false;

create or replace function public.fx_protect_profile() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  new.id := old.id; new.created_at := old.created_at;
  if auth.uid() is not null and not public.fx_is_admin() then
    new.role := old.role; new.status := old.status; new.areas := old.areas; new.email := old.email;
    new.wants_staff := old.wants_staff; new.staff_note := old.staff_note; new.vault := old.vault;
    return new;
  end if;
  if new.role = 'public' then new.areas := '{}'; end if;
  if new.role <> 'public' then new.wants_staff := false; end if;
  if old.role = 'admin' and old.status = 'active' and (new.role <> 'admin' or new.status <> 'active')
     and not exists (select 1 from public.fx_profiles where role = 'admin' and status = 'active' and id <> old.id) then
    raise exception 'This is the only admin. Make someone else an admin first.';
  end if;
  if (old.role, old.status, old.areas, old.vault) is distinct from (new.role, new.status, new.areas, new.vault) then
    perform public.fx_log('member.access', new.id::text,
      jsonb_build_object('from', jsonb_build_object('role', old.role, 'status', old.status, 'areas', old.areas, 'vault', old.vault),
                         'to', jsonb_build_object('role', new.role, 'status', new.status, 'areas', new.areas, 'vault', new.vault)));
  end if;
  return new;
end;
$$;

-- Whether the person asking may open the test reports. The reports script asks this with the person's own
-- portal sign-in, so the answer is the portal's and cannot be argued with from the page.
create function public.fx_can_vault() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles p
                  where p.id = auth.uid() and p.status = 'active' and (p.role in ('admin', 'staff') or p.vault));
$$;
revoke execute on function public.fx_can_vault() from public, anon;
grant execute on function public.fx_can_vault() to authenticated;

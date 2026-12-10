-- Fixes from a security review.

-- 1. Two settings in fx_content are admin-only: where photographs go (uploads.drive_url, which receives every
--    member's sign-in token) and the Turnstile site key. Their guards checked a changed value, but a row could
--    be renamed onto one of those keys with an unchanged value, deleted, or made non-public, all without an
--    admin. Now: no content key can be renamed, those two cannot be deleted or hidden, and only an admin may
--    touch them at all.
create function public.fx_protect_content_keys() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.key is distinct from old.key then
    raise exception 'A content key cannot be renamed.';
  end if;
  if old.key in ('uploads.drive_url', 'auth.turnstile_site_key') then
    if tg_op = 'DELETE' then raise exception 'This setting cannot be removed. Empty it instead.'; end if;
    if new.is_public is distinct from old.is_public then raise exception 'This setting must stay readable by the log in page.'; end if;
    if new.value is distinct from old.value and auth.uid() is not null and not public.fx_is_admin() then
      raise exception 'Only an admin can change this setting.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger fx_protect_content_keys before update or delete on public.fx_content
  for each row execute function public.fx_protect_content_keys();
revoke execute on function public.fx_protect_content_keys() from public, anon, authenticated;

-- 2. Assignments: only people newly added (and a changed assigner) must be active staff. Before, every edit
--    re-checked everyone, so a project assigned to or by someone later deactivated could not be edited at all.
create or replace function public.fx_guard_assign() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare before uuid[] := case when tg_op = 'UPDATE' then coalesce(old.assignees, '{}') else '{}' end;
begin
  new.assignees := coalesce((select array_agg(distinct a) from unnest(new.assignees) a where a is not null), '{}');
  if exists (select 1 from unnest(new.assignees) a
              where not (a = any (before))
                and not exists (select 1 from public.fx_profiles p where p.id = a and p.role in ('admin', 'staff') and p.status = 'active')) then
    raise exception 'Work can only be assigned to FACERINNA staff or admins.';
  end if;
  if new.assigned_by is not null and (tg_op = 'INSERT' or new.assigned_by is distinct from old.assigned_by)
     and not exists (select 1 from public.fx_profiles p where p.id = new.assigned_by and p.role in ('admin', 'staff') and p.status = 'active') then
    raise exception 'The assigner must be FACERINNA staff or an admin.';
  end if;
  if cardinality(new.assignees) > 0 and new.assigned_by is null then new.assigned_by := auth.uid(); end if;
  if tg_op = 'UPDATE' and (old.assignees, old.assigned_by) is distinct from (new.assignees, new.assigned_by) then
    perform public.fx_log('work.assign', new.kind, jsonb_build_object('id', new.id, 'to', new.assignees, 'by', new.assigned_by));
  end if;
  return new;
end;
$$;

-- 3. Visitors read the live sections of the main page, but not who saved them or when.
revoke select on public.fx_site from anon;
grant select (key, live, data) on public.fx_site to anon;

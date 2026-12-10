-- Projects get an assigner (who gave the work) and assignees (who does it). Both must be active FACERINNA staff
-- or admins. Staff cannot read each other's profiles, so the names come from a short directory: id and name
-- only, and only to staff.
alter table public.fx_items
  add column assigned_by uuid references auth.users (id) on delete set null,
  add column assignees uuid[] not null default '{}' check (cardinality(assignees) <= 20);
create index fx_items_assignees_idx on public.fx_items using gin (assignees);

create function public.fx_staff_directory() returns table (id uuid, name text, role text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, coalesce(nullif(btrim(p.full_name), ''), split_part(p.email, '@', 1)), p.role
    from public.fx_profiles p
   where public.fx_is_staff() and p.role in ('admin', 'staff') and p.status = 'active'
   order by 2;
$$;
revoke execute on function public.fx_staff_directory() from public, anon;
grant execute on function public.fx_staff_directory() to authenticated;

create function public.fx_guard_assign() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.assignees := coalesce((select array_agg(distinct a) from unnest(new.assignees) a where a is not null), '{}');
  if exists (select 1 from unnest(new.assignees) a
              where not exists (select 1 from public.fx_profiles p where p.id = a and p.role in ('admin', 'staff') and p.status = 'active')) then
    raise exception 'Work can only be assigned to FACERINNA staff or admins.';
  end if;
  if new.assigned_by is not null and not exists (select 1 from public.fx_profiles p where p.id = new.assigned_by and p.role in ('admin', 'staff') and p.status = 'active') then
    raise exception 'The assigner must be FACERINNA staff or an admin.';
  end if;
  if cardinality(new.assignees) > 0 and new.assigned_by is null then new.assigned_by := auth.uid(); end if;
  if tg_op = 'UPDATE' and (old.assignees, old.assigned_by) is distinct from (new.assignees, new.assigned_by) then
    perform public.fx_log('work.assign', new.kind, jsonb_build_object('id', new.id, 'to', new.assignees, 'by', new.assigned_by));
  end if;
  return new;
end;
$$;
create trigger fx_guard_assign before insert or update on public.fx_items for each row execute function public.fx_guard_assign();
revoke execute on function public.fx_guard_assign() from public, anon, authenticated;

-- The product list: the FACERINNA products as the regulatory registry lists them.
-- Staff and admins may always read it. Anyone else only when an admin has allowed it for that person.
-- Only an admin adds, changes or removes a product. A product that came from the registry carries the key it
-- has there (source_key), so bringing the registry in again updates the same record and never doubles it.
alter table public.fx_profiles add column products boolean not null default false;
alter table public.fx_items add column source_key text check (source_key is null or length(source_key) between 1 and 200);
alter table public.fx_items add constraint fx_items_source_key unique (kind, source_key);

create or replace function public.fx_protect_profile() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  new.id := old.id; new.created_at := old.created_at;
  if auth.uid() is not null and not public.fx_is_admin() then
    new.role := old.role; new.status := old.status; new.areas := old.areas; new.email := old.email;
    new.wants_staff := old.wants_staff; new.staff_note := old.staff_note; new.vault := old.vault; new.products := old.products;
    return new;
  end if;
  if new.role = 'public' then new.areas := '{}'; end if;
  if new.role <> 'public' then new.wants_staff := false; end if;
  if old.role = 'admin' and old.status = 'active' and (new.role <> 'admin' or new.status <> 'active')
     and not exists (select 1 from public.fx_profiles where role = 'admin' and status = 'active' and id <> old.id) then
    raise exception 'This is the only admin. Make someone else an admin first.';
  end if;
  if (old.role, old.status, old.areas, old.vault, old.products) is distinct from (new.role, new.status, new.areas, new.vault, new.products) then
    perform public.fx_log('member.access', new.id::text,
      jsonb_build_object('from', jsonb_build_object('role', old.role, 'status', old.status, 'areas', old.areas, 'vault', old.vault, 'products', old.products),
                         'to', jsonb_build_object('role', new.role, 'status', new.status, 'areas', new.areas, 'vault', new.vault, 'products', new.products)));
  end if;
  return new;
end;
$$;

create function public.fx_can_products() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles p
                  where p.id = auth.uid() and p.status = 'active' and (p.role in ('admin', 'staff') or p.products));
$$;
revoke execute on function public.fx_can_products() from public, anon;
grant execute on function public.fx_can_products() to authenticated;

drop policy fx_items_read on public.fx_items;
create policy fx_items_read on public.fx_items for select to authenticated
  using (public.fx_is_staff() or (kind = 'product' and public.fx_can_products()));
drop policy fx_items_add on public.fx_items;
create policy fx_items_add on public.fx_items for insert to authenticated
  with check (public.fx_is_staff() and (kind <> 'product' or public.fx_is_admin()));
drop policy fx_items_edit on public.fx_items;
create policy fx_items_edit on public.fx_items for update to authenticated
  using (public.fx_is_staff() and (kind <> 'product' or public.fx_is_admin()))
  with check (public.fx_is_staff() and (kind <> 'product' or public.fx_is_admin()));
drop policy fx_items_remove on public.fx_items;
create policy fx_items_remove on public.fx_items for delete to authenticated
  using (public.fx_is_admin() or (kind <> 'product' and public.fx_is_staff() and created_by = auth.uid()));

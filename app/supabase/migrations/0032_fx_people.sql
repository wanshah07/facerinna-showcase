-- People who signed up at a FACERINNA booth or form: a contact list for follow-up, by kind.
-- Kept to what a follow-up needs: name, contact, organisation, designation, where and when they signed up, and
-- whether they asked to be contacted. Survey answers (skin type, concerns, health) are NOT kept here.
-- Staff read it; only an admin adds (by importing a list), changes or removes. Never public.
create table public.fx_people (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('Consultant Dermatologist', 'GP', 'Pharmacist', 'Other HCPs', 'Public')),
  name text not null check (length(btrim(name)) between 1 and 200),
  contact text not null default '' check (length(contact) <= 200),
  organisation text not null default '' check (length(organisation) <= 300),
  designation text not null default '' check (length(designation) <= 200),
  source text not null check (length(btrim(source)) between 1 and 200),
  met_on date,
  contact_ok boolean,                                   -- what they answered to "may we contact you", if asked
  source_key text not null unique check (length(source_key) between 8 and 200),   -- the same person from the same list is filed once
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index fx_people_kind_idx on public.fx_people (kind, name);
alter table public.fx_people enable row level security;
create policy fx_people_read on public.fx_people for select to authenticated using (public.fx_is_staff());
create policy fx_people_add on public.fx_people for insert to authenticated with check (public.fx_is_admin());
create policy fx_people_edit on public.fx_people for update to authenticated using (public.fx_is_admin()) with check (public.fx_is_admin());
create policy fx_people_remove on public.fx_people for delete to authenticated using (public.fx_is_admin());
revoke all on public.fx_people from anon;

create function public.fx_people_stamp() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.created_by := auth.uid(); new.created_at := now(); new.name := btrim(new.name);
  return new;
end;
$$;
create trigger fx_people_stamp before insert on public.fx_people for each row execute function public.fx_people_stamp();
revoke execute on function public.fx_people_stamp() from public, anon, authenticated;

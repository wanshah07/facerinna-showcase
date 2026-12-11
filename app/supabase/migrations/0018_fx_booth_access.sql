-- Booth access is given in the portal now (Members), not on the booth's own People list.
--
-- 1. A new category, "booth": booth crew. They log in to the portal like anyone else but see no workspace, no
--    admin and no main page editor: only the booth areas an admin ticks for them. They are not staff, so every
--    rule written for staff (fx_is_staff, fx_can) keeps refusing them.
-- 2. Three booth areas, which staff or booth crew can hold. The booth script reads them and opens only that:
--      booth_counter  scan gift codes at the counter, spin the wheel, read the staff guide
--      booth_games    games on or off, tournament, gift rules, stock on the wheel, gift claims
--      booth_media    QR codes and posters, documents to sign, visitors
alter table public.fx_profiles drop constraint if exists fx_profiles_role_check;
alter table public.fx_profiles add constraint fx_profiles_role_check check (role in ('admin', 'staff', 'booth', 'public'));
alter table public.fx_profiles drop constraint if exists fx_profiles_areas_check;
alter table public.fx_profiles add constraint fx_profiles_areas_check
  check (areas <@ array['case_studies', 'content', 'products', 'booth_counter', 'booth_games', 'booth_media']);
alter table public.fx_invites drop constraint if exists fx_invites_role_check;
alter table public.fx_invites add constraint fx_invites_role_check check (role in ('admin', 'staff', 'booth'));
alter table public.fx_invites drop constraint if exists fx_invites_areas_check;
alter table public.fx_invites add constraint fx_invites_areas_check
  check (areas <@ array['case_studies', 'content', 'products', 'booth_counter', 'booth_games', 'booth_media']);

-- Booth crew hold booth areas only, whatever is sent.
create or replace function public.fx_booth_areas() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.role = 'booth' then
    new.areas := coalesce(array(select a from unnest(new.areas) a where a like 'booth\_%' order by a), '{}');
  end if;
  return new;
end;
$$;
drop trigger if exists fx_booth_areas on public.fx_profiles;
create trigger fx_booth_areas before insert or update on public.fx_profiles
  for each row execute function public.fx_booth_areas();
drop trigger if exists fx_booth_areas on public.fx_invites;
create trigger fx_booth_areas before insert or update on public.fx_invites
  for each row execute function public.fx_booth_areas();

-- 3. The privacy page's "how long the data is kept" moves here from the booth controls, next to the
--    data controller's details it already reads. Public, like those.
insert into public.fx_content (key, value, is_public) values ('pdpa.retention', '""'::jsonb, true)
on conflict (key) do nothing;

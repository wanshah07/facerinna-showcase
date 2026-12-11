-- Avatars, who is online, and the welcome screen.

-- 1. A member's avatar: one of the built-in ones ("preset:7") or a picture they uploaded to the fx-avatars
--    bucket, in their own folder. Nothing else can be stored here.
alter table public.fx_profiles add column avatar text
  check (avatar is null or avatar ~ '^preset:[0-9]{1,2}$'
         or avatar ~ '^https://hjnqcunyjfnpnunkiacw\.supabase\.co/storage/v1/object/public/fx-avatars/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$');

-- an uploaded picture must sit in the member's own folder; a built-in one chosen at sign up is taken from
-- the sign-up details when the profile is made
create function public.fx_guard_avatar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare pick text;
begin
  if tg_op = 'INSERT' and new.avatar is null then
    select u.raw_user_meta_data ->> 'avatar' into pick from auth.users u where u.id = new.id;
    if pick ~ '^preset:[0-9]{1,2}$' then new.avatar := pick; end if;
  end if;
  if new.avatar like 'https://%' and split_part(new.avatar, '/fx-avatars/', 2) not like new.id::text || '/%' then
    raise exception 'That picture is not in your own folder.';
  end if;
  return new;
end;
$$;
create trigger fx_guard_avatar before insert or update on public.fx_profiles for each row execute function public.fx_guard_avatar();
revoke execute on function public.fx_guard_avatar() from public, anon, authenticated;

-- Avatars are shown to colleagues, so the bucket is public; pictures only, 1 MB, and each member writes only
-- inside the folder named after their own id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-avatars', 'fx-avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy fx_avatar_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fx-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy fx_avatar_list on storage.objects for select to authenticated
  using (bucket_id = 'fx-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy fx_avatar_remove on storage.objects for delete to authenticated
  using (bucket_id = 'fx-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- 2. The staff directory carries the avatar, for faces on projects and the "online now" row.
drop function public.fx_staff_directory();
create function public.fx_staff_directory() returns table (id uuid, name text, role text, avatar text)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, coalesce(nullif(btrim(p.full_name), ''), split_part(p.email, '@', 1)), p.role, p.avatar
    from public.fx_profiles p
   where public.fx_is_staff() and p.role in ('admin', 'staff') and p.status = 'active'
   order by 2;
$$;
revoke execute on function public.fx_staff_directory() from public, anon;
grant execute on function public.fx_staff_directory() to authenticated;

-- 3. Who is online: staff announce themselves on one private realtime channel. Only active staff and admins
--    may join it, so a visitor or a guest can neither see who is online nor pose as someone.
create policy fx_online_read on realtime.messages for select to authenticated
  using (realtime.topic() = 'fx-online' and public.fx_is_staff());
create policy fx_online_write on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'fx-online' and public.fx_is_staff());

-- 4. The welcome screen shown once after log in: one wording for staff, one for guests, set under Content.
insert into public.fx_content (key, value, is_public) values
  ('welcome.screen', '{"on":true,
     "staff":{"line1":"Welcome, Facerinarian.","line2":"Science in every detail.","body":"Your projects, events, training and brand activation are ready."},
     "guest":{"line1":"Welcome to FACERINNA.","line2":"Dermatology meets skincare.","body":"Your case study and your tickets are in one place."}}'::jsonb, true)
on conflict (key) do nothing;

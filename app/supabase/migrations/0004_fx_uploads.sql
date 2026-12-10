-- A case study subject adds photographs and results to their own ticket; staff with the Case studies
-- area see them. The files live in a PRIVATE storage bucket of this project: nothing in it has a public
-- address, and every read goes through the rules below.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-case', 'fx-case', false, 6291456, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table public.fx_uploads (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('before', 'progress', 'after', 'result')),
  path text unique,                       -- null for a written result with no file
  caption text not null default '' check (length(caption) <= 300),
  note text not null default '' check (length(note) <= 2000),
  created_at timestamptz not null default now(),
  check (path is not null or length(btrim(note)) > 0)
);
create index fx_uploads_enrolment_idx on public.fx_uploads (enrolment_id, created_at);

-- Is this enrolment the caller's own, and still one they may add to?
create function public.fx_my_open_enrolment(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_enrolments e
                  where e.id = p_enrolment and e.user_id = auth.uid() and e.status not in ('withdrawn', 'declined'));
$$;
create function public.fx_my_enrolment(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_enrolments e where e.id = p_enrolment and e.user_id = auth.uid());
$$;
revoke execute on function public.fx_my_open_enrolment(uuid), public.fx_my_enrolment(uuid) from public, anon;
grant execute on function public.fx_my_open_enrolment(uuid), public.fx_my_enrolment(uuid) to authenticated;

create function public.fx_guard_upload() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.user_id := auth.uid(); new.created_at := now();
  if new.path is not null and split_part(new.path, '/', 1) <> new.enrolment_id::text then
    raise exception 'That file does not belong to this ticket.';
  end if;
  if (select count(*) from public.fx_uploads u where u.enrolment_id = new.enrolment_id) >= 60 then
    raise exception 'This ticket already holds 60 entries. Remove one before adding another.';
  end if;
  perform public.fx_log('upload.add', (select ticket from public.fx_enrolments where id = new.enrolment_id), jsonb_build_object('kind', new.kind));
  return new;
end;
$$;
create trigger fx_guard_upload before insert on public.fx_uploads for each row execute function public.fx_guard_upload();
revoke execute on function public.fx_guard_upload() from public, anon, authenticated;

alter table public.fx_uploads enable row level security;
create policy fx_uploads_read on public.fx_uploads for select to authenticated
  using (public.fx_my_enrolment(enrolment_id) or public.fx_can('case_studies'));
create policy fx_uploads_add on public.fx_uploads for insert to authenticated
  with check (public.fx_my_open_enrolment(enrolment_id));
create policy fx_uploads_remove on public.fx_uploads for delete to authenticated
  using (user_id = auth.uid() and public.fx_my_open_enrolment(enrolment_id));
revoke all on public.fx_uploads from anon, authenticated;
grant select, insert, delete on public.fx_uploads to authenticated;

-- The files themselves. The first folder of a file's path is the ticket (enrolment) it belongs to.
create policy fx_case_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fx-case' and public.fx_my_open_enrolment(((storage.foldername(name))[1])::uuid));
create policy fx_case_read on storage.objects for select to authenticated
  using (bucket_id = 'fx-case' and (public.fx_my_enrolment(((storage.foldername(name))[1])::uuid) or public.fx_can('case_studies')));
create policy fx_case_remove on storage.objects for delete to authenticated
  using (bucket_id = 'fx-case' and public.fx_my_open_enrolment(((storage.foldername(name))[1])::uuid));

-- The notice named Google Drive as where photographs are kept. They are kept in this project's private
-- storage, so the notice says so. Nobody has signed the earlier wording.
update public.fx_content set value = to_jsonb(replace(value #>> '{}',
  'the service providers we use to store records (Supabase) and photographs (Google Drive), which may store it',
  'the service provider we use to store records and photographs (Supabase), which may store it'))
 where key = 'pdpa.notice_en';
update public.fx_content set value = to_jsonb(replace(value #>> '{}',
  'penyedia perkhidmatan yang kami gunakan untuk menyimpan rekod (Supabase) dan gambar (Google Drive), yang mungkin menyimpannya',
  'penyedia perkhidmatan yang kami gunakan untuk menyimpan rekod dan gambar (Supabase), yang mungkin menyimpannya'))
 where key = 'pdpa.notice_ms';
update public.fx_content set value = to_jsonb('2026-12-10b'::text) where key = 'pdpa.version' and (value #>> '{}') = '2026-12-10';

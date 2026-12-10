-- The staff workspace: projects, events, training and slides, brand activation, products. One table holds
-- them all (they are the same thing: a titled record with a status, dates, a person in charge, links and a
-- discussion), told apart by "kind". Every active staff member and admin can read, add and edit; the public
-- and anyone signed out can see none of it.

create table public.fx_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('project', 'event', 'training', 'activation', 'product')),
  title text not null check (length(btrim(title)) between 1 and 300),
  category text not null default '' check (length(category) <= 120),
  status text not null default '' check (length(status) <= 60),
  starts_on date,
  ends_on date,                                   -- for a project: the due date
  when_note text not null default '' check (length(when_note) <= 200),   -- "TBC", "9am to 4pm"
  place text not null default '' check (length(place) <= 300),
  owner_name text not null default '' check (length(owner_name) <= 200),
  summary text not null default '' check (length(summary) <= 8000),
  links jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and length(links::text) <= 8000),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index fx_items_kind_idx on public.fx_items (kind, starts_on);

create table public.fx_item_posts (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.fx_items (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  author text not null default '',
  body text not null default '' check (length(body) <= 4000),
  file_path text unique,
  file_name text not null default '' check (length(file_name) <= 200),
  created_at timestamptz not null default now(),
  check (length(btrim(body)) > 0 or file_path is not null)
);
create index fx_item_posts_item_idx on public.fx_item_posts (item_id, created_at);

create function public.fx_guard_item() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare l jsonb;
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid(); new.created_at := now();
  else
    new.id := old.id; new.kind := old.kind; new.created_by := old.created_by; new.created_at := old.created_at;
  end if;
  new.updated_by := auth.uid(); new.updated_at := now(); new.title := btrim(new.title);
  -- a link is a label and an https address, nothing else: no javascript:, no data:
  for l in select * from jsonb_array_elements(new.links) loop
    if jsonb_typeof(l) <> 'object' or coalesce(l ->> 'url', '') !~ '^https://[^\s<>"'']{3,1000}$' or length(coalesce(l ->> 'label', '')) > 200 then
      raise exception 'A link must be an https address.';
    end if;
  end loop;
  if jsonb_array_length(new.links) > 30 then raise exception 'At most 30 links on one record.'; end if;
  if tg_op = 'INSERT' then perform public.fx_log('work.add', new.kind, jsonb_build_object('id', new.id)); end if;
  return new;
end;
$$;
create trigger fx_guard_item before insert or update on public.fx_items for each row execute function public.fx_guard_item();

create function public.fx_log_item_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin perform public.fx_log('work.remove', old.kind, jsonb_build_object('id', old.id)); return old; end;
$$;
create trigger fx_log_item_gone before delete on public.fx_items for each row execute function public.fx_log_item_gone();

create function public.fx_guard_post() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.user_id := auth.uid(); new.created_at := now();
  new.author := coalesce((select nullif(btrim(full_name), '') from public.fx_profiles where id = auth.uid()), 'Staff');
  if new.file_path is not null and split_part(new.file_path, '/', 1) <> new.item_id::text then
    raise exception 'That file does not belong to this record.';
  end if;
  return new;
end;
$$;
create trigger fx_guard_post before insert on public.fx_item_posts for each row execute function public.fx_guard_post();
revoke execute on function public.fx_guard_item(), public.fx_log_item_gone(), public.fx_guard_post() from public, anon, authenticated;

alter table public.fx_items enable row level security;
alter table public.fx_item_posts enable row level security;
create policy fx_items_read on public.fx_items for select to authenticated using (public.fx_is_staff());
create policy fx_items_add on public.fx_items for insert to authenticated with check (public.fx_is_staff());
create policy fx_items_edit on public.fx_items for update to authenticated using (public.fx_is_staff()) with check (public.fx_is_staff());
-- removing is for whoever added it, or an admin
create policy fx_items_remove on public.fx_items for delete to authenticated
  using (public.fx_is_admin() or (public.fx_is_staff() and created_by = auth.uid()));
create policy fx_posts_read on public.fx_item_posts for select to authenticated using (public.fx_is_staff());
create policy fx_posts_add on public.fx_item_posts for insert to authenticated with check (public.fx_is_staff());
create policy fx_posts_remove on public.fx_item_posts for delete to authenticated
  using (public.fx_is_admin() or (public.fx_is_staff() and user_id = auth.uid()));
revoke all on public.fx_items, public.fx_item_posts from anon, authenticated;
grant select, insert, update, delete on public.fx_items to authenticated;
grant select, insert, delete on public.fx_item_posts to authenticated;

-- Attachments: a private bucket, staff only. The first folder of a file's path is the record it belongs to.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-work', 'fx-work', false, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy fx_work_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fx-work' and public.fx_is_staff() and exists (select 1 from public.fx_items i where i.id::text = (storage.foldername(name))[1]));
create policy fx_work_read on storage.objects for select to authenticated using (bucket_id = 'fx-work' and public.fx_is_staff());
create policy fx_work_remove on storage.objects for delete to authenticated
  using (bucket_id = 'fx-work' and (public.fx_is_admin() or (public.fx_is_staff() and owner = auth.uid())));

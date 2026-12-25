-- What a new, empty Supabase project has before our migrations run, as far as they need it: the roles, auth, storage and realtime. For the
-- restore rehearsal (tools/restore-rehearsal.mjs) on a plain Postgres, never for a real project. auth.users and auth.identities have the
-- columns the live project had in December 2026.
do $x$ declare r text; begin foreach r in array array['anon','authenticated','service_role','supabase_auth_admin','authenticator','supabase_admin'] loop if not exists (select 1 from pg_roles where rolname=r) then execute 'create role '||r||' nologin'; end if; end loop; end $x$; alter role service_role bypassrls;
create schema auth; create schema storage; create schema extensions; create extension if not exists pgcrypto with schema extensions;
grant usage on schema auth, storage, extensions, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role; alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create table auth.users (instance_id uuid, id uuid primary key, aud varchar(255), role varchar(255), email varchar(255), encrypted_password varchar(255), email_confirmed_at timestamptz, invited_at timestamptz,
  confirmation_token varchar(255), confirmation_sent_at timestamptz, recovery_token varchar(255), recovery_sent_at timestamptz, email_change_token_new varchar(255), email_change varchar(255), email_change_sent_at timestamptz,
  last_sign_in_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, is_super_admin boolean, created_at timestamptz, updated_at timestamptz, phone text unique default null, phone_confirmed_at timestamptz,
  phone_change text default '', phone_change_token varchar(255) default '', phone_change_sent_at timestamptz, confirmed_at timestamptz generated always as (least(email_confirmed_at, phone_confirmed_at)) stored,
  email_change_token_current varchar(255) default '', email_change_confirm_status smallint default 0, banned_until timestamptz, reauthentication_token varchar(255) default '', reauthentication_sent_at timestamptz,
  is_sso_user boolean not null default false, deleted_at timestamptz, is_anonymous boolean not null default false);
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users (id) on delete cascade, status text, factor_type text, created_at timestamptz default now());
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), aal text); create table auth.identities (provider_id text not null, user_id uuid not null references auth.users (id) on delete cascade, identity_data jsonb not null, provider text not null, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz, email text generated always as (lower(identity_data ->> 'email')) stored, id uuid primary key default gen_random_uuid(), unique (provider_id, provider));
create function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
create function auth.uid() returns uuid language sql stable as $f$ select (auth.jwt() ->> 'sub')::uuid $f$;
create function auth.role() returns text language sql stable as $f$ select auth.jwt() ->> 'role' $f$; create function auth.email() returns text language sql stable as $f$ select auth.jwt() ->> 'email' $f$;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now(), last_accessed_at timestamptz);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $f$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $f$;
create function storage.filename(name text) returns text language sql immutable as $f$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $f$;
create function storage.extension(name text) returns text language sql immutable as $f$ select split_part(name, '.', 2) $f$;
grant all on all tables in schema storage to anon, authenticated, service_role;
create schema realtime; grant usage on schema realtime to anon, authenticated, service_role; create table realtime.messages (id uuid default gen_random_uuid(), topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now()); alter table realtime.messages enable row level security; create function realtime.topic() returns text language sql stable as $f$ select ''::text $f$;
create publication supabase_realtime;
alter table auth.mfa_factors add column if not exists updated_at timestamptz default now();

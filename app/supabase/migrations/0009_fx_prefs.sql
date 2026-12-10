-- A person's appearance choices (colour theme, light or dark, glass, background picture key, font), kept on
-- their profile so the portal looks the same on their next device. Their own picture is never stored here:
-- it stays in the browser they chose it in.
alter table public.fx_profiles add column prefs jsonb not null default '{}'
  check (jsonb_typeof(prefs) = 'object' and length(prefs::text) <= 600);

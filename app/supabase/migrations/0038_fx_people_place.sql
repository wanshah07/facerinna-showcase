-- The People directory keeps an address and a state for each person, as the listing it replaces did.
-- The directory is filled from an uploaded spreadsheet now (a template, or a listing kept elsewhere); the
-- brand activation workbook is no longer read for it. Who may read, add, change and remove people is unchanged:
-- staff read, only an admin writes.
alter table public.fx_people
  add column address text not null default '' check (length(address) <= 500),
  add column state text not null default '' check (length(state) <= 80);

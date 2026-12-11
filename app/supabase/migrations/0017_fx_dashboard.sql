-- The overview dashboard: which widgets staff see. Admins switch them on and off from the Overview page.
-- Read by staff only (not public); written through the same rule as the rest of Content.
insert into public.fx_content (key, value, is_public) values
  ('dashboard.widgets', '{"attention":true,"work":true,"chart":true,"active":true,"people":true,"studies":true,"activity":true,"booth":true}'::jsonb, false)
on conflict (key) do nothing;

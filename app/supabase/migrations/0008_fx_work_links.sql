-- The link check in 0007 asked the pattern to count to 1000, which this database's patterns cannot do
-- (the limit is 255), so saving any link failed. The length is checked separately instead.
create or replace function public.fx_guard_item() returns trigger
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
    if jsonb_typeof(l) <> 'object' or coalesce(l ->> 'url', '') !~ '^https://[^\s<>"'']+$' or length(l ->> 'url') > 1000 or length(coalesce(l ->> 'label', '')) > 200 then
      raise exception 'A link must be an https address.';
    end if;
  end loop;
  if jsonb_array_length(new.links) > 30 then raise exception 'At most 30 links on one record.'; end if;
  if tg_op = 'INSERT' then perform public.fx_log('work.add', new.kind, jsonb_build_object('id', new.id)); end if;
  return new;
end;
$$;

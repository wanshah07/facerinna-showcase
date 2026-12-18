-- The two optional consents (testimonial; social media and photo shooting) now name the company in full where
-- FACERINNA is first mentioned. Only wording that still opens as it was written in 0034 is changed: wording an
-- admin has since rewritten under Content is left alone. The version moves on because the wording changed.
update public.fx_content
   set value = to_jsonb(replace(value #>> '{}', 'If you agree, FACERINNA may',
                 'If you agree, FACERINNA (MY VIRTUE RINNA SDN. BHD. 1582683K / 202401036836) may'))
 where key in ('consent.testimonial_en', 'consent.media_en') and (value #>> '{}') like 'If you agree, FACERINNA may%';
update public.fx_content
   set value = to_jsonb(replace(value #>> '{}', 'Jika anda bersetuju, FACERINNA boleh',
                 'Jika anda bersetuju, FACERINNA (MY VIRTUE RINNA SDN. BHD. 1582683K / 202401036836) boleh'))
 where key in ('consent.testimonial_ms', 'consent.media_ms') and (value #>> '{}') like 'Jika anda bersetuju, FACERINNA boleh%';
update public.fx_content set value = to_jsonb('2026-12-18b'::text)
 where key in ('consent.testimonial_version', 'consent.media_version') and (value #>> '{}') = '2026-12-18';

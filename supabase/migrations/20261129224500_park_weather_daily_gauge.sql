-- Calendar-day admission for gauge ingestion. Forecast uses an hourly admission window.
create or replace function public.park_weather_claim(p_source text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  update park_weather.cycles set token=gen_random_uuid(), expires=now()+interval '2 minutes',
    next_at=case when p_source='station' then ((now() at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo' else date_trunc('hour',now())+interval '1 hour' end, attempts=attempts+1
    where source=p_source and next_at<=now() and (expires is null or expires<=now())
    returning jsonb_build_object('token',token,'modified',modified) into result;
  if result is null then update park_weather.cycles set hits=hits+1 where source=p_source; end if;
  return result;
end $$;

-- Verified hourly precipitation (mm) from the official INMET 2026 archive.
-- Each array starts at 00 UTC and contains interval-ending observations; null indicates missing.
insert into park_weather.rain(ended_at,mm)
select (d::timestamp at time zone 'UTC') + (h-1)*interval '1 hour', v::numeric
from (values
('2026-08-04'::date, '[null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,0]'::jsonb),
('2026-08-05'::date, '[0,0,0,0,0,0.2,0.4,1.8,3.6,2.6,null,null,null,null,null,null,0,0,null,null,null,null,null,0]'::jsonb),
('2026-08-06'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,0.6,null,null,null,0,null,null,null,null,null,null,0]'::jsonb),
('2026-08-07'::date, '[9.1,5.1,9.3,0,0,0,0,0,0,null,null,null,0,null,0,0,null,0,null,null,null,null,null,null]'::jsonb),
('2026-08-08'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,0,null,null,null]'::jsonb),
('2026-08-09'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,0,null,null,null,null,null,null]'::jsonb),
('2026-08-10'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,0,null,null,null,null,0,0]'::jsonb),
('2026-08-11'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,null,2.2,4]'::jsonb),
('2026-08-12'::date, '[1.8,1.4,1.6,2.8,0.2,0,0,0.2,0.6,null,null,null,null,0,null,0,null,0,null,null,null,null,0,0]'::jsonb),
('2026-08-13'::date, '[0,0,0,0,0,0.6,0,0.2,0.6,null,0,null,null,null,null,null,null,0.2,null,null,null,null,0,0]'::jsonb),
('2026-08-14'::date, '[0,0,0,0,0,0,0,0,0,0,null,null,null,null,null,0,null,null,null,null,null,null,0,0.6]'::jsonb),
('2026-08-15'::date, '[0,0,0,0,0,0,0,0,0,0,null,null,null,null,null,0,null,null,null,null,null,null,0,0]'::jsonb),
('2026-08-16'::date, '[0,0,0,0,0,0,0,0,0,0,null,null,null,null,null,0,null,null,null,null,null,null,0,0]'::jsonb),
('2026-08-17'::date, '[0,0,0,0,0,0,0,0,0,0,null,null,null,null,0,null,null,null,null,null,null,null,null,0]'::jsonb),
('2026-08-18'::date, '[null,0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,null,0,0]'::jsonb),
('2026-08-19'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,0,0,0,null,null,null,null,null,null,0,0]'::jsonb),
('2026-08-20'::date, '[0,0,0,0,0,0.4,0.6,0,1.8,null,null,null,null,null,0,0,null,null,0,null,null,null,0,0]'::jsonb),
('2026-08-21'::date, '[0,0,0,0,0,0.4,0.2,0.2,null,null,null,0,null,null,null,0,0,null,null,null,null,null,0,0]'::jsonb),
('2026-08-22'::date, '[0,0,0,0,0,0,0,0,null,null,null,0,0,0,0,null,0,null,null,0,null,null,0,0]'::jsonb),
('2026-08-23'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,0,null,null,null,0,null,null,null,null,0,0]'::jsonb),
('2026-08-24'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,null,0,0,0,null,null,null,null,null,null,0]'::jsonb),
('2026-08-25'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,0,null,null,null,null,null,0,null]'::jsonb),
('2026-08-26'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,null,null,0,null]'::jsonb),
('2026-08-27'::date, '[0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-08-28'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,0,null,null,null,null,null,0,0,0]'::jsonb),
('2026-08-29'::date, '[0,0,0,0,0,0,0,5.9,0,null,null,null,21,11.9,null,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-08-30'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,0,0,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-08-31'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,2.8,null,null,null,0,0,0]'::jsonb),
('2026-09-01'::date, '[0,0,0,0,null,0,0,0,0,null,null,null,null,0,0,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-09-02'::date, '[0,0,0,0,0,0,0,0,0,null,null,null,null,0,0,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-09-03'::date, '[0,0,0,0,0,0,0,0,0,null,0,null,null,0,0,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-09-04'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,0,null,0,null,0,null,null,null,0,0,0]'::jsonb),
('2026-09-05'::date, '[0,0,0,0,0,0,0,null,null,null,0,null,null,null,null,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-09-06'::date, '[0,0,0,0,0,0,0,0,null,null,0,0,null,null,null,0,null,null,null,null,null,0,0,0]'::jsonb),
('2026-09-07'::date, '[0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,0,null,null,null,null,null,null,0,0]'::jsonb),
('2026-09-08'::date, '[0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,0,0]'::jsonb),
('2026-09-09'::date, '[0,0,0,0,0,0,0,null,null,null,null,0,null,null,null,0,null,null,null,null,null,null,null,0]'::jsonb),
('2026-09-10'::date, '[0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,null,null,0,0,0]'::jsonb),
('2026-09-11'::date, '[0.6,0.2,0,0,0,4.4,0.2,null,null,null,null,null,null,null,3.6,2.8,null,null,null,null,0,0,0,0]'::jsonb),
('2026-09-12'::date, '[0,0,0,0,0,0,0,null,null,null,null,0,null,null,null,0,0,null,null,null,0,0,0,0]'::jsonb),
('2026-09-13'::date, '[0,0,0,0,0,0,0,0,null,null,null,0,null,null,null,null,0,null,null,null,0,0,0,0]'::jsonb),
('2026-09-14'::date, '[0,0,null,null,0,0,0,0,null,null,null,null,null,0,0,null,null,null,null,null,0,0,0,null]'::jsonb),
('2026-09-15'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,0,0,0,0]'::jsonb),
('2026-09-16'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null,null,null,0,0,0,0]'::jsonb),
('2026-09-17'::date, '[0,0,0,0,0,0,0,0,null,null,null,null,null,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-18'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-19'::date, '[0,0,0.4,0.2,0.2,0.2,0,0,0,2.2,1.8,2.6,1.6,2.2,3.2,0.2,2.4,0.8,0.2,0.8,1.6,2.8,6.7,6.1]'::jsonb),
('2026-09-20'::date, '[2.2,1.8,1.4,0,0,0,0,0,0.2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-21'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0.2,0,0,0,0,0]'::jsonb),
('2026-09-22'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-23'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-24'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-25'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-26'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-27'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-28'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.2,0,0,0,0,0,0,0,0]'::jsonb),
('2026-09-29'::date, '[0,0,0,0,0,0,0,0,0,0,1,6.9,3.4,1,0,0.6,0.6,0,0,0,0,0,0,0]'::jsonb),
('2026-09-30'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-01'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-02'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-03'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,16.6,5.9]'::jsonb),
('2026-10-04'::date, '[6.7,6.9,5.7,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-05'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.2,0,0,0,1.8,0.2,0]'::jsonb),
('2026-10-06'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.4,0.2,0,0]'::jsonb),
('2026-10-07'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-08'::date, '[0,0,0,0,0,0,0,0,0,0,0,2,1.6,13.9,8.7,4.4,4,1.6,0.6,0,2.2,3.4,0.6,3.8]'::jsonb),
('2026-10-09'::date, '[0.4,0,0,0,1.8,0.4,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-10'::date, '[0,0,0,0,0,0,0,0,0,1,8.5,2.8,0.2,2.4,1.6,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-11'::date, '[0,0,0,0,0,0,0,0,0.4,0,0,0,0,0,0,0,0,0,0,0.2,0,0,0,0]'::jsonb),
('2026-10-12'::date, '[0,0.4,1,0,0,0.2,0,0,0,0,0,0.6,0,0.2,5.9,1.6,3,3.4,2,3.6,4.2,2.6,0.6,0.6]'::jsonb),
('2026-10-13'::date, '[0.4,0.2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0]'::jsonb),
('2026-10-14'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-15'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-16'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0.2,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-17'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-18'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-19'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,null,null,null,null,null,null,null,null,null,null]'::jsonb),
('2026-10-22'::date, '[null,null,null,null,null,null,null,null,null,null,null,0,0,0,0,0,0.6,0.8,0.4,0.2,0.2,2.4,1.8,0.6]'::jsonb),
('2026-10-23'::date, '[2,0,0,0.8,0,0.2,0.2,0.2,0.2,0,0,0.2,0.2,1.6,0.8,0.6,0.4,0.2,0,2.4,0,0,0,0]'::jsonb),
('2026-10-24'::date, '[0.8,0,0.2,0,0,0,0.2,5.5,0.6,13.9,13.5,8.9,7.9,2,0.2,0.8,0,0.8,0.2,0,0,0,0.2,0]'::jsonb),
('2026-10-25'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-26'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-27'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-28'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-29'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-30'::date, '[0.6,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb),
('2026-10-31'::date, '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb)
) station(d,amounts)
cross join lateral jsonb_array_elements_text(amounts) with ordinality as reading(v,h)
where v is not null and d>=current_date-366
on conflict(ended_at) do nothing;

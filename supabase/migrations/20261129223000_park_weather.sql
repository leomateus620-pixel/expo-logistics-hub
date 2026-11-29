-- Internal hourly weather. All readers pass the existing fixed-project capability check.
create schema if not exists park_weather;
revoke all on schema park_weather from public, anon, authenticated;
create table park_weather.runs (
  captured_at timestamptz primary key, source_time timestamptz not null unique, payload jsonb not null
);
create table park_weather.rain (
  ended_at timestamptz primary key, mm numeric check(mm between 0 and 2000)
);
create table park_weather.cycles (
  source text primary key check(source in ('forecast','station')),
  token uuid, expires timestamptz, next_at timestamptz not null default '-infinity',
  modified text, attempts bigint not null default 0, hits bigint not null default 0,
  failures bigint not null default 0, status text, last_source_time timestamptz
);
insert into park_weather.cycles(source) values ('forecast'),('station');

create function public.park_weather_claim(p_source text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  update park_weather.cycles set token=gen_random_uuid(), expires=now()+interval '2 minutes',
    next_at=now()+interval '60 minutes', attempts=attempts+1
    where source=p_source and next_at<=now() and (expires is null or expires<=now())
    returning jsonb_build_object('token',token,'modified',modified) into result;
  if result is null then update park_weather.cycles set hits=hits+1 where source=p_source; end if;
  return result;
end $$;
create function public.park_weather_finish(p_source text,p_token uuid,p_status text,p_next timestamptz,
  p_modified text,p_source_time timestamptz,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_status not in ('ok','unchanged','rate_limit','timeout','invalid','unavailable') then raise exception 'invalid status'; end if;
  perform 1 from park_weather.cycles where source=p_source and token=p_token and expires>now() for update;
  if not found then raise exception 'expired lease'; end if;
  if p_status='ok' and p_source='forecast' and p_source_time >= coalesce((select max(source_time) from park_weather.runs),'-infinity') then
    insert into park_weather.runs values ((p_payload->>'capturedAt')::timestamptz,p_source_time,p_payload)
      on conflict(source_time) do nothing;
  elsif p_status='ok' and p_source='station' then
    insert into park_weather.rain select "endedAt",mm from jsonb_to_recordset(p_payload) as r("endedAt" timestamptz,mm numeric)
      on conflict(ended_at) do update set mm=coalesce(excluded.mm,park_weather.rain.mm);
  end if;
  update park_weather.cycles set token=null, expires=null,next_at=greatest(next_at,p_next),
    modified=case when p_status='ok' then p_modified else modified end,
    failures=failures+case when p_status in ('ok','unchanged') then 0 else 1 end,status=p_status,
    last_source_time=greatest(last_source_time,p_source_time) where source=p_source;
  delete from park_weather.runs where captured_at<now()-interval '8 days';
  delete from park_weather.rain where ended_at<now()-interval '366 days';
end $$;
create function public.park_weather_read(p_view text default 'current',p_at timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; cutoff timestamptz;
begin
  if auth.uid() is null or not exists(select 1 from public.map_viewable_project_ids() id where id='0538d132-34dd-4347-a33c-526edac7339c'::uuid)
    then raise exception 'map.view required' using errcode='42501'; end if;
  case p_view
  when 'current' then
    select payload into result from park_weather.runs where source_time>now()-interval '24 hours'
    and captured_at>now()-interval '8 hours' order by source_time desc limit 1;
  when 'history' then
    select coalesce(jsonb_agg(captured_at order by captured_at desc),'[]') into result
    from park_weather.runs where captured_at>=now()-interval '7 days';
  when 'run' then
    select payload into result from park_weather.runs where captured_at=p_at and captured_at>=now()-interval '7 days';
  when 'rain' then
    if p_at is not null and (p_at>now() or p_at<now()-interval '366 days') then raise exception 'outside coverage'; end if;
    cutoff=coalesce(p_at,(select max(ended_at) from park_weather.rain where mm is not null and ended_at<=now()),now());
    select jsonb_build_object('through',cutoff,'rows',coalesce(jsonb_agg(jsonb_build_object('endedAt',ended_at,'mm',mm) order by ended_at),'[]'))
      into result from park_weather.rain where ended_at<=cutoff and ended_at>cutoff-interval '8 days' and ended_at>now()-interval '366 days';
  else raise exception 'unknown view';
  end case;
  return result;
end $$;
revoke all on function public.park_weather_claim(text),public.park_weather_finish(text,uuid,text,timestamptz,text,timestamptz,jsonb),public.park_weather_read(text,timestamptz) from public,anon,authenticated;
grant execute on function public.park_weather_claim(text),public.park_weather_finish(text,uuid,text,timestamptz,text,timestamptz,jsonb) to service_role;
grant execute on function public.park_weather_read(text,timestamptz) to authenticated;

-- Disabled until explicitly enabled in Vault after deployment.
create function park_weather.dispatch() returns void language plpgsql security definer set search_path='' as $$
declare worker_token text;
begin
  if not exists(select 1 from vault.decrypted_secrets where name='park_weather_enabled' and decrypted_secret='true') then return; end if;
  select decrypted_secret into worker_token from vault.decrypted_secrets where name='park_weather_worker_token';
  if nullif(worker_token,'') is null then return; end if;
  perform net.http_post(url:='https://btfaumhroqtqzxomqorx.supabase.co/functions/v1/park-weather-worker',
    headers:=jsonb_build_object('x-park-weather-token',worker_token,'Content-Type','application/json'),body:='{}',timeout_milliseconds:=45000);
end $$;
revoke all on function park_weather.dispatch() from public,anon,authenticated;
select cron.schedule('park-weather-hourly','17 * * * *','select park_weather.dispatch()');

-- INMET A810, hourly gauge readings in mm, UTC interval end. Source and provenance in docs/validation/park-weather.
insert into park_weather.rain(ended_at,mm) values
('2026-10-23 00:00+00',2),
('2026-10-23 01:00+00',0),
('2026-10-23 02:00+00',0),
('2026-10-23 03:00+00',.8),
('2026-10-23 04:00+00',0),
('2026-10-23 05:00+00',.2),
('2026-10-23 06:00+00',.2),
('2026-10-23 07:00+00',.2),
('2026-10-23 08:00+00',.2),
('2026-10-23 09:00+00',0),
('2026-10-23 10:00+00',0),
('2026-10-23 11:00+00',.2),
('2026-10-23 12:00+00',.2),
('2026-10-23 13:00+00',1.6),
('2026-10-23 14:00+00',.8),
('2026-10-23 15:00+00',.6),
('2026-10-23 16:00+00',.4),
('2026-10-23 17:00+00',.2),
('2026-10-23 18:00+00',0),
('2026-10-23 19:00+00',2.4),
('2026-10-23 20:00+00',0),
('2026-10-23 21:00+00',0),
('2026-10-23 22:00+00',0),
('2026-10-23 23:00+00',0),
('2026-10-24 00:00+00',.8),
('2026-10-24 01:00+00',0),
('2026-10-24 02:00+00',.2),
('2026-10-24 03:00+00',0),
('2026-10-24 04:00+00',0),
('2026-10-24 05:00+00',0),
('2026-10-24 06:00+00',.2),
('2026-10-24 07:00+00',5.5),
('2026-10-24 08:00+00',.6),
('2026-10-24 09:00+00',13.9),
('2026-10-24 10:00+00',13.5),
('2026-10-24 11:00+00',8.9),
('2026-10-24 12:00+00',7.9),
('2026-10-24 13:00+00',2),
('2026-10-24 14:00+00',.2),
('2026-10-24 15:00+00',.8),
('2026-10-24 16:00+00',0),
('2026-10-24 17:00+00',.8),
('2026-10-24 18:00+00',.2),
('2026-10-24 19:00+00',0),
('2026-10-24 20:00+00',0),
('2026-10-24 21:00+00',0),
('2026-10-24 22:00+00',.2),
('2026-10-24 23:00+00',0),
('2026-10-25 00:00+00',0),
('2026-10-25 01:00+00',0),
('2026-10-25 02:00+00',0),
('2026-10-25 03:00+00',0),
('2026-10-25 04:00+00',0),
('2026-10-25 05:00+00',0),
('2026-10-25 06:00+00',0),
('2026-10-25 07:00+00',0),
('2026-10-25 08:00+00',0),
('2026-10-25 09:00+00',0),
('2026-10-25 10:00+00',0),
('2026-10-25 11:00+00',0),
('2026-10-25 12:00+00',0),
('2026-10-25 13:00+00',0),
('2026-10-25 14:00+00',0),
('2026-10-25 15:00+00',0),
('2026-10-25 16:00+00',0),
('2026-10-25 17:00+00',0),
('2026-10-25 18:00+00',0),
('2026-10-25 19:00+00',0),
('2026-10-25 20:00+00',0),
('2026-10-25 21:00+00',0),
('2026-10-25 22:00+00',0),
('2026-10-25 23:00+00',0),
('2026-10-26 00:00+00',0),
('2026-10-26 01:00+00',0),
('2026-10-26 02:00+00',0),
('2026-10-26 03:00+00',0),
('2026-10-26 04:00+00',0),
('2026-10-26 05:00+00',0),
('2026-10-26 06:00+00',0),
('2026-10-26 07:00+00',0),
('2026-10-26 08:00+00',0),
('2026-10-26 09:00+00',0),
('2026-10-26 10:00+00',0),
('2026-10-26 11:00+00',0),
('2026-10-26 12:00+00',0),
('2026-10-26 13:00+00',0),
('2026-10-26 14:00+00',0),
('2026-10-26 15:00+00',0),
('2026-10-26 16:00+00',0),
('2026-10-26 17:00+00',0),
('2026-10-26 18:00+00',0),
('2026-10-26 19:00+00',0),
('2026-10-26 20:00+00',0),
('2026-10-26 21:00+00',0),
('2026-10-26 22:00+00',0),
('2026-10-26 23:00+00',0),
('2026-10-27 00:00+00',0),
('2026-10-27 01:00+00',0),
('2026-10-27 02:00+00',0),
('2026-10-27 03:00+00',0),
('2026-10-27 04:00+00',0),
('2026-10-27 05:00+00',0),
('2026-10-27 06:00+00',0),
('2026-10-27 07:00+00',0),
('2026-10-27 08:00+00',0),
('2026-10-27 09:00+00',0),
('2026-10-27 10:00+00',0),
('2026-10-27 11:00+00',0),
('2026-10-27 12:00+00',0),
('2026-10-27 13:00+00',0),
('2026-10-27 14:00+00',0),
('2026-10-27 15:00+00',0),
('2026-10-27 16:00+00',0),
('2026-10-27 17:00+00',0),
('2026-10-27 18:00+00',0),
('2026-10-27 19:00+00',0),
('2026-10-27 20:00+00',0),
('2026-10-27 21:00+00',0),
('2026-10-27 22:00+00',0),
('2026-10-27 23:00+00',0),
('2026-10-28 00:00+00',0),
('2026-10-28 01:00+00',0),
('2026-10-28 02:00+00',0),
('2026-10-28 03:00+00',0),
('2026-10-28 04:00+00',0),
('2026-10-28 05:00+00',0),
('2026-10-28 06:00+00',0),
('2026-10-28 07:00+00',0),
('2026-10-28 08:00+00',0),
('2026-10-28 09:00+00',0),
('2026-10-28 10:00+00',0),
('2026-10-28 11:00+00',0),
('2026-10-28 12:00+00',0),
('2026-10-28 13:00+00',0),
('2026-10-28 14:00+00',0),
('2026-10-28 15:00+00',0),
('2026-10-28 16:00+00',0),
('2026-10-28 17:00+00',0),
('2026-10-28 18:00+00',0),
('2026-10-28 19:00+00',0),
('2026-10-28 20:00+00',0),
('2026-10-28 21:00+00',0),
('2026-10-28 22:00+00',0),
('2026-10-28 23:00+00',0),
('2026-10-29 00:00+00',0),
('2026-10-29 01:00+00',0),
('2026-10-29 02:00+00',0),
('2026-10-29 03:00+00',0),
('2026-10-29 04:00+00',0),
('2026-10-29 05:00+00',0),
('2026-10-29 06:00+00',0),
('2026-10-29 07:00+00',0),
('2026-10-29 08:00+00',0),
('2026-10-29 09:00+00',0),
('2026-10-29 10:00+00',0),
('2026-10-29 11:00+00',0),
('2026-10-29 12:00+00',0),
('2026-10-29 13:00+00',0),
('2026-10-29 14:00+00',0),
('2026-10-29 15:00+00',0),
('2026-10-29 16:00+00',0),
('2026-10-29 17:00+00',0),
('2026-10-29 18:00+00',0),
('2026-10-29 19:00+00',0),
('2026-10-29 20:00+00',0),
('2026-10-29 21:00+00',0),
('2026-10-29 22:00+00',0),
('2026-10-29 23:00+00',0),
('2026-10-30 00:00+00',.6),
('2026-10-30 01:00+00',0),
('2026-10-30 02:00+00',0),
('2026-10-30 03:00+00',0),
('2026-10-30 04:00+00',0),
('2026-10-30 05:00+00',0),
('2026-10-30 06:00+00',0),
('2026-10-30 07:00+00',0),
('2026-10-30 08:00+00',0),
('2026-10-30 09:00+00',0),
('2026-10-30 10:00+00',0),
('2026-10-30 11:00+00',0),
('2026-10-30 12:00+00',0),
('2026-10-30 13:00+00',0),
('2026-10-30 14:00+00',0),
('2026-10-30 15:00+00',0),
('2026-10-30 16:00+00',0),
('2026-10-30 17:00+00',0),
('2026-10-30 18:00+00',0),
('2026-10-30 19:00+00',0),
('2026-10-30 20:00+00',0),
('2026-10-30 21:00+00',0),
('2026-10-30 22:00+00',0),
('2026-10-30 23:00+00',0),
('2026-10-31 00:00+00',0),
('2026-10-31 01:00+00',0),
('2026-10-31 02:00+00',0),
('2026-10-31 03:00+00',0),
('2026-10-31 04:00+00',0),
('2026-10-31 05:00+00',0),
('2026-10-31 06:00+00',0),
('2026-10-31 07:00+00',0),
('2026-10-31 08:00+00',0),
('2026-10-31 09:00+00',0),
('2026-10-31 10:00+00',0),
('2026-10-31 11:00+00',0),
('2026-10-31 12:00+00',0),
('2026-10-31 13:00+00',0),
('2026-10-31 14:00+00',0),
('2026-10-31 15:00+00',0),
('2026-10-31 16:00+00',0),
('2026-10-31 17:00+00',0),
('2026-10-31 18:00+00',0),
('2026-10-31 19:00+00',0),
('2026-10-31 20:00+00',0),
('2026-10-31 21:00+00',0),
('2026-10-31 22:00+00',0),
('2026-10-31 23:00+00',0)
on conflict (ended_at) do nothing;

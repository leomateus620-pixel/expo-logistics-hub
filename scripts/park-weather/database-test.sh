#!/bin/sh
# PG_BIN points to an installed PostgreSQL bin directory. Only a disposable cluster is used.
set -eu
PATH="${PG_BIN:+$PG_BIN:}$PATH"
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/db" -m fast stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
initdb -D "$dir/db" -A trust -U postgres >/dev/null
pg_ctl -D "$dir/db" -l "$dir/log" -o "-c listen_addresses='' -k $dir" start >/dev/null
export PGHOST="$dir" PGUSER=postgres PGDATABASE=postgres
sql() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
sql <<'SQL'
create role anon; create role authenticated; create role service_role;
create schema auth; create schema cron;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function public.map_viewable_project_ids() returns setof uuid language sql as $$select '0538d132-34dd-4347-a33c-526edac7339c'::uuid where current_setting('test.map',true)='yes'$$;
create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
SQL
sql -1 -f supabase/migrations/20261129223000_park_weather.sql >/dev/null
for i in 1 2 3 4 5 6; do sql -c "select park_weather_claim('forecast')->>'token'" >"$dir/$i" & done
wait
test "$(cat "$dir"/[1-6] | awk 'NF' | wc -l | tr -d ' ')" = 1
sql <<'SQL'
do $$declare tok uuid; begin
 select token into tok from park_weather.cycles where source='forecast';
 perform park_weather_finish('forecast',tok,'timeout',now()+interval '2 hour',null,null,null);
 if park_weather_claim('forecast') is not null then raise exception 'backoff'; end if;
 update park_weather.cycles set next_at=now()-interval '1 second' where source='forecast';
 if park_weather_claim('forecast') is null then raise exception 'next cycle'; end if;
 if has_function_privilege('authenticated','park_weather_claim(text)','execute') or has_function_privilege('anon','park_weather_read(text,timestamptz)','execute') then raise exception 'grants'; end if;
 begin perform park_weather_read('rain'); raise exception 'no permissions'; exception when insufficient_privilege then null; end;
 perform set_config('test.uid',gen_random_uuid()::text,true);perform set_config('test.map','yes',true);
 if (select count(*) from park_weather.rain)<>216 then raise exception 'archive'; end if;
end$$;
SQL
echo 'PostgreSQL: concurrency, expiry/backoff, permissions and archive passed'

sql -1 -f supabase/migrations/20261129224500_park_weather_daily_gauge.sql >/dev/null
sql <<'SQL'
do $$begin
  if park_weather_claim('station') is null then raise exception 'daily admission'; end if;
  if park_weather_claim('station') is not null then raise exception 'duplicate station'; end if;
  if not exists (select 1 from park_weather.cycles where source='station' and (next_at at time zone 'America/Sao_Paulo')::time='00:00'::time) then raise exception 'day boundary'; end if;
end$$;
SQL

sql <<'SQL'
do $$declare t uuid; latest timestamptz=now(); previous timestamptz=now()-interval '1 hour'; begin
 update park_weather.cycles set next_at='-infinity',expires=null where source='forecast';
 t=(public.park_weather_claim('forecast')->>'token')::uuid;
 perform public.park_weather_finish('forecast',t,'ok',now(),null,latest,
   jsonb_build_object('capturedAt',latest,'hours','[]'::jsonb));
 update park_weather.cycles set next_at='-infinity' where source='forecast';
 t=(public.park_weather_claim('forecast')->>'token')::uuid;
 perform public.park_weather_finish('forecast',t,'ok',now(),null,previous,
   jsonb_build_object('capturedAt',previous,'hours','[]'::jsonb));
 if (select count(*) from park_weather.runs)<>1 then raise exception 'out-of-order result'; end if;
 perform set_config('test.uid',gen_random_uuid()::text,true);perform set_config('test.map','yes',true);
 if public.park_weather_read('current') is null then raise exception 'fresh run missing'; end if;
 update park_weather.runs set captured_at=now()-interval '9 hours';
 if public.park_weather_read('current') is not null then raise exception 'expired result'; end if;
end$$;
SQL

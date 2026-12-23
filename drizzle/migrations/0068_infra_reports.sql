-- All intervals use [from, to). The request cohort and the completion cohort
-- deliberately use different clocks. Durations are seconds, never rounded per row.
create function infra.stats(samples numeric[]) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('n',count(x),'mean',avg(x),'median',percentile_cont(0.5) within group(order by x),
 'p90',percentile_cont(0.9) within group(order by x)) from unnest(samples) x
$$;
-- A single scope for dashboard counts and their exported rows. Apply the
-- state selector at the observation date, not at the later export date.
create function infra.report_requests(c uuid,f jsonb,r text[])
returns table(id uuid,protocol text,service text,sector text,priority smallint,created_at timestamptz,
 lo timestamptz,hi timestamptz,in_cohort boolean,at_cutoff text,ended timestamptz,link text)
language sql stable set search_path='' as $$
 with bounds as (
  select coalesce((f->>'from')::timestamptz,'-infinity') lo,least((f->>'to')::timestamptz,(f->>'as_of')::timestamptz,now()) hi
 ), focused as (
  select b.id,b.protocol,b.service,coalesce(l.sector,'A conferir') sector,
   coalesce((select e.previous_priority from infra.request_events e where e.context_id=c and e.request_id=b.id
       and e.at>=hi and e.action='priority' order by e.at,e.id limit 1),b.priority) priority,
   b.created_at,lo,hi,b.created_at>=lo in_cohort,
   coalesce((select e.state from infra.request_events e where e.context_id=c and e.request_id=b.id and e.at<hi
     and e.action not in ('repeat','consolidated','rectify','priority') order by e.at desc,e.id desc limit 1),'received') at_cutoff,
   (select max(e.at) from infra.request_events e where e.context_id=c and e.request_id=b.id
     and e.at<hi and e.action='finish' and e.state='done') ended,
   case when r && array['field','central','technical','audit'] then 'demandas/'||b.id end link
  from infra.requests b cross join bounds left join infra.locations l on l.context_id=c and l.id=b.location_id
  where b.context_id=c and b.created_at<hi and b.state<>'merged'
   and (f->>'sector' is null or coalesce(l.sector,'A conferir')=f->>'sector')
   and (f->>'service' is null or b.service=f->>'service')
   and ((not infra.field_only(r) and coalesce(f->>'state','all')<>'mine') or exists(
    select from infra.visits vs where vs.context_id=c and vs.request_id=b.id and vs.finished_at is null and infra.mine(c,vs.shift_id)))
 )
 select * from focused t where (f->>'priority' is null or t.priority::text=f->>'priority')
  and case coalesce(f->>'state','all')
   when 'all' then true when 'mine' then true when 'active' then t.at_cutoff not in ('done','refused','cancelled')
   when 'unassigned' then t.at_cutoff='queued' else t.at_cutoff=f->>'state' end
$$;
-- Classify each extra intake once, including repeat callers before a manual
-- merge. The underlying private contact is not part of the report.
create function infra.consolidations(c uuid)
returns table(id uuid,request_id uuid,created_at timestamptz,kind text)
language sql stable set search_path='' as $$
 select e.id,coalesce(m.merged_into,m.id),k.created_at,case when e.action='open' then 'Conciliação da central' else 'Contato repetido' end
 from infra.contacts k join infra.requests m on m.context_id=c and m.id=k.origin_request_id
 join infra.request_events e on e.context_id=c and e.request_id=m.id and e.contact_id=k.id and e.action in ('open','repeat')
 where k.context_id=c and (e.action='repeat' or m.merged_into is not null)
$$;
create function infra.service_metrics(c uuid,f jsonb,r text[]) returns jsonb language sql stable set search_path='' as $$
 with t as materialized (select * from infra.report_requests(c,f,r)), visits as materialized (
   select v.*,row_number() over(partition by request_id order by arrived_at,v.id) attempt,t.created_at,t.in_cohort,t.lo,t.hi
   from infra.visits v join t on t.id=v.request_id where v.context_id=c and arrived_at<t.hi
 ), pass as materialized (
   select q.*,t.lo,t.hi from infra.queue_entries q join t on t.id=q.request_id where q.context_id=c and q.entered_at<t.hi
 ), waits as (
   select e.state,extract(epoch from x.at-e.at) seconds from infra.request_events e join t on t.id=e.request_id
    join lateral (select a.at from infra.request_events a where a.context_id=c and a.request_id=e.request_id and a.at>e.at
       and a.at<t.hi and a.previous_state=e.state and a.state<>e.state order by a.at limit 1)x on true
   where e.context_id=c and e.action='finish' and e.state in ('exhibitor','internal') and x.at>=t.lo
 ), closing as (select * from t where at_cutoff='done' and ended>=lo),
 by_state as (select at_cutoff k,count(*) n from t where at_cutoff is not null group by 1),
 distribution as (
  select service,priority,count(*) filter(where in_cohort) received,
   count(*) filter(where at_cutoff='done' and ended>=lo) completed,
   count(*) filter(where at_cutoff not in ('done','refused','cancelled')) pending,
   count(*) filter(where at_cutoff='queued') queued
  from t group by 1,2
 ),
 blocks as (select cause k,count(*) n from visits where cause is not null and finished_at>=lo and finished_at<hi and outcome in ('exhibitor','internal') group by 1),
 by_team as (select b.name,t.service,count(*) n,infra.stats(array_agg(extract(epoch from v.finished_at-coalesce(v.started_at,v.arrived_at)))) duration
  from visits v join t on t.id=v.request_id join infra.teams b on b.id=v.team_id and b.context_id=c
  where v.finished_at>=v.lo and v.finished_at<v.hi group by 1,2),
 activity as (
  select created_at at,1 arrivals,0 visits,0 completed,0 delta from t where in_cohort
  union all select arrived_at,0,1,0,0 from visits where arrived_at>=lo
  union all select ended,0,0,1,0 from closing
  union all select entered_at,0,0,0,1 from pass where entered_at>=lo
  union all select left_at,0,0,0,-1 from pass where left_at>=lo and left_at<hi
 ), levels as (
  select *, (select count(*) from pass where entered_at<lo and (left_at is null or left_at>=lo))
    + sum(delta) over(order by at, delta rows unbounded preceding) depth from activity
 ), hourly as (
  select date_trunc('hour',at at time zone 'America/Sao_Paulo') as "hour", sum(arrivals) arrivals,sum(visits) visits,
   sum(completed) completions,max(greatest(depth,depth-delta)) peak,
   -- An hour without any events inherits the previous closing queue. Keep
   -- the series sparse even for a filter spanning several calendar years.
   sum(delta) change from levels group by 1 order by 1
 )
 select jsonb_build_object(
  'received',(select count(*) from t where in_cohort),
  'consolidated',(select count(*) from infra.consolidations(c) k join t on t.id=k.request_id where k.created_at>=t.lo and k.created_at<t.hi),
  'completed',(select count(*) from closing),'cohort_done',(select count(*) from t where in_cohort and at_cutoff='done'),
  'pending',(select count(*) from t where at_cutoff not in ('done','refused','cancelled')),
  'queue',(select count(*) from pass where left_at is null or left_at>=hi),
  'initial_queue',(select count(*) from pass where entered_at<lo and (left_at is null or left_at>=lo)),
  'visits',(select count(*) from visits where arrived_at>=lo),
  'returns',(select count(distinct request_id) from visits where attempt>1 and arrived_at>=lo),
  'first_resolved',(select count(*) from visits where attempt=1 and finished_at>=lo and finished_at<hi and outcome='done'),
  'first_closed',(select count(*) from visits where attempt=1 and finished_at>=lo and finished_at<hi),
  'states',coalesce((select jsonb_object_agg(k,n) from by_state),'{}'),
  'reasons',coalesce((select jsonb_object_agg(k,n) from blocks),'{}'),
  'first',infra.stats(array(select extract(epoch from arrived_at-created_at) from visits where attempt=1 and arrived_at>=lo)),
  'total',infra.stats(array(select extract(epoch from ended-created_at) from closing)),
  'waiting',infra.stats(array(select extract(epoch from left_at-entered_at) from pass where left_at>=lo and left_at<hi)),
  'service',infra.stats(array(select extract(epoch from finished_at-coalesce(started_at,arrived_at)) from visits where finished_at>=lo and finished_at<hi)),
  'exhibitor',infra.stats(array(select seconds from waits where state='exhibitor')),
  'internal',infra.stats(array(select seconds from waits where state='internal')),
  'oldest_wait',(select max(extract(epoch from hi-entered_at)) from pass where left_at is null or left_at>=hi),
  'distribution',coalesce((select jsonb_agg(d order by d.service,d.priority desc) from distribution d),'[]'),
  'hours',coalesce((select jsonb_agg(h order by h.hour) from hourly h),'[]'),
  'teams',coalesce((select jsonb_agg(b order by b.name,b.service) from by_team b),'[]')
 )
$$;
-- TV and the dispatch queue never receive contact or financial fields from this path.
create function infra.report(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare output jsonb;
begin
 if a='tv' then
  -- Shared-room projection: no free-form public location, IDs, contacts, files,
  -- comments, prices, commercial occupancy or request description. A user-entered
  -- hint is not a verified sector. Markers represent a point or a structure only.
  return (with context as (
    select x.project_id from infra.contexts x join public.map_projects p on p.org_id=x.org_id and p.id=x.project_id
     where x.id=c and not p.is_archived and p.coordinate_system='LOCAL_NORMALIZED'
  ), list as materialized (
    select right(t.protocol,5) protocol,coalesce(l.sector,'A conferir') sector,t.service,t.state,t.team,
      t.entered_at,t.created_at,t.priority,l.entity_id,
      row_number() over (order by t.priority desc,case t.state when 'queued' then 0 when 'received' then 1
       when 'assigned' then 2 when 'working' then 3 else 4 end,t.sequence,t.created_at,t.id) ordinal
     from infra.request_list(c,jsonb_build_object('state','active'),r) t
     left join infra.locations l on l.context_id=c and l.id=t.location_id
     where f->>'sector' is null or l.sector=f->>'sector'
  ), slice as (
    select * from list order by ordinal limit least(80,coalesce((f->>'limit')::int,10)) offset coalesce((f->>'offset')::int,0)
  ), overview as (
    select t.ordinal,t.protocol,t.sector,t.service,t.state,t.team,t.entered_at,t.created_at,t.priority,
     case when g.id is null and h.id is not null then true else false end approximate,
     case when pos.x is not null and pos.z is not null then jsonb_build_array(pos.x,pos.z) end anchor
     from slice t left join context x on true
     left join public.map_entities e on e.project_id=x.project_id and e.id=t.entity_id and not e.is_archived
     left join public.map_entity_geometries g on g.project_id=x.project_id and g.entity_id=e.id and g.is_current
     left join public.map_entities parent on parent.project_id=x.project_id and parent.id=e.parent_entity_id and not parent.is_archived
     left join public.map_entity_geometries h on h.project_id=x.project_id and h.entity_id=parent.id and h.is_current
     left join lateral (
       select round((min((v->>0)::numeric)+max((v->>0)::numeric))/2,5) x,
         round((min((v->>1)::numeric)+max((v->>1)::numeric))/2,5) z
       from jsonb_array_elements(coalesce(g.geometry,h.geometry)->'coordinates'->0) v
       where jsonb_typeof(v->0)='number' and jsonb_typeof(v->1)='number'
     ) pos on true
  ), base as (
     select case when f->>'plan'='true' then infra.base_revision(c) end rev
  )
  select jsonb_build_object('queue',coalesce((select jsonb_agg(x order by ordinal) from overview x),'[]'),
    'total',(select count(*) from list),'waiting',(select count(*) from list where state='queued'),
    'working',(select count(*) from list where state in ('assigned','working')),
    'oldest',(select min(entered_at) from list where state='queued'),
    'works',coalesce((select jsonb_agg(t) from (select sector,discipline,state from infra.work_list(c,
      jsonb_build_object('sector',f->>'sector','state','critical')) limit 8)t),'[]'),
    'base',rev,'plan',case when rev is not null and rev is distinct from f->>'base' then
     coalesce((select jsonb_agg(jsonb_build_object('type',e.classification,'rings',g.geometry->'coordinates')
     order by e.classification,e.id)
     from context x join public.map_entities e on e.project_id=x.project_id and not e.is_archived
      join public.map_entity_geometries g on g.project_id=x.project_id and g.entity_id=e.id and g.is_current
      where e.classification in ('RURAL_EXHIBITION','QUADRA','ROAD','PEDESTRIAN_PATH','PAVILION','BUILDING',
        'RESTAURANT','FOOD_AREA','LIVESTOCK_AREA','EVENT_VENUE','ADMINISTRATION','PARKING','GATE')
       and jsonb_typeof(g.geometry->'coordinates')='array'),'[]') end)
    from base);
 elsif a='summary' or a='report' then
  output:=infra.service_metrics(c,f,r);
  output:=output||infra.portfolio(c,f,r);
  if a='report' and r && array['stock','adjust','coord','cost','technical','audit'] then
   output:=output||jsonb_build_object('stock',infra.stock_summary(c,jsonb_build_object(
     'sector',f->>'sector','from',f->>'from','to',f->>'to')));
  end if;
  -- Detailed comparison dimensions are requested only by the comparison view.
  -- Keep variants in their own unit and never add a circuit to its parent meter.
  if a='report' and f->'comparison'='true'::jsonb then
   if 'view'=any(r) then
    output:=output||jsonb_build_object('paint',(select coalesce(jsonb_agg(t order by t.unit),'[]') from (
     select s.unit,sum(s.planned) planned,sum(s.applied) applied
     from infra.work_list(c,jsonb_build_object('sector',f->>'sector','from',f->>'from','to',f->>'to')) w
     join infra.paint_sections s on s.context_id=c and s.work_id=w.id
     where w.state<>'cancelled' group by s.unit
    ) t));
   end if;
   if r && array['coord','technical','audit'] then
    output:=output||jsonb_build_object('declared',(select sum(p.watts) from infra.energy_sites(c,
      jsonb_build_object('sector',f->>'sector','from',f->>'from','to',f->>'to'),r) p where not p.stale),
      'measured',(select sum(k.delta)
       from infra.reading_intervals(c,null) k join infra.network_nodes n on n.context_id=c and n.id=k.node_id
       where n.kind='main' and (f->>'sector' is null or n.sector=f->>'sector')
        and k.at>=coalesce((f->>'from')::timestamptz,'-infinity')
        and k.at<coalesce((f->>'to')::timestamptz,'infinity')));
   end if;
  end if;
  return output;
 elsif a='audit' then
  perform infra.authorize(c,'audit');
  return (select coalesce(jsonb_agg(x),'[]') from (select id,actor,operation,command_id,resource,at from infra.audit_events where context_id=c and (f->>'id' is null or resource=(f->>'id')::uuid)
     order by at desc limit 100 offset coalesce((f->>'offset')::int,0))x);
 elsif a='history' then return infra.history(c,f,r);
 end if;
 raise exception 'Relatório indisponível.';
end $$;
select infra.seal();

-- Historical evidence and reported totals form their own ledger. A replacement
-- points to an immutable predecessor. An aggregate is never expanded into
-- fabricated purchases, requests, movements or readings.
create table infra.import_metrics(
 metric text primary key,label text not null,unit text,digits smallint not null check(digits between 0 and 3)
);
insert into infra.import_metrics(metric,label,unit,digits) values
 ('budget','Orçamento aprovado','BRL',2),('expense','Gasto reconhecido','BRL',2),
 ('commitment','Compromissos em aberto','BRL',2),
 ('consumed','Material consumido',null,3),('recovered','Material recolhido',null,3),
 ('lost','Material perdido',null,3),('planned','Quantidade prevista',null,3),('applied','Quantidade aplicada',null,3),
 ('received','Pedidos recebidos','un',0),('completed','Conclusões','un',0),
 ('visits','Visitas','un',0),('returns','Retornos','un',0),('power','Potência declarada','W',3),
 ('energy','Consumo medido','kWh',3);

create table infra.import_scopes(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),
 edition integer not null check(edition between 2000 and 2200),metric text not null references infra.import_metrics,
 unit text not null,coverage text not null,start_on date not null,end_on date not null,active_id uuid,
 primary key(context_id,id),unique(context_id,edition,metric,unit,coverage,start_on,end_on),
 check(isfinite(start_on) and isfinite(end_on) and start_on<end_on),
 check(length(unit) between 1 and 24 and length(coverage) between 1 and 150)
);
create index infra_history_range on infra.import_scopes(context_id,edition,start_on,end_on) where active_id is not null;
create table infra.import_batches(
 context_id uuid not null,id uuid default gen_random_uuid(),scope_id uuid not null,version integer not null,
 previous_id uuid,source text not null,source_key text not null,file_id uuid not null,
 granularity text not null check(granularity in ('aggregate','partial','detail')),reason text,
 content_hash bytea not null,digest bytea not null,
 line_count integer not null check(line_count between 1 and 500),
 subtotal numeric(21,3) not null,total numeric(21,3) not null,remaining numeric(21,3) not null,
 author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 reversed_at timestamptz,reversed_by uuid,reversal_reason text,
 primary key(context_id,id),unique(context_id,scope_id,id),unique(context_id,scope_id,version),
 unique(context_id,source_key),unique(context_id,file_id),
 foreign key(context_id,scope_id) references infra.import_scopes,
 foreign key(context_id,scope_id,previous_id) references infra.import_batches(context_id,scope_id,id),
 foreign key(context_id,file_id) references infra.files,
 check(previous_id is distinct from id and version>0 and (previous_id is null or reason is not null)),
 check((reversed_at is null)=(reversed_by is null) and (reversed_at is null)=(reversal_reason is null)),
 check(octet_length(content_hash)=32 and octet_length(digest)=32),
 check(subtotal>=0 and total>=0 and total<'Infinity' and remaining between 0 and total),
 check(case granularity when 'aggregate' then line_count=1 and remaining=total and subtotal=total
       when 'detail' then remaining=0 and subtotal=total
       else previous_id is not null and subtotal>0 and remaining+subtotal<=total end)
);
create index infra_import_hash on infra.import_batches(context_id,content_hash) where reversed_at is null;
create index infra_import_log on infra.import_batches(context_id,at desc);
alter table infra.import_scopes add foreign key(context_id,id,active_id)
 references infra.import_batches(context_id,scope_id,id);
alter table infra.files add foreign key(context_id,import_id) references infra.import_batches;
create table infra.import_rows(
 context_id uuid not null,batch_id uuid not null,line_no int not null,reference text not null,
 date date,label text not null,value numeric(18,3) not null,
 source_discipline text,source_supplier text,discipline_id uuid,supplier_id uuid,
 primary key(context_id,batch_id,line_no),unique(context_id,batch_id,reference),
 foreign key(context_id,batch_id) references infra.import_batches,
 foreign key(context_id,discipline_id) references infra.disciplines,
 foreign key(context_id,supplier_id) references infra.suppliers,
 check(line_no between 2 and 501 and value>=0 and value<'Infinity' and isfinite(date)),
 check((source_discipline is null)=(discipline_id is null)),check((source_supplier is null)=(supplier_id is null))
);
create index infra_history_line_mapping on infra.import_rows(context_id,discipline_id,supplier_id,date);
create index infra_history_origin on infra.import_rows(context_id,reference);

create function infra.history_model(c uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('max_rows',500,
  'columns',jsonb_build_array(
    jsonb_build_object('key','reference','label','Referência','required',true,'description','Identificador da linha no arquivo de origem.'),
    jsonb_build_object('key','date','label','Data','required',false,'description','AAAA-MM-DD dentro da cobertura. Obrigatória em detalhes.'),
    jsonb_build_object('key','label','label','Descrição','required',true,'description','Nome da linha conforme o relatório.'),
    jsonb_build_object('key','value','label','Valor','required',true,'description','Decimal não negativo na unidade do lote, sem separador de milhar.'),
    jsonb_build_object('key','discipline','label','Disciplina','required',false,'description','Nome na origem. Conferir a correspondência.'),
    jsonb_build_object('key','supplier','label','Fornecedor','required',false,'description','Nome na origem. Conferir a correspondência.')),
  'metrics',(select jsonb_agg(jsonb_build_object('id',metric,'label',label,'unit',unit,'digits',digits)
    order by label) from infra.import_metrics),
  'disciplines',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label) order by label)
    from infra.disciplines where context_id=c and active),'[]'),
  'suppliers',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',name) order by name,id)
    from infra.suppliers where context_id=c),'[]'))
$$;

-- Walk back only while each incremental detail inherited part of an earlier
-- aggregate. A full replacement cuts the chain. The original aggregate row
-- is preserved; its unitemized balance alone participates in this snapshot.
create function infra.history_effective(c uuid,target uuid)
returns table(batch_id uuid,line_no integer,reference text,date date,label text,value numeric,
 discipline_id uuid,supplier_id uuid,aggregate boolean)
language sql stable set search_path='' as $$
 with recursive chain as (
   select b.id,b.previous_id,b.granularity,b.remaining from infra.import_batches b where b.context_id=c and b.id=target
   union all
   select p.id,p.previous_id,p.granularity,h.remaining from chain h join infra.import_batches p
    on p.context_id=c and p.id=h.previous_id where h.granularity='partial'
 )
 select h.id,r.line_no,r.reference,r.date,r.label,case when h.granularity='aggregate' then h.remaining else r.value end,
   r.discipline_id,r.supplier_id,h.granularity='aggregate'
 from chain h join infra.import_rows r on r.context_id=c and r.batch_id=h.id
 where h.granularity<>'aggregate' or h.remaining>0 or h.id=target
$$;

create function infra.import_day(v text) returns date language plpgsql immutable strict set search_path='' as $$
begin
 if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return null;end if;
 return v::date;
exception when datetime_field_overflow or invalid_datetime_format then return null;
end $$;
create function infra.import_value(v text,digits int) returns numeric
language sql immutable strict set search_path='' as $$
 select case when v~'^[0-9]{1,14}([,.][0-9]{1,3})?$' and length(split_part(replace(v,',','.'),'.',2))<=digits
  then replace(v,',','.')::numeric end
$$;
create function infra.import_problem(line int,k text,msg text) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('row',line,'field',k,'message',msg)
$$;


-- Resolve only locally authorized IDs. A duplicate name is never an implicit
-- match. The original spelling remains available for the import trace.
create function infra.import_lines(c uuid,d jsonb,scale_digits int,lo date,hi date) returns jsonb
language sql stable set search_path='' as $$
 with source as (
   select (ordinality+1)::int line_no,x,
     nullif(btrim(x->>'reference'),'') ref,nullif(btrim(x->>'label'),'') title,
     nullif(btrim(x->>'date'),'') date_text,infra.import_day(nullif(btrim(x->>'date'),'')) event_day,
     infra.import_value(btrim(x->>'value'),scale_digits) amount,
     nullif(btrim(x->>'discipline'),'') source_discipline,nullif(btrim(x->>'supplier'),'') source_supplier
   from jsonb_array_elements(case when jsonb_typeof(d->'rows')='array' then d->'rows' else '[]' end)
     with ordinality as src(x,ordinality) where ordinality<=500
 ), disciplines as (
   select lower(btrim(label)) k,min(id::text) v from infra.disciplines where context_id=c and active
   group by lower(btrim(label)) having count(*)=1
 ), suppliers as (
   select lower(btrim(name)) k,min(id::text) v from infra.suppliers where context_id=c
   group by lower(btrim(name)) having count(*)=1
 ), mapped as materialized (
   select src.*,known.id discipline_id,company.id supplier_id,
     count(*) over(partition by upper(src.ref)) repeated
   from source src
   left join disciplines dd on dd.k=lower(src.source_discipline)
   left join suppliers ss on ss.k=lower(src.source_supplier)
   left join infra.disciplines known on known.context_id=c and known.active
     and known.id::text=coalesce(d->'mappings'->'disciplines'->>src.source_discipline,dd.v)
   left join infra.suppliers company on company.context_id=c
     and company.id::text=coalesce(d->'mappings'->'suppliers'->>src.source_supplier,ss.v)
 ), problems as (
   select m.line_no,p.col,p.msg from mapped m cross join lateral(values
    ('reference',case when jsonb_typeof(m.x)<>'object' or m.ref is null or length(m.ref)>150
       or m.ref~'^[=+@]|[[:cntrl:]]' then 'Informe a referência original em texto.'
      when m.repeated>1 then 'Referência repetida dentro do lote.' end),
    ('date',case when m.event_day is null and (m.date_text is not null or d->>'granularity'<>'aggregate')
       then 'Informe uma data válida no formato AAAA-MM-DD.'
      when m.event_day<lo or m.event_day>=hi then 'A data precisa ficar dentro da cobertura.' end),
    ('label',case when m.title is null or length(m.title)>500 or jsonb_typeof(m.x->'label')<>'string'
      then 'Informe uma descrição de até 500 caracteres.' end),
    ('value',case when m.amount is null then 'Confira o valor positivo ou zero e as casas decimais da unidade.' end),
    ('discipline',case when length(m.source_discipline)>200 then 'Resuma o nome da disciplina.'
      when m.source_discipline is not null and m.discipline_id is null then 'Associe uma disciplina cadastrada nesta edição.' end),
    ('supplier',case when length(m.source_supplier)>200 then 'Resuma o nome da empresa.'
      when m.source_supplier is not null and m.supplier_id is null then 'Associe um fornecedor cadastrado nesta edição.' end)
   ) p(col,msg) where p.msg is not null
 ), pending as (
   select 'discipline' kind,source_discipline source from mapped where source_discipline is not null and discipline_id is null
   union
   select 'supplier',source_supplier from mapped where source_supplier is not null and supplier_id is null
 )
 select jsonb_build_object(
   'rows',coalesce(jsonb_agg(jsonb_build_object('row',line_no,'reference',ref,'label',title,'date',event_day,
     'value',trim_scale(amount),'discipline',source_discipline,'supplier',source_supplier,
     'discipline_id',discipline_id,'supplier_id',supplier_id) order by line_no),'[]'),
   'errors',coalesce((select jsonb_agg(infra.import_problem(p.line_no,p.col,p.msg) order by p.line_no,p.col) from problems p),'[]'),
   'pending',coalesce((select jsonb_agg(p order by p.kind,p.source) from pending p),'[]'),
   'subtotal',coalesce(sum(amount),0))
 from mapped
$$;

create function infra.import_preview(c uuid,d jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare
 edition_value int:=case when d->>'edition'~'^[0-9]{4}$' then (d->>'edition')::int end;
 measure infra.import_metrics; unit_value text:=nullif(btrim(d->>'unit'),'');
 group_key text:=nullif(upper(regexp_replace(btrim(d->>'coverage'),'[[:space:]]+',' ','g')),'');
 origin text:=nullif(btrim(d->>'source'),''); external text:=nullif(upper(btrim(d->>'source_key')),'');
 why text:=nullif(btrim(d->>'reason'),''); level text:=d->>'granularity';
 lo date:=infra.import_day(d->>'start_on');hi date:=infra.import_day(d->>'end_on');
 n int:=case when jsonb_typeof(d->'rows')='array' then jsonb_array_length(d->'rows') else 0 end;
 checked jsonb; issues jsonb:='[]'; identity_data jsonb; content bytea; stable_hash text; duplicated uuid;
 prior infra.import_batches; old_key infra.import_batches; previous jsonb; conflict_rows jsonb;
 combined numeric; amount numeric; rest numeric:=0;
begin
 select * into measure from infra.import_metrics where metric=d->>'metric';
 if edition_value is null or edition_value not between 2000 and 2200 then
  issues:=issues||infra.import_problem(0,'edition','Informe a edição declarada na fonte.');
 end if;
 if measure.metric is null then issues:=issues||infra.import_problem(0,'metric','Selecione uma métrica do dicionário.');end if;
 if unit_value is null or length(unit_value)>24 or (measure.unit is not null and measure.unit<>unit_value) then
  issues:=issues||infra.import_problem(0,'unit','Confira a unidade de todas as linhas deste lote.');
 end if;
 if origin is null or length(origin)>300 or jsonb_typeof(d->'source')<>'string' then
  issues:=issues||infra.import_problem(0,'source','Identifique a fonte histórica.');
 end if;
 if external is null or length(external)>150 or external~'[[:cntrl:]]' then
  issues:=issues||infra.import_problem(0,'source_key','Defina a chave estável deste arquivo ou lote.');
 end if;
 if group_key is null or length(group_key)>150 then
  issues:=issues||infra.import_problem(0,'coverage','Identifique o escopo coberto pelo relatório.');
 end if;
 if lo is null or hi is null or lo>=hi then
  issues:=issues||infra.import_problem(0,'start_on','Use o início inclusivo e o fim exclusivo em AAAA-MM-DD.');
 end if;
 if level is null or level not in ('aggregate','partial','detail') then
  issues:=issues||infra.import_problem(0,'granularity','Diferencie total agregado, parcela detalhada e detalhe integral.');
 end if;
 if n not between 1 and 500 or (level='aggregate' and n<>1) then
  issues:=issues||infra.import_problem(0,'rows','Use uma linha para o total agregado ou até 500 linhas de detalhe.');
 end if;
 if length(why)>1000 then issues:=issues||infra.import_problem(0,'reason','Resuma o motivo em até 1.000 caracteres.');end if;
 checked:=infra.import_lines(c,d,coalesce(measure.digits,3),lo,hi);
 issues:=issues||(checked->'errors');
 amount:=(checked->>'subtotal')::numeric; combined:=amount;
 select b.* into prior from infra.import_scopes s join infra.import_batches b on b.context_id=c and b.id=s.active_id
   where s.context_id=c and s.edition=edition_value and s.metric=measure.metric and s.unit=unit_value
    and s.coverage=group_key and s.start_on=lo and s.end_on=hi;
 if prior.id is not null then
  previous:=jsonb_build_object('id',prior.id,'version',prior.version,'granularity',prior.granularity,
    'total',prior.total,'remaining',prior.remaining);
 end if;
 if exists(select from infra.import_scopes s where s.context_id=c and s.edition=edition_value and s.metric=measure.metric
    and s.unit=unit_value and s.coverage=group_key and s.active_id is not null and s.start_on<hi and s.end_on>lo
    and (s.start_on,s.end_on)<>(lo,hi)) then
  issues:=issues||infra.import_problem(0,'coverage','Período sobreposto. Confira as datas da cobertura anterior.');
 end if;
 identity_data:=jsonb_build_object('edition',edition_value,'metric',measure.metric,'unit',unit_value,
   'coverage',group_key,'start_on',lo,'end_on',hi,'granularity',level);
 content:=infra.digest((identity_data||jsonb_build_object('rows',(select jsonb_agg(x-'row' order by x->>'reference')
   from jsonb_array_elements(checked->'rows') x)))::text);
 select * into old_key from infra.import_batches where context_id=c and source_key=external;
 if old_key.id is not null and (old_key.content_hash<>content or old_key.reversed_at is not null) then
  issues:=issues||infra.import_problem(0,'source_key','Chave já usada por outro conteúdo ou lote revertido. Confira a origem.');
 elsif old_key.id is not null then
  duplicated:=old_key.id;
 elsif prior.id is not null then
  -- An exact repeat of current data cannot increase the total even if
  -- another filename, export order or operation key was used.
  select id into duplicated from infra.import_batches where context_id=c and content_hash=content
     and reversed_at is null and id=prior.id;
 end if;
 if duplicated is not null then
  select total,remaining into combined,rest from infra.import_batches where context_id=c and id=duplicated;
 else
  if prior.id is not null and ((d->>'previous_id') is distinct from prior.id::text
      or (d->'reconcile') is distinct from 'true'::jsonb or why is null) then
    issues:=issues||infra.import_problem(0,'previous_id','Confira o lote vigente, o motivo e confirme a conciliação.');
  elsif prior.id is null and d->>'previous_id' is not null then
    issues:=issues||infra.import_problem(0,'previous_id','A cobertura mudou. Refaça a prévia.');
  end if;
  if level='aggregate' then
   rest:=amount;
   if prior.id is not null and prior.granularity<>'aggregate' then
    issues:=issues||infra.import_problem(0,'granularity','Preserve o detalhamento já conferido ou reverta o lote com justificativa.');
   end if;
  elsif level='partial' then
   combined:=prior.total;rest:=prior.remaining-amount;
   if prior.id is null or prior.remaining<=0 or amount<=0 or rest<0 then
    issues:=issues||infra.import_problem(0,'rows','O detalhe deve consumir uma parcela positiva do saldo agregado vigente.');
   elsif prior.granularity='partial' then
    select jsonb_agg(infra.import_problem((x->>'row')::int,'reference','Referência já detalhada nesta cobertura.'))
     into conflict_rows from jsonb_array_elements(checked->'rows') x
     join infra.history_effective(c,prior.id) e on not e.aggregate and upper(e.reference)=upper(x->>'reference');
    issues:=issues||coalesce(conflict_rows,'[]');
   end if;
  end if;
 end if;
 stable_hash:=encode(infra.digest(jsonb_build_object('content',encode(content,'hex'),'source',origin,'key',external,
   'current',prior.id,'reason',why,'ordered',checked->'rows')::text),'hex');
 return checked||identity_data||jsonb_build_object('valid',issues='[]'::jsonb,'errors',issues,'count',n,
   'previous',previous,'duplicate_id',duplicated,'total',combined,'remaining',rest,'digest',stable_hash,
   'content_hash',encode(content,'hex'),'source',origin,'source_key',external,'reason',why);
end $$;


create function infra.import_command(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 batch infra.import_batches; active_scope infra.import_scopes; validated jsonb; fid uuid:=(d->>'file_id')::uuid;
 version_no int; entry_id uuid:=(d->>'id')::uuid; prior uuid; duplicate uuid; computed numeric;
begin
 perform infra.authorize(c,'cost');
 perform infra.require(d->'confirmed'='true'::jsonb,'Revise os valores e confirme a operação.');
 -- Import and reversal are infrequent, strictly ordered within an edition.
 -- Other operational commands and all read-only previews remain independent.
 perform pg_advisory_xact_lock(hashtextextended('infra/history/'||c,0));
 if a='reverse_import' then
  select * into batch from infra.import_batches where context_id=c and id=entry_id for update;
  perform infra.version(batch.version,d);
  select * into active_scope from infra.import_scopes where context_id=c and id=batch.scope_id for update;
  if active_scope.active_id is distinct from batch.id or batch.reversed_at is not null then
   raise exception using errcode='PT409',message='Somente o lote vigente pode ser revertido. Confira o histórico.';
  end if;
  update infra.import_batches set reversed_at=clock_timestamp(),reversed_by=auth.uid(),reversal_reason=infra.required(d,'reason',1000)
    where context_id=c and id=batch.id;
  update infra.import_scopes set active_id=batch.previous_id where context_id=c and id=active_scope.id;
  return jsonb_build_object('id',entry_id,'restored_id',batch.previous_id);
 end if;
 perform infra.require(a='import','Operação de histórico indisponível.');
 validated:=infra.import_preview(c,d);
 if (validated->>'valid')::boolean is not true then
  raise exception using errcode='PT409',message=coalesce(validated->'errors'->0->>'message','Refaça a prévia.');
 end if;
 duplicate:=(validated->>'duplicate_id')::uuid;
 if duplicate is not null then
  select * into strict batch from infra.import_batches where context_id=c and id=duplicate;
 else
  if validated->>'digest' is distinct from d->>'digest' then
   raise exception using errcode='PT409',message='A prévia ou a cobertura mudou. Confira o resumo antes de confirmar.';
  end if;
  perform 1 from infra.files where context_id=c and id=fid and created_by=auth.uid() and invite_id is null
    and not restricted and kind='history' and confirmed_at is null and created_at>now()-interval '24 hours' for update;
  perform infra.require(found,'Anexe o arquivo-fonte ao lote antes de confirmar.');
  insert into infra.import_scopes(context_id,edition,metric,unit,coverage,start_on,end_on)
   values(c,(validated->>'edition')::int,validated->>'metric',validated->>'unit',validated->>'coverage',
     (validated->>'start_on')::date,(validated->>'end_on')::date)
   on conflict(context_id,edition,metric,unit,coverage,start_on,end_on) do nothing;
  select * into strict active_scope from infra.import_scopes s where s.context_id=c and s.edition=(validated->>'edition')::int
    and s.metric=validated->>'metric' and s.unit=validated->>'unit' and s.coverage=validated->>'coverage'
    and s.start_on=(validated->>'start_on')::date and s.end_on=(validated->>'end_on')::date for update;
  prior:=active_scope.active_id;
  perform infra.require(prior is not distinct from (validated->'previous'->>'id')::uuid,'Confira a cobertura vigente.');
  select coalesce(max(version),0)+1 into version_no from infra.import_batches where context_id=c and scope_id=active_scope.id;
  insert into infra.import_batches(context_id,scope_id,version,previous_id,source,source_key,file_id,granularity,reason,
      content_hash,digest,line_count,subtotal,total,remaining)
   values(c,active_scope.id,version_no,prior,validated->>'source',validated->>'source_key',fid,validated->>'granularity',
      validated->>'reason',decode(validated->>'content_hash','hex'),decode(validated->>'digest','hex'),
      (validated->>'count')::int,(validated->>'subtotal')::numeric,(validated->>'total')::numeric,(validated->>'remaining')::numeric)
    returning * into batch;
  insert into infra.import_rows(context_id,batch_id,line_no,reference,date,label,value,
      source_discipline,source_supplier,discipline_id,supplier_id)
   select c,batch.id,(x->>'row')::int,x->>'reference',(x->>'date')::date,x->>'label',(x->>'value')::numeric,
     x->>'discipline',x->>'supplier',(x->>'discipline_id')::uuid,(x->>'supplier_id')::uuid
   from jsonb_array_elements(validated->'rows') x;
  update infra.files set import_id=batch.id,confirmed_at=clock_timestamp() where context_id=c and id=fid;
  select sum(value) into computed from infra.history_effective(c,batch.id);
  perform infra.require(computed=batch.total,'As parcelas não conciliam com o total da cobertura.');
  update infra.import_scopes set active_id=batch.id where context_id=c and id=active_scope.id;
 end if;
 return jsonb_build_object('id',batch.id,'version',batch.version,'duplicate',duplicate is not null,'total',batch.total,'remaining',batch.remaining);
end $$;

-- Calendar-only sources retain the original civil day. A date-time filter
-- is converted to the fair's local day before comparing calendar coverage.
create function infra.history_bound(v text) returns date language sql stable strict set search_path='' as $$
 select case when length(v)=10 then infra.import_day(v)
  else ((v::timestamptz) at time zone 'America/Sao_Paulo')::date end
$$;

create function infra.history_list(c uuid,f jsonb)
returns table(id uuid,scope_id uuid,version integer,previous_id uuid,edition integer,metric text,unit text,
 coverage text,start_on date,end_on date,granularity text,source text,source_key text,file_id uuid,state text,
 "count" integer,subtotal numeric,total numeric,remaining numeric,author text,author_id uuid,at timestamptz,
 reason text,reversed_at timestamptz,reversal_reason text,reversed_by uuid)
language sql stable set search_path='' as $$
 select b.id,b.scope_id,b.version,b.previous_id,s.edition,s.metric,s.unit,s.coverage,s.start_on,s.end_on,b.granularity,
   b.source,b.source_key,b.file_id,
   case when b.reversed_at is not null then 'reversed' when s.active_id=b.id then 'active' else 'superseded' end,
   b.line_count,b.subtotal,b.total,b.remaining,person.nome_exibicao,b.author,b.at,b.reason,b.reversed_at,b.reversal_reason,b.reversed_by
 from infra.import_scopes s join infra.import_batches b on b.context_id=c and b.scope_id=s.id
 join infra.contexts x on x.id=c left join public.org_members person on person.org_id=x.org_id and person.user_id=b.author
 where s.context_id=c
  and (f->>'id' is null or b.id=(f->>'id')::uuid)
  and (f->>'scope_id' is null or s.id=(f->>'scope_id')::uuid)
  and (f->>'edition' is null or s.edition=(f->>'edition')::int)
  and (f->>'metric' is null or s.metric=f->>'metric')
  and (f->>'unit' is null or s.unit=f->>'unit')
  and (f->>'coverage' is null or s.coverage=upper(btrim(f->>'coverage')))
  and (f->>'from' is null or s.end_on>infra.history_bound(f->>'from'))
  and (f->>'to' is null or s.start_on<infra.history_bound(f->>'to'))
  and (f->>'q' is null or concat_ws(' ',b.source,b.source_key,s.coverage,s.metric,s.unit) ilike '%'||(f->>'q')||'%')
$$;

create function infra.history_totals(c uuid,f jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare lo date:=coalesce(infra.history_bound(f->>'from'),'-infinity');
 hi date:=coalesce(infra.history_bound(f->>'to'),'infinity');
begin
 perform infra.authorize(c,'cost');
 perform infra.require(lo<=hi,'Confira o intervalo de leitura histórica.');
 return (with applicable as (
    select b.*,b.start_on>=lo and b.end_on<=hi whole_period
    from infra.history_list(c,f) b where b.state='active'
   ), pieces as materialized (
    select x.edition,x.metric,x.unit,x.remaining,x.granularity='aggregate' or x.remaining>0 partial,
      case when x.whole_period then x.total
       when x.granularity<>'aggregate' and x.remaining=0 then
        coalesce((select sum(r.value) from infra.history_effective(c,x.id) r where r.date>=lo and r.date<hi),0)
       end reported
     from applicable x
   ), grouped as (
    select p.edition,p.metric,p.unit,sum(p.reported) total,count(*) as groups,
      sum(p.remaining) remaining,bool_or(p.partial) partial
    from pieces p where p.reported is not null group by p.edition,p.metric,p.unit
   )
   select jsonb_build_object('totals',coalesce((select jsonb_agg(g order by g.edition,g.metric,g.unit) from grouped g),'[]'),
      'excluded',(select count(*) from pieces where reported is null)));
end $$;

create function infra.history(c uuid,f jsonb,r text[]) returns jsonb
language plpgsql stable set search_path='' as $$
declare action text:=coalesce(f->>'mode','list');i uuid:=(f->>'id')::uuid;batch record;
begin
 perform infra.authorize(c,'cost');
 if action='model' then return infra.history_model(c);
 elsif action='preview' then return infra.import_preview(c,f)-'content_hash';
 elsif action='batch' then
  select * into batch from infra.history_list(c,jsonb_build_object('id',i)) where id=i;
  perform infra.require(found,'Lote indisponível nesta edição.');
  return to_jsonb(batch)||jsonb_build_object(
    'rows',(select jsonb_agg(jsonb_build_object('row',x.line_no,'reference',x.reference,'date',x.date,'label',x.label,
       'value',x.value,'discipline',x.source_discipline,'supplier',x.source_supplier,'discipline_id',x.discipline_id,
       'supplier_id',x.supplier_id) order by x.line_no) from infra.import_rows x where x.context_id=c and x.batch_id=i),
    'effective',(select jsonb_agg(to_jsonb(e)||jsonb_build_object('discipline',di.label,'supplier',sp.name)
       order by aggregate desc,e.date,e.reference) from infra.history_effective(c,i) e
      left join infra.disciplines di on di.context_id=c and di.id=e.discipline_id
      left join infra.suppliers sp on sp.context_id=c and sp.id=e.supplier_id),
    'history',(select jsonb_agg(h order by h.version desc) from infra.history_list(c,jsonb_build_object('scope_id',batch.scope_id)) h));
 elsif action='list' then
  return (with list as materialized (
     select * from infra.history_list(c,f) b where coalesce(f->>'state','active')='all' or b.state=coalesce(f->>'state','active')
    ), page as (
     select * from list order by at desc,id limit least(100,coalesce((f->>'limit')::int,30)) offset coalesce((f->>'offset')::int,0)
    )
    select jsonb_build_object('total',(select count(*) from list),
      'rows',coalesce((select jsonb_agg(p order by p.at desc,p.id) from page p),'[]'))||infra.history_totals(c,f));
 end if;
 raise exception 'Selecione a leitura do histórico.';
end $$;
select infra.seal();


-- Orders carried into the interval count while pending. Later returns and
-- receipts may not rewrite the balance seen at an earlier cutoff.
create function infra.procurement_scope(c uuid,f jsonb)
returns table(id uuid,document text,supplier_id uuid,supplier text,work_id uuid,sector text,created_at timestamptz,
 due date,lines bigint,pending bigint,late boolean,remaining text)
language sql stable set search_path='' as $$
 with bounds as (
   select coalesce((f->>'from')::timestamptz,'-infinity') lo,coalesce((f->>'to')::timestamptz,'infinity') hi
 ), details as (
   select x.order_id,x.id,x.outstanding,cat.unit from bounds b cross join lateral infra.line_supply(c,b.hi) x
    join infra.items it on it.context_id=c and it.id=x.item_id
    join infra.item_catalog cat on cat.context_id=c and cat.id=it.catalog_id
 ), by_unit as (
   select order_id,unit,count(*) lines,count(*) filter(where outstanding>0) pending,sum(outstanding) shortage
   from details group by order_id,unit
 ), supply as (
   select u.order_id,sum(u.lines)::bigint lines,sum(u.pending)::bigint pending,
     string_agg(replace(trim_scale(u.shortage)::text,'.',',')||' '||u.unit,' · ' order by u.unit) filter(where u.shortage>0) remaining
   from by_unit u group by u.order_id
 ), activity as (
   select l.order_id,max(greatest(r.at,p.at)) latest
   from bounds b join infra.receipts r on r.context_id=c and r.at<b.hi
   join infra.order_items l on l.context_id=c and l.id=r.order_item_id
   left join infra.purchase_returns p on p.context_id=c and p.receipt_id=r.id and p.at<b.hi
   group by l.order_id
 )
 select o.id,o.document,o.supplier_id,s.name,o.work_id,coalesce(w.sector,loc.sector),o.created_at,o.due,
    x.lines,x.pending,x.pending>0 and o.due<(least(b.hi-interval '1 microsecond',statement_timestamp()) at time zone 'America/Sao_Paulo')::date,x.remaining
  from infra.orders o cross join bounds b join supply x on x.order_id=o.id
   join infra.suppliers s on s.context_id=c and s.id=o.supplier_id
   left join activity a on a.order_id=o.id
   left join infra.works w on w.context_id=c and w.id=o.work_id
   left join infra.requests t on t.context_id=c and t.id=o.request_id
   left join infra.locations loc on loc.context_id=c and loc.id=t.location_id
  where o.context_id=c and o.created_at<b.hi and (x.pending>0 or a.latest>=b.lo or o.created_at>=b.lo)
   and (f->>'sector' is null or coalesce(w.sector,loc.sector,case when t.id is not null then 'A conferir' end)=f->>'sector')
$$;

create function infra.prevention_scope(c uuid,f jsonb)
returns table(id uuid,work_id uuid,title text,sector text,supplier_id uuid,requirement_id uuid,status text,blocking boolean,warning boolean)
language sql stable set search_path='' as $$
 with active as (select w.id,w.title,w.sector from infra.work_list(c,f) w where w.state not in ('done','cancelled'))
 select coalesce(z.submission_id,z.requirement_id,w.id),w.id,w.title,w.sector,z.supplier_id,z.requirement_id,z.status,z.blocking,z.warning
   from active w left join infra.requirement_status(c,null,infra.today()) z on z.work_id=w.id
$$;

-- Aggregate exactly the rows used by each source view. No private documents,
-- supplier contacts or individual historical import records leave this projection.
create function infra.portfolio(c uuid,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare result jsonb:='{}'; x jsonb; g jsonb:=jsonb_build_object('sector',f->>'sector','from',f->>'from','to',f->>'to');
 lo timestamptz:=coalesce((f->>'from')::timestamptz,'-infinity'); hi timestamptz:=coalesce((f->>'to')::timestamptz,'infinity');
begin
 perform infra.require(lo<hi,'Revise o início e o fim do período.');
 select jsonb_build_object('active',count(*) filter(where state not in ('done','cancelled')),
   'total',count(*),'measured',count(progress) filter(where state<>'cancelled'),
   'progress',avg(progress) filter(where state<>'cancelled'),
   'critical',count(*) filter(where critical),'overdue',count(*) filter(where issues && array['overdue','milestone']),
   'collection',count(*) filter(where collection in ('checking','pending'))) into x from infra.work_list(c,g);
 result:=jsonb_build_object('portfolio',x);
 if 'cost'=any(r) then
   x:=infra.financial(c,g);
   result:=result||jsonb_build_object('finance',x-array['ledger','lines','budgets','commitments']);
 end if;
 if r && array['coord','stock','audit','cost'] then
   select jsonb_build_object('open',count(*) filter(where o.pending>0),'late',count(*) filter(where o.late),
      'orders',count(*),'suppliers',count(distinct o.supplier_id)) into x
    from infra.procurement_scope(c,g) o;
   result:=result||jsonb_build_object('procurement',x);
 end if;
 if r && array['coord','technical','audit'] then
   x:=infra.energy_data(c,g||'{"limit":1}',r)-array['rows','total'];
   result:=result||jsonb_build_object('power',x||jsonb_build_object(
    'undeclared',(x->>'eligible')::bigint-(x->>'complete')::bigint,'unplanned',x->'plans_missing',
    'shortage',(select coalesce(sum(missing),0) from infra.meter_coverage(c,lo,hi,f->>'sector'))));
 end if;
 if 'safety'=any(r) then
   with relevant as materialized (select * from infra.prevention_scope(c,g))
   select jsonb_build_object('pending',count(*) filter(where status not in ('approved','expired')),
    'expired',count(*) filter(where status='expired'),'rejected',count(*) filter(where status='rejected'),
    'warning',count(*) filter(where warning),'approved',count(*) filter(where status='approved'),
    'undefined',count(*) filter(where status is null),'applicable',count(status)) into x from relevant;
   result:=result||jsonb_build_object('prevention',x);
 end if;
 if r && array['office','issue'] then
   result:=result||jsonb_build_object('office',infra.letter_read(c,'letters',g||'{"limit":1}')->'counts');
 end if;
 return result;
end $$;
select infra.seal();

-- Report cells are typed totals, dates in the park time zone and short
-- operational labels. The client must still neutralize spreadsheet formulas
-- when serializing text and check the revision between successive pages.
create function infra.report_time(v timestamptz) returns text language sql stable strict set search_path='' as $$
 select to_char(v at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI:SS')
$$;
create function infra.report_day(v date) returns text language sql stable strict set search_path='' as $$
 select to_char(v::timestamp,'DD/MM/YYYY')
$$;
create function infra.report_label(group_key text,k text) returns text language sql immutable strict set search_path='' as $$
 select coalesce((case group_key
   when 'service' then '{"energy":"Ligação de energia","fault":"Falha em ligação existente","water":"Água ou torneira","sewage":"Esgoto","maintenance":"Manutenção","other":"Outro atendimento"}'
   when 'priority' then '{"0":"Normal","1":"Alta","2":"Urgente"}'
   when 'request' then '{"received":"Recebida","queued":"Na fila","assigned":"Atribuída","working":"Em atendimento","exhibitor":"Aguardando expositor","internal":"Aguardando Infraestrutura","done":"Concluída","refused":"Recusada","cancelled":"Cancelada","merged":"Consolidada"}'
   when 'reason' then '{"access":"Acesso bloqueado","cabling":"Cabeamento","not_ready":"Estande em preparação","absent":"Responsável ausente","material":"Falta de material","technical":"Condição técnica","internal_access":"Acesso da feira","other":"Outro motivo"}'
   when 'work' then '{"planned":"Planejada","running":"Em andamento","material":"Aguardando material","supplier":"Aguardando fornecedor","paused":"Pausada","done":"Concluída","cancelled":"Cancelada"}'
   when 'mode' then '{"temporary":"Provisória","permanent":"Permanente","recurring":"Recorrente"}'
   when 'issue' then '{"safety":"Segurança","access":"Acesso","operation":"Operação","material":"Material","supplier":"Fornecedor","paused":"Pausa","overdue":"Atraso","milestone":"Marco vencido","unassigned":"Sem executor"}'
   when 'collection' then '{"pending":"A recolher","checking":"Em conferência","done":"Recolhido"}'
   when 'finance' then '{"allocation":"Rateio","expense":"Gasto próprio","receipt":"Recebimento","reverse":"Estorno","historical":"Histórico","return":"Devolução"}'
   when 'loan' then '{"draft":"Em preparação","issued":"Em custódia","closed":"Encerrado","cancelled":"Cancelado"}'
   when 'load' then '{"pending":"Sem declaração","prepared":"Convite preparado","manual":"Compartilhamento manual","viewed":"Visto","draft":"Rascunho","submitted":"Recebida","review":"Em análise","accepted":"Aceita","rectify":"Retificação solicitada"}'
   when 'requirement' then '{"no_provider":"Sem prestador","missing":"Faltante","expired":"Vencido","future":"Vigência futura","review":"Em revisão","approved":"Aprovado","rejected":"Recusado"}'
   when 'letter' then '{"draft":"Minuta","review":"Em revisão","numbering":"Aguardando número","signature":"Aguardando assinatura","signed":"Assinado","issued":"Emitido","sent":"Enviado sem resposta","answered":"Respondido","closed":"Encerrado","cancelled":"Cancelado"}'
 end)::jsonb->>k,'A conferir')
$$;

create function infra.report_service_rows(c uuid,f jsonb,r text[])
returns table(id uuid,link text,cells jsonb,ordinal bigint)
language plpgsql stable set search_path='' as $$
#variable_conflict use_column
declare kind text:=f->>'section';
begin
 if kind in ('received','completed','cohort_done','pending','total') then
  return query
  select t.id,t.link,jsonb_build_array(t.protocol,t.sector,infra.report_label('service',t.service),
    infra.report_label('priority',t.priority::text),infra.report_label('request',t.at_cutoff),infra.report_time(t.created_at),
    case when t.at_cutoff='done' then infra.report_time(t.ended) end,
    case when t.at_cutoff='done' then extract(epoch from t.ended-t.created_at) end)
    ||case when kind='pending' then jsonb_build_array(
    (select team.name from infra.visits v join infra.teams team on team.context_id=c and team.id=v.team_id
      where v.context_id=c and v.request_id=t.id and v.dispatched_at<t.hi
        and (v.finished_at is null or v.finished_at>=t.hi) order by v.dispatched_at desc,v.id limit 1)) else '[]'::jsonb end,
   row_number() over(order by case when kind in ('completed','total') then t.ended else t.created_at end desc,t.id)
  from infra.report_requests(c,f,r) t
  where case kind when 'received' then t.in_cohort when 'cohort_done' then t.in_cohort and t.at_cutoff='done'
   when 'pending' then t.at_cutoff not in ('done','refused','cancelled') else t.at_cutoff='done' and t.ended>=t.lo end;
 elsif kind='consolidated' then
  return query
  select x.id,t.link,jsonb_build_array(t.protocol,t.sector,infra.report_label('service',t.service),x.kind,
   infra.report_time(x.created_at)),row_number() over(order by x.created_at desc,x.id)
  from infra.report_requests(c,f,r) t join infra.consolidations(c) x on x.request_id=t.id
   where x.created_at>=t.lo and x.created_at<t.hi;
 elsif kind='peak_queue' then
  -- Resolve ties at the start of the interval first. All arrivals and
  -- departures at an instant apply together, before measuring its new depth.
  return query
  with passages as materialized (
   select q.*,t.link,t.protocol,t.sector,t.service,t.lo,t.hi from infra.report_requests(c,f,r) t
   join infra.queue_entries q on q.context_id=c and q.request_id=t.id
    where q.entered_at<t.hi and (q.left_at is null or q.left_at>=t.lo)
  ), movements as (
   select entered_at at,1 delta from passages where entered_at>=lo
   union all select left_at,-1 from passages where left_at<hi
  ), peak as (
   select at from (
    select null::timestamptz at,0::bigint gain
    union all select at,sum(delta) over(order by at) from movements
   ) points order by gain desc,at nulls first limit 1
  )
  select q.id,q.link,jsonb_build_array(q.protocol,q.sector,infra.report_label('service',q.service),
     infra.report_label('priority',q.priority::text),q.sequence,infra.report_time(q.entered_at),
     infra.report_time(coalesce(z.at,q.lo)),extract(epoch from coalesce(z.at,q.lo)-q.entered_at)),
    row_number() over(order by q.service,q.priority desc,q.sequence,q.id)
   from passages q cross join peak z where case when z.at is null then q.entered_at<q.lo
     else q.entered_at<=z.at and (q.left_at is null or q.left_at>z.at) end;
 elsif kind in ('queue','initial_queue','waiting') then
  return query
  select q.id,t.link,jsonb_build_array(t.protocol,t.sector,infra.report_label('service',t.service),
     infra.report_label('priority',q.priority::text),q.sequence,infra.report_time(q.entered_at),
     case when kind='waiting' then infra.report_time(q.left_at) end,
     extract(epoch from (case kind when 'waiting' then q.left_at when 'initial_queue' then t.lo else t.hi end)-q.entered_at)),
    row_number() over(order by t.service,q.priority desc,q.sequence,q.id)
  from infra.report_requests(c,f,r) t join infra.queue_entries q on q.context_id=c and q.request_id=t.id and q.entered_at<t.hi
   where case kind when 'waiting' then q.left_at>=t.lo and q.left_at<t.hi
    when 'initial_queue' then q.entered_at<t.lo and (q.left_at is null or q.left_at>=t.lo)
    else q.left_at is null or q.left_at>=t.hi end;
 elsif kind in ('exhibitor','internal') then
  return query
  select e.id,t.link,jsonb_build_array(t.protocol,t.sector,infra.report_label('service',t.service),
    infra.report_label('reason',e.cause),infra.report_time(e.at),infra.report_time(x.at),extract(epoch from x.at-e.at)),
   row_number() over(order by x.at desc,e.id)
  from infra.report_requests(c,f,r) t join infra.request_events e on e.context_id=c and e.request_id=t.id
   join lateral(select a.at from infra.request_events a where a.context_id=c and a.request_id=e.request_id and a.at>e.at
     and a.at<t.hi and a.previous_state=e.state and a.state<>e.state order by a.at limit 1)x on true
   where e.action='finish' and e.state=kind and x.at>=t.lo;
 else
  return query
  with actual as (
    select v.id,t.id ticket,t.protocol,t.link,t.sector,t.service,t.created_at,t.lo,t.hi,b.name,
     v.arrived_at,case when v.started_at<t.hi then v.started_at end started_at,
     case when v.finished_at<t.hi then v.finished_at end finished_at,
     case when v.finished_at<t.hi then v.outcome end outcome,
     case when v.finished_at<t.hi and v.outcome in ('exhibitor','internal') then v.cause end cause,
     row_number() over(partition by t.id order by v.arrived_at,v.id) attempt,
     count(*) over(partition by t.id) visits
    from infra.report_requests(c,f,r) t join infra.visits v on v.context_id=c and v.request_id=t.id and v.arrived_at<t.hi
     join infra.teams b on b.context_id=c and b.id=v.team_id
  )
  select a.id,a.link,jsonb_build_array(a.protocol,a.sector,infra.report_label('service',a.service),a.name,a.attempt,
    infra.report_time(a.arrived_at),infra.report_time(a.finished_at),infra.report_label('request',coalesce(a.outcome,'working')),
    infra.report_label('reason',a.cause),case when a.attempt=1 then extract(epoch from a.arrived_at-a.created_at) end,
    extract(epoch from a.finished_at-coalesce(a.started_at,a.arrived_at))),
    row_number() over(order by a.arrived_at desc,a.id)
   from actual a where (f->>'team' is null or a.name=f->>'team') and case kind
     when 'visits' then a.arrived_at>=a.lo
     when 'returns' then a.attempt>1 and a.arrived_at>=a.lo and a.attempt=a.visits
     when 'first' then a.attempt=1 and a.arrived_at>=a.lo
     when 'first_closed' then a.attempt=1 and a.finished_at>=a.lo
     when 'first_resolved' then a.attempt=1 and a.finished_at>=a.lo and a.outcome='done'
     when 'service' then a.finished_at>=a.lo
     when 'reasons' then a.finished_at>=a.lo and a.cause is not null and (f->>'cause' is null or a.cause=f->>'cause')
     else false end;
 end if;
end $$;

create function infra.report_resource_rows(c uuid,f jsonb,r text[])
returns table(id uuid,link text,cells jsonb,ordinal bigint)
language plpgsql stable set search_path='' as $$
#variable_conflict use_column
declare kind text:=f->>'section'; part text:=coalesce(f->>'subset','all');
 g jsonb:=jsonb_build_object('sector',f->>'sector','from',f->>'from','to',f->>'to');
 lo timestamptz:=coalesce((f->>'from')::timestamptz,'-infinity');
 hi timestamptz:=coalesce((f->>'to')::timestamptz,'infinity');
begin
 if kind='portfolio' then
  return query
  select w.id,'obras/'||w.id,jsonb_build_array(w.title,w.sector,w.discipline,infra.report_label('mode',w.mode),
    infra.report_label('work',w.state),infra.report_day(w.due),w.progress,infra.report_label('collection',w.collection),
    (select string_agg(infra.report_label('issue',flag),', ' order by n) from unnest(w.issues) with ordinality t(flag,n)),
    w.next_step,case when r && array['coord','technical','audit'] then w.owner_name end,w.action_needed),
    row_number() over(order by w.critical desc,w.due,w.updated_at desc,w.id)
   from infra.work_list(c,g) w where case part
    when 'active' then w.state not in ('done','cancelled') when 'critical' then w.critical
    when 'overdue' then w.issues && array['milestone','overdue']
    when 'measured' then w.state<>'cancelled' and w.progress is not null
    when 'collection' then w.collection in ('checking','pending') else true end;
 elsif kind='milestones' then
  return query
  with active as materialized(select * from infra.work_list(c,g)), steps as (
   select m.id,w.id wid,w.title,w.sector,m.title label,case when m.mandatory then 'Obrigatório' else 'Opcional' end category,
     m.due,m.completed_on,m.weight,m.progress,null::text unit,null::numeric planned,null::numeric applied,null::numeric deferred
    from active w join infra.milestones m on m.context_id=c and m.work_id=w.id
   union all
   select s.id,w.id,w.title,w.sector,s.place,'Trecho',w.due,null,null,round(s.applied/s.planned*100,3),s.unit,s.planned,s.applied,s.deferred
    from active w join infra.paint_sections s on s.context_id=c and s.work_id=w.id
   union all
   select p.id,w.id,w.title,w.sector,b.criterion,'Medição direta',w.due,p.reference_date,null,p.current_value,null,null,null,null
    from active w join infra.works b on b.context_id=c and b.id=w.id and b.method='direct'
     join infra.progress_entries p on p.context_id=c and p.work_id=w.id and p.milestone_id is null
     where p.reference_date::timestamp at time zone 'America/Sao_Paulo'>=lo and p.reference_date::timestamp at time zone 'America/Sao_Paulo'<hi
  )
  select s.id,'obras/'||s.wid,jsonb_build_array(s.title,s.sector,s.label,s.category,infra.report_day(s.due),
    infra.report_day(s.completed_on),s.weight,s.progress,s.unit,s.planned,s.applied,s.deferred,s.planned-s.applied),
   row_number() over(order by s.title,s.wid,s.due,s.label,s.id) from steps s;
 elsif kind='procurement' then
  return query
  select o.id,'materiais'::text,jsonb_build_array(o.document,o.supplier,o.sector,infra.report_time(o.created_at),infra.report_day(o.due),
     o.lines,o.pending,o.remaining,case when o.late then 'Em atraso' when o.pending>0 then 'Em aberto' else 'Recebido' end),
    row_number() over(order by o.late desc,o.due,o.id)
   from infra.procurement_scope(c,g) o
   where case part when 'open' then o.pending>0 when 'late' then o.late else true end;
 elsif kind='stock' then
  return query
  select x.id,'materiais'::text,jsonb_build_array(x.code,x.label,x.specification,x.unit,x.needed,x.received,x.consumed,
     x.physical,x.reserved,x.free,x.field,x.installed,x.collected,x.loaned,x.overdue,x.damaged,x.lost,
     case when x.expected_depots=0 or x.covered<x.expected_depots then 'Parcial' else 'Completa' end,
     x.outstanding,greatest(0,x.needed-x.outstanding-x.free)),
     row_number() over(order by (x.needed>0) desc,(x.overdue>0) desc,x.category,x.label,x.code,x.id)
    from infra.stock_totals(c,g||jsonb_build_object('unit',f->>'unit')) x where case part
     when 'short' then x.needed>0 when 'overdue' then x.overdue>0
     when 'field' then x.field+x.installed+x.loaned>0 when 'uncounted' then x.covered<x.expected_depots or x.expected_depots=0
     else true end;
 elsif kind='loans' then
  return query
  with selected as (
   select h.*,coalesce(w.sector,loc.sector,site.sector) sector,
     case when h.closed_at<hi then h.state when h.issued_at<hi then 'issued' else 'draft' end at_cutoff
   from infra.loans h left join infra.works w on w.context_id=c and w.id=h.work_id
    left join infra.requests t on t.context_id=c and t.id=h.request_id
    left join infra.locations site on site.context_id=c and site.id=t.location_id
    left join infra.locations loc on loc.context_id=c and loc.id=h.location_id
   where h.context_id=c and h.created_at<hi and (h.closed_at is null or h.closed_at>=lo)
    and (f->>'sector' is null or coalesce(w.sector,loc.sector,site.sector)=f->>'sector')
  ), returned as (
   select loan_item_id,sum(quantity) resolved,sum(quantity) filter(where condition<>'lost') physical,
    sum(quantity) filter(where condition='damaged') damaged,sum(quantity) filter(where condition='lost') lost
    from infra.loan_returns where context_id=c and at<hi group by loan_item_id
  ), details as (
   select li.id,h.id loan_id,h.code,h.sector,h.due_at,h.at_cutoff,sku.code item_code,cat.label,cat.unit,
    case when h.issued_at<hi then h.issued_at end issued_at,li.quantity,v.physical,v.damaged,v.lost,
    case when h.at_cutoff='issued' then li.quantity-coalesce(v.resolved,0) else 0 end custody
    from selected h join infra.loan_items li on li.context_id=c and li.loan_id=h.id
     join infra.items sku on sku.context_id=c and sku.id=li.item_id
     join infra.item_catalog cat on cat.context_id=c and cat.id=sku.catalog_id
     left join returned v on v.loan_item_id=li.id
  )
  select d.id,'materiais/emprestimos/'||d.loan_id,jsonb_build_array(d.code,d.sector,d.item_code,d.label,d.unit,
      infra.report_time(d.issued_at),infra.report_time(d.due_at),d.quantity,coalesce(d.physical,0),coalesce(d.damaged,0),
      coalesce(d.lost,0),d.custody,case when d.custody>0 and d.due_at<least(hi,(f->>'as_of')::timestamptz,now()) then 'Em atraso'
      else infra.report_label('loan',d.at_cutoff) end),
    row_number() over(order by d.due_at,d.code,d.id)
   from details d where part='all' or (d.custody>0 and d.due_at<least(hi,(f->>'as_of')::timestamptz,now()));
 elsif kind='power' then
  return query
  select p.id,case when p.point_id is not null then 'energia' end,
    jsonb_build_array(p.code,p.sector,p.label,case when p.external then 'Externo' else 'Interno' end,
      case when p.conflict then 'Conferir responsável' when p.partial then 'Incompleta' else infra.report_label('load',p.load_state) end,
      p.watts,p.entries,p.approved,p.required_meters,p.installed,case when p.needs_plan then 'Sem plano' end),
    row_number() over(order by p.conflict desc,p.needs_plan desc,p.code,p.id)
   from infra.energy_sites(c,g,r) p
   left join infra.load_declarations d on d.context_id=c and d.point_id=p.point_id and d.id=p.latest_id
   where not p.stale and case part
    when 'undeclared' then d.accepted_at is null or p.partial
    when 'unplanned' then p.needs_plan when 'unmetered' then p.required_meters>p.installed
    when 'conflict' then p.conflict when 'complete' then d.accepted_at is not null and not p.partial
    else true end;
 elsif kind='shifts' then
  -- A schedule is not proof that the crew was free for the entire shift.
  -- Location and service narrow visits, never the unallocated shift hours.
  return query
  with work as (
   select v.shift_id,count(*) visits,count(*) filter(where v.outcome='done' and v.finished_at<t.hi) solved
    from infra.report_requests(c,f,r) t join infra.visits v on v.context_id=c and v.request_id=t.id
    where v.arrived_at>=t.lo and v.arrived_at<t.hi group by v.shift_id
  )
  select s.id,null::text,jsonb_build_array(b.name,case when b.specialty='all' then 'Multidisciplinar' else infra.report_label('service',b.specialty) end,
    infra.report_time(s.starts_at),infra.report_time(s.ends_at),
    round(extract(epoch from least(hi,s.ends_at)-greatest(lo,s.starts_at))/3600,3),
    coalesce(w.visits,0),coalesce(w.solved,0)),
    row_number() over(order by s.starts_at desc,b.name,s.id)
   from infra.shifts s join infra.teams b on b.context_id=c and b.id=s.team_id
   left join work w on w.shift_id=s.id
   where s.context_id=c and s.starts_at<hi and s.ends_at>lo
    and (not infra.field_only(r) or infra.team_member(c,s.id))
    and (f->>'service' is null or b.specialty in ('all',f->>'service') or w.visits>0);
 elsif kind='entries' then
  return query
  select p.id,'energia'::text,jsonb_build_array(l.code,e.code,l.sector,infra.report_time(e.starts_at),
    infra.report_time(e.ends_at),e.declared_w,case when e.approved_at is not null then 'Aprovada' else 'Em análise' end,
    case when e.requires_meter then e.meter_type else 'Dispensado' end),
    row_number() over(order by l.code,e.code,e.id)
   from infra.power_entries e join infra.service_points p on p.context_id=c and p.id=e.point_id
   join infra.locations l on l.context_id=c and l.id=p.location_id
   where e.context_id=c and infra.current_point(c,p.id) and e.starts_at<hi and e.ends_at>lo
    and (f->>'sector' is null or l.sector=f->>'sector')
    and (part='all' or (part='approved' and e.approved_at is not null) or (part='required' and e.requires_meter));
 elsif kind='readings' then
  -- Only the park's main supply and circuits. A reset or device change
  -- preserves a null interval, and a circuit is never added to its parent.
  return query
  select k.id,null::text,jsonb_build_array(n.code,n.sector,case n.kind when 'main' then 'Entrada principal' else 'Circuito' end,
    infra.report_time(k.previous_at),infra.report_time(k.at),k.kwh,k.delta,
    case k.issue when 'first' then 'Primeira leitura' when 'replacement' then 'Troca de aparelho'
      when 'reset' then 'Reinício' when 'gap' then 'Lacuna' else 'Intervalo válido' end),
    row_number() over(order by k.at desc,k.id)
   from infra.reading_intervals(c,null) k join infra.network_nodes n on n.context_id=c and n.id=k.node_id
   where k.at>=lo and k.at<hi and (f->>'sector' is null or n.sector=f->>'sector');
 elsif kind='networks' then
  return query
  select n.id,case when n.network='power' then 'energia' else 'hidraulica' end,
    jsonb_build_array(n.code,n.label,n.sector,
     case n.network when 'power' then 'Energia' when 'distribution' then 'Abastecimento'
      when 'hydrant_supply' then 'Hidrantes' when 'sewage' then 'Esgoto' end,
     n.condition,infra.report_day(n.maintenance_on),
     infra.report_day((select max(t.tested_on) from infra.hydraulic_tests t where t.context_id=c and t.node_id=n.id)),
     infra.report_day((select max(t.ends_on) from infra.licenses t where t.context_id=c and t.node_id=n.id))),
    row_number() over(order by n.network,n.code,n.id)
   from infra.network_nodes n where n.context_id=c and (f->>'sector' is null or n.sector=f->>'sector');
 elsif kind='meters' then
  -- The row identifies one real plan at the peak for a compatible type.
  -- Its figures cover all simultaneous entries of that type, not that plan.
  return query
  select ref.id,'energia'::text,jsonb_build_array(m.meter_type,infra.report_time(m.at_time),m.needed,m.reserved,
    m.installed,m.free,m.unavailable,m.missing),row_number() over(order by m.missing desc,m.meter_type)
   from infra.meter_coverage(c,lo,hi,f->>'sector') m
   join lateral(select e.id from infra.power_entries e join infra.service_points p on p.context_id=c and p.id=e.point_id
    join infra.locations l on l.context_id=c and l.id=p.location_id
    where e.context_id=c and e.requires_meter and e.meter_type=m.meter_type and e.starts_at<=m.at_time and m.at_time<e.ends_at
     and (f->>'sector' is null or l.sector=f->>'sector') and infra.current_point(c,p.id) order by e.id limit 1) ref on true
   where part='all' or m.missing>0;
 elsif kind='prevention' then
  return query
  select x.id,'obras/'||x.work_id,jsonb_build_array(x.title,x.sector,s.name,k.label,
    coalesce(infra.report_label('requirement',x.status),'Critérios a definir'),
    case when x.blocking then 'Impede mobilização' when x.warning then 'Conferir vigência' end),
    row_number() over(order by x.title,x.work_id,x.requirement_id,x.supplier_id,x.id)
   from infra.prevention_scope(c,g) x left join infra.suppliers s on s.context_id=c and s.id=x.supplier_id
    left join infra.requirements k on k.context_id=c and k.id=x.requirement_id
   where case part when 'all' then true when 'undefined' then x.status is null
    when 'pending' then x.status not in ('approved','expired') when 'warning' then x.warning
    when 'applicable' then x.status is not null else x.status=part end;
 end if;
end $$;

-- Reuse the same budget versions, open commitments and recognized ledger
-- as the cost screen. Paginate the executed lines once, after allocations.
create function infra.report_finance_page(c uuid,f jsonb,r text[],take int,skip_rows int)
returns jsonb language plpgsql stable set search_path='' as $$
declare part text:=coalesce(f->>'subset','all'); x jsonb; result jsonb;
begin
 x:=infra.financial(c,jsonb_build_object('sector',f->>'sector','from',f->>'from','to',f->>'to','offset',skip_rows));
 if part in ('study','approved','committed') then
  with rows as materialized (
   select b row_data from jsonb_array_elements(x->'budgets') b where b->>'kind'=part and (b->>'pos')::int=1
   union all select k from jsonb_array_elements(x->'commitments') k where part='committed' and (k->>'outstanding')::numeric>0
  ), page as (
   select row_data as v from rows order by row_data->>'competence' desc,row_data->>'id' limit take offset skip_rows
  )
  select jsonb_build_object('total',(select count(*) from rows),'rows',coalesce(jsonb_agg(
    jsonb_build_object('id',v->'id','link',case when v->>'work_id' is not null then 'obras/'||(v->>'work_id')
     when r && array['central','technical','audit'] then 'demandas/'||(v->>'request_id') end,
    'cells',case when part='committed' then jsonb_build_array(infra.report_day((v->>'competence')::date),
       v->>'label',v->>'supplier',v->>'document',v->'amount',v->'outstanding')
     else jsonb_build_array(infra.report_day((v->>'competence')::date),v->>'source',v->'version',v->'amount') end)
     order by v->>'competence' desc,v->>'id'),'[]')) into result from page;
 else
  select jsonb_build_object('total',x->'lines_count','rows',coalesce(jsonb_agg(jsonb_build_object(
    'id',v->'id','link',case when v->>'wid' is not null then 'obras/'||(v->>'wid')
      when r && array['central','technical','audit'] then 'demandas/'||(v->>'request_id') end,
    'cells',jsonb_build_array(infra.report_day((v->>'competence')::date),infra.report_label('finance',v->>'origin'),
       v->>'label',v->>'work',v->>'discipline',v->>'center',v->>'supplier',v->'amount')) order by n),'[]'))
   into result from jsonb_array_elements(x->'lines') with ordinality t(v,n) where n<=take;
 end if;
 return result;
end $$;
create function infra.report_lines(c uuid,f jsonb,r text[]) returns jsonb
language plpgsql stable set search_path='' as $$
declare kind text:=f->>'section'; part text:=coalesce(f->>'subset','all');
 cols text[]; units text; clock_label text; result jsonb; details jsonb;
 take int:=least(100,coalesce((f->>'limit')::int,30)); skip_rows int:=coalesce((f->>'offset')::int,0);
 permitted boolean; service_section boolean;
begin
 service_section:=kind=any(array['received','completed','cohort_done','pending','queue','initial_queue','peak_queue','waiting','total',
    'visits','returns','first','first_closed','first_resolved','service','exhibitor','internal','consolidated','reasons']);
 permitted:=case
   when service_section or kind in ('portfolio','milestones') then 'view'=any(r)
   when kind='procurement' then r && array['stock','coord','audit','cost']
   when kind='finance' then 'cost'=any(r)
   when kind='stock' then r && array['stock','adjust','coord','cost','technical','audit']
   when kind='loans' then r && array['stock','audit']
   when kind='shifts' then r && array['coord','technical','audit','field','central']
   when kind in ('power','entries','readings','networks') then r && array['coord','technical','audit']
   when kind='meters' then r && array['coord','technical','audit','stock']
   when kind='prevention' then 'safety'=any(r)
   when kind='office' then r && array['issue','office']
   else false end;
 if permitted is not true then raise exception using errcode='42501',message='Extrato indisponível para este perfil.'; end if;
 perform infra.require(take>0 and skip_rows>=0 and coalesce((f->>'from')::timestamptz,'-infinity')<coalesce((f->>'to')::timestamptz,'infinity'),
    'Confira o período e a página do extrato.');
 perform infra.require(part='all' or case kind
   when 'portfolio' then part in ('active','measured','critical','overdue','collection')
   when 'procurement' then part in ('open','late')
   when 'finance' then part in ('approved','study','committed','executed')
   when 'stock' then part in ('short','overdue','field','uncounted')
   when 'loans' then part='overdue'
   when 'power' then part in ('complete','undeclared','unplanned','unmetered','conflict')
   when 'entries' then part in ('approved','required')
   when 'meters' then part='shortage'
   when 'prevention' then part in ('applicable','pending','expired','rejected','warning','approved','undefined')
   when 'office' then part in ('draft','review','numbering','signature','signed','issued','sent','answered','closed','cancelled','overdue')
   else false end,'O recorte não pertence a este extrato.');
 if kind='reasons' and f->>'cause' is not null then
  perform infra.require(f->>'cause' in ('access','cabling','not_ready','absent','material','technical','internal_access','other'),'Confira a causa do retorno.');
 end if;
 case
 when kind in ('received','completed','cohort_done','pending','total') then
  cols:=array['Protocolo','Setor','Serviço','Prioridade','Situação no corte','Abertura','Conclusão','Tempo total (s)'];
  if kind='pending' then cols:=array_append(cols,'Equipe no corte'); end if;
  units:='Pedidos e segundos';
  clock_label:=case kind when 'received' then 'Abertura no período' when 'cohort_done' then 'Abertura no período e conclusão até o corte'
     when 'pending' then 'Pendências na data de corte' else 'Conclusão válida no período' end;
 when kind='consolidated' then
  cols:=array['Protocolo mantido','Setor','Serviço','Origem da consolidação','Entrada'];
  units:='Registros consolidados'; clock_label:='Data de entrada do contato adicional';
 when kind='peak_queue' then
  cols:=array['Protocolo','Setor','Serviço','Prioridade','Sequência','Entrada','Pico','Espera (s)'];
  units:='Passagens e segundos';clock_label:='Primeiro instante da maior fila simultânea no período';
 when kind in ('queue','initial_queue','waiting') then
  cols:=array['Protocolo','Setor','Serviço','Prioridade','Sequência','Entrada','Saída','Espera (s)'];
  units:='Passagens e segundos';
  clock_label:=case kind when 'queue' then 'Fila no corte' when 'initial_queue' then 'Saldo no início do período' else 'Saída da fila no período' end;
 when kind in ('exhibitor','internal') then
  cols:=array['Protocolo','Setor','Serviço','Causa','Impedimento','Retorno','Espera (s)'];
  units:='Impedimentos e segundos';clock_label:='Encerramento da espera no período';
 when service_section then
  cols:=array['Protocolo','Setor','Serviço','Equipe','Visita','Chegada','Encerramento','Resultado','Causa','Até a primeira chegada (s)','Atendimento (s)'];
  units:=case kind when 'returns' then 'Pedidos com retorno e segundos' else 'Visitas e segundos' end;
  clock_label:=case kind when 'visits' then 'Chegada no período' when 'returns' then 'Último retorno por pedido no período'
    when 'first' then 'Primeira chegada no período' when 'reasons' then 'Visita impedida encerrada no período'
    when 'service' then 'Encerramento no período' else 'Primeira visita encerrada no período' end;
 when kind='portfolio' then
  cols:=array['Obra','Setor','Disciplina','Modalidade','Situação','Prazo','Avanço (%)','Recolhimento','Exceções','Próximo marco','Responsável','Providência'];
  units:='Obras e percentual'; clock_label:='Obras com período de execução compatível';
 when kind='milestones' then
  cols:=array['Obra','Setor','Marco ou trecho','Tipo','Prazo','Conclusão ou medição','Peso (%)','Avanço (%)','Unidade','Previsto','Executado','Adiado','Saldo'];
  units:='Percentual e unidade do trecho';clock_label:='Etapas das obras no período e data de medição direta';
 when kind='procurement' then
  cols:=array['Pedido','Fornecedor','Setor','Pedido em','Prazo','Itens','Itens pendentes','Por receber','Situação'];
  units:='Pedidos e itens por unidade';clock_label:='Pedidos do período, pendências anteriores e entregas até o corte';
 when kind='finance' then
  cols:=case when part in ('approved','study') then array['Competência','Fonte','Versão','Valor (R$)']
    when part='committed' then array['Competência','Compromisso','Fornecedor','Documento','Original (R$)','Em aberto (R$)']
    else array['Competência','Origem','Lançamento','Obra','Disciplina','Centro','Fornecedor','Valor (R$)'] end;
  units:='BRL';clock_label:=case when part in ('study','approved','committed') then 'Posição de competência até o corte'
     else 'Competência do gasto reconhecido no período' end;
  result:=infra.report_finance_page(c,f,r,take,skip_rows);
 when kind='stock' then
  cols:=array['Código','Item','Especificação','Unidade','Falta','Recebido','Consumido','Físico apto','Reservado','Livre','Em campo','Instalado','Recolhido','Emprestado','Vencido','Avariado','Perdido','Contagem','Por receber','Reposição a avaliar'];
  units:='Unidade de cada variante';clock_label:='Movimentos no período e saldos no corte. Depósitos compartilhados entre setores';
 when kind='loans' then
  cols:=array['Termo','Setor','Código','Item','Unidade','Entrega','Vencimento','Quantidade','Recebido','Avaria','Perda','Com o tomador','Situação'];
  units:='Unidade por linha de termo';clock_label:='Termos no período e custódia no corte';
 when kind='power' then
  cols:=array['Ponto','Setor','Local','Implantação','Declaração','Declarado (W)','Entradas','Aprovadas','Medidores exigidos','Instalados','Plano'];
  units:='Pontos, watts, entradas e medidores';clock_label:='Ocupação vigente e entradas ativas no período';
 when kind='shifts' then
  cols:=array['Equipe','Especialidade','Início','Fim','Horas no período','Visitas','Com solução'];
  units:='Horas de equipe e visitas';clock_label:='Turnos previstos no período. Setor filtra as visitas pela chegada';
 when kind='entries' then
  cols:=array['Ponto','Entrada','Setor','Início','Fim','Previsão informada (W)','Análise','Medidor'];
  units:='Entradas e watts';clock_label:='Entradas que cruzam o período na ocupação vigente';
 when kind='readings' then
  cols:=array['Ponto','Setor','Tipo','Leitura anterior','Leitura','Acumulado (kWh)','Consumo (kWh)','Intervalo'];
  units:='kWh por ponto';clock_label:='Leitura final no período. Circuitos não se somam à entrada principal';
 when kind='networks' then
  cols:=array['Código','Ativo','Setor','Rede','Condição','Manutenção','Último ensaio','Outorga até'];
  units:='Ativos de rede';clock_label:='Cadastro vigente, independente da data de montagem';
 when kind='meters' then
  cols:=array['Tipo','Pico','Necessários','Reservados','Instalados','Livres','Indisponíveis','Faltam'];
  units:='Medidores por tipo';clock_label:='Maior falta simultânea por tipo no período';
 when kind='prevention' then
  cols:=array['Obra','Setor','Prestador','Requisito','Conferência','Efeito'];
  units:='Requisitos por frente e prestador';clock_label:='Obras no período e vigência documental hoje';
 when kind='office' then
  cols:=array['Ofício','Revisão','Órgão','Assunto','Data','Prazo','Situação','Atraso'];
  units:='Ofícios';clock_label:='Data do documento e situação atual';
  details:=infra.letter_read(c,'letters',jsonb_build_object('sector',f->>'sector','from',f->>'from','to',f->>'to',
     'state',part,'limit',take,'offset',skip_rows));
  select jsonb_build_object('total',details->'total','rows',coalesce(jsonb_agg(jsonb_build_object(
    'id',x->'id','link','oficios/'||(x->>'id'),'cells',jsonb_build_array(coalesce(x->>'number','Minuta'),x->'revision',
     x->>'agency',x->>'subject',infra.report_day((x->>'date')::date),infra.report_day((x->>'deadline')::date),
     infra.report_label('letter',x->>'state'),case when (x->>'overdue')::boolean then 'Em atraso' end)) order by n),'[]'))
    into result from jsonb_array_elements(details->'rows') with ordinality rows(x,n);
 end case;
 if result is null then
  with source_rows as (
   select * from infra.report_service_rows(c,f,r) where service_section
   union all select * from infra.report_resource_rows(c,f,r) where not service_section
  ), entries as materialized (
   -- Search exactly the authorized projection, never contacts or hidden notes.
   select * from source_rows x where f->>'q' is null
     or exists(select from jsonb_array_elements_text(x.cells) value
       where strpos(lower(value),lower(f->>'q'))>0)
  ), page as (select * from entries order by ordinal limit take offset skip_rows)
  select jsonb_build_object('total',(select count(*) from entries),
    'rows',coalesce(jsonb_agg(to_jsonb(p)-'ordinal' order by p.ordinal),'[]')) into result from page p;
 end if;
 return result||jsonb_build_object('columns',cols,'units',units,'clock',clock_label,'section',kind);
end $$;
select infra.seal();

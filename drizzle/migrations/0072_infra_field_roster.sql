-- Field schedules belong to Infrastructure. An external name is a roster note,
-- never an institutional identity or a grant to work on an assigned ticket.
alter table infra.teams
  alter column responsible drop not null,
  add column external_lead text,
  add constraint infra_team_named_lead check (
    num_nonnulls(responsible, external_lead) = 1
    and (external_lead is null or length(btrim(external_lead)) between 1 and 120)
  );
--> statement-breakpoint
alter table infra.shifts add column external_people text[] not null default '{}'
  check (cardinality(external_people) <= 40);
--> statement-breakpoint
create function infra.commission_roster(c uuid)
returns table(id uuid, label text, leadership boolean)
language sql stable set search_path = '' as $$
  select p.id, p.display_name,
    bool_or(r.relationship_role::text in ('principal', 'corresponsavel', 'copresidente'))
  from infra.contexts x
  join public.commissions u on u.org_id = x.org_id and u.is_active
    and u.slug in ('infraestrutura', 'infraestrutura-e-seguranca-do-trabalho')
  join public.commission_responsibles r on r.org_id = x.org_id and r.commission_id = u.id and r.active
  join public.commission_people p on p.org_id = x.org_id and p.id = r.person_id
  where x.id = c
  group by p.id, p.display_name
$$;
--> statement-breakpoint
create function infra.crew_person(c uuid, p uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists(select from infra.commission_roster(c) roster where roster.id = p)
$$;
--> statement-breakpoint
create or replace function infra.team_member(c uuid,s uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists(select from infra.team_members m
    join public.commission_people p on p.id=m.person_id and p.user_id=auth.uid()
    where m.context_id=c and m.shift_id=s and infra.crew_person(c,p.id))
$$;
--> statement-breakpoint
create or replace function infra.schedule(c uuid, a text, d jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  team uuid := (d->>'team_id')::uuid;
  lead_id uuid := (d->>'responsible')::uuid;
  lead_name text := nullif(btrim(d->>'external_lead'), '');
  shift uuid;
  people uuid[];
  person uuid;
  guests text[];
  external_input jsonb := coalesce(d->'external_people', '[]'::jsonb);
  since timestamptz := (d->>'starts_at')::timestamptz;
  until_time timestamptz := (d->>'ends_at')::timestamptz;
begin
  if a = 'location' then
    return jsonb_build_object('id', infra.register_location(c,d));
  end if;

  if a = 'team' then
    perform infra.require(num_nonnulls(lead_id, lead_name) = 1, 'Informe um responsável da comissão ou um nome externo.');
    if lead_id is not null then
      perform infra.require(infra.crew_person(c,lead_id), 'Selecione um responsável com vínculo ativo na Infraestrutura.');
    else
      perform infra.require(jsonb_typeof(d->'external_lead') = 'string' and length(lead_name) <= 120
        and lead_name !~ '[[:cntrl:]]', 'Confira o nome do responsável externo.');
    end if;
    insert into infra.teams(context_id,name,specialty,responsible,external_lead,contractor)
      values(c,infra.required(d,'name'),infra.required(d,'specialty'),lead_id,lead_name,d->>'contractor')
      returning id into team;
  else
    select responsible, external_lead into strict lead_id, lead_name
      from infra.teams where context_id=c and id=team for update;
  end if;

  if a = 'availability' then
    update infra.teams set available = (d->>'available')::boolean, version = version+1
      where context_id=c and id=team and version=(d->>'version')::int;
    perform infra.require(found,'Disponibilidade alterada. Confira o turno.');
  elsif a = 'shift' or since is not null or until_time is not null then
    perform infra.require(until_time > since, 'O término do turno deve ser posterior ao início.');
    -- Existing teams were locked above. This also serializes two new shifts
    -- for a unit staffed only by external people, without guessing identity by name.
    perform infra.require(not exists (
      select from infra.shifts s where s.context_id=c and s.team_id=team
        and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(since,until_time,'[)')
    ), 'Já existe um turno desta equipe neste horário.');
    perform infra.require(jsonb_typeof(external_input) = 'array','Confira os nomes de apoio externo.');
    perform infra.require(jsonb_array_length(external_input) <= 40 and not exists (
      select from jsonb_array_elements(external_input) entry
      where jsonb_typeof(entry) <> 'string' or length(btrim(entry #>> '{}')) not between 1 and 120
        or (entry #>> '{}') ~ '[[:cntrl:]]'
    ), 'Use até 40 nomes de apoio externo, com até 120 caracteres cada.');
    select array(
      select min(btrim(value)) from jsonb_array_elements_text(external_input)
      where lower(btrim(value)) is distinct from lower(lead_name)
      group by lower(btrim(value)) order by min(btrim(value))
    ) into guests;

    select array(select distinct id from (
      select lead_id as id where lead_id is not null
      union all select value::uuid from jsonb_array_elements_text(d->'people')
    ) chosen order by id) into people;
    foreach person in array people loop
      perform pg_advisory_xact_lock(hashtextextended('infra-person/'||person,0));
      perform infra.require(infra.crew_person(c,person), 'Integrante sem vínculo ativo na Infraestrutura.');
      perform infra.require(not exists(
        select from infra.team_members m join infra.shifts s on s.context_id=m.context_id and s.id=m.shift_id
        where m.person_id=person and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(since,until_time,'[)')
      ), 'Já existe uma escala para este horário.');
    end loop;
    insert into infra.shifts(context_id,team_id,starts_at,ends_at,external_people)
      values(c,team,since,until_time,guests) returning id into shift;
    insert into infra.team_members(context_id,shift_id,person_id) select c,shift,unnest(people);
  else
    perform infra.require(external_input='[]'::jsonb and coalesce(d->'people','[]'::jsonb)='[]'::jsonb,
      'Informe o período do turno para incluir integrantes.');
  end if;
  return jsonb_build_object('id',team,'shift_id',shift);
end $$;

--> statement-breakpoint
-- Keep dispatch eligibility for an external lead separate from field access, which
-- still requires an authenticated institutional member of the assigned shift.
create or replace function infra.advance(c uuid,a text,d jsonb,by_contact uuid default null) returns jsonb language plpgsql set search_path='' as $$
declare r infra.requests; old_state text; visit infra.visits; q infra.queue_entries; sh infra.shifts; loc infra.locations;
 seq bigint; why text:=nullif(btrim(d->>'cause'),''); note text:=nullif(btrim(d->>'reason'),''); response text;
 now_at timestamptz:=clock_timestamp(); old_priority smallint; result_state text:=d->>'outcome'; dest infra.requests;
 overridden boolean:=false;can_dispatch boolean:=by_contact is null and 'central'=any(infra.rights(c,auth.uid()));
begin
 if a='merge' then
  -- Lock both tickets in the same order when two operators reconcile at once.
  perform 1 from infra.requests where context_id=c and id in ((d->>'id')::uuid,(d->>'target')::uuid) order by id for update;
 end if;
 select * into r from infra.requests where context_id=c and id=(d->>'id')::uuid for update;
 perform infra.require(found,'Atendimento indisponível.');
 if by_contact is not null then
  perform infra.require(a='ready' and exists(select from infra.contacts where context_id=c and id=by_contact and request_id=r.id and main),'Acesso indisponível.');
 end if;
 if a='ready' and r.state='queued' and (d->>'version')::int=r.version-1 and
  (select e.action from infra.request_events e where e.context_id=c and e.request_id=r.id
   and e.action not in ('repeat','consolidated') order by e.at desc,e.id desc limit 1)='ready' then
   return jsonb_build_object('id',r.id,'version',r.version,'state',r.state);
 end if;
 perform infra.version(r.version,d);
 old_state:=r.state;old_priority:=r.priority;
 select * into visit from infra.visits where context_id=c and request_id=r.id and finished_at is null for update;
 if not can_dispatch and by_contact is null then
  perform infra.require(a in ('arrive','start','finish') and infra.mine(c,visit.shift_id) and
    exists(select from infra.shifts s where s.context_id=c and s.id=visit.shift_id and now_at>=s.starts_at and now_at<s.ends_at),'Atendimento fora da sua escala.');
 end if;
 select * into q from infra.queue_entries where context_id=c and request_id=r.id order by entered_at desc,id limit 1 for update;
 -- Arrival and impediments remain recordable after a source change. Starting
 -- or declaring success at an outdated destination requires a new check.
 if a='start' or (a='finish' and result_state='done') then
  perform infra.require(infra.check_location(c,r.location_id,r.occupancy_key),
   'A referência mudou. Confira o local e o responsável com a central.');
 end if;
 if a='reconcile' then
  perform infra.require(r.state='received','Apenas pedidos em triagem podem ser vinculados.');
  select * into strict loc from infra.locations where context_id=c and id=(d->>'location_id')::uuid;
  r.location_id:=loc.id; r.occupancy_key:=loc.occupancy_key; r.sector:=loc.sector;
  if d?'entry_code' then r.entry_code:=upper(nullif(btrim(d->>'entry_code'),'')); end if;
  perform infra.require(length(coalesce(r.entry_code,''))<=70,'Revise o código da entrada.');
  if d?'different' then r.different:=(d->>'different')::boolean; end if;
  note:=infra.required(d,'reason',500);
 elsif a='merge' then
  select * into dest from infra.requests where context_id=c and id=(d->>'target')::uuid for update;
  perform infra.require(found and r.id<>dest.id and dest.service=r.service and r.state='received' and dest.state not in ('cancelled','done','refused','merged')
   and not exists(select from infra.requests where context_id=c and merged_into=r.id),'Confira os dois protocolos.');
  if d?'target_version' then perform infra.version(dest.version,jsonb_build_object('version',d->'target_version'));end if;
  perform infra.require((r.location_id is null or (r.location_id=dest.location_id and r.occupancy_key is not distinct from dest.occupancy_key))
   and (r.service not in ('energy','fault') or r.entry_code is not distinct from dest.entry_code),
   'Os pedidos têm local, ocupação ou entrada diferentes. Confira cada ficha antes de consolidar.');
  perform infra.require(not r.different or (d->>'confirmed')::boolean,'Confirme que é a mesma ocorrência.');
  note:=infra.required(d,'reason',500);
  r.merged_into:=dest.id;r.state:='merged';r.closed_at:=now_at;
  update infra.contacts set request_id=dest.id,main=false where context_id=c and request_id=r.id;
  perform infra.event(dest,'consolidated',dest.state,null,'Vinculado '||r.protocol||'. '||note,null);
  response:='A central identificou um pedido anterior. Confirme seu vínculo com a central para acompanhar o serviço.';
 elsif a in ('queue','ready','resume','unassign') then
  perform infra.require((a='queue' and r.state='received' and (r.ready or (d->>'confirmed')::boolean))
   or (a='ready' and r.state='exhibitor') or (a='resume' and r.state='internal')
   or (a='unassign' and r.state='assigned'),'A situação não permite entrada na fila.');
  perform infra.require(infra.check_location(c,r.location_id,r.occupancy_key),'Confira o local e o responsável antes de entrar na fila.');
  if a='unassign' then
   note:=infra.required(d,'reason',500);
   update infra.visits set outcome='unassigned',finished_at=now_at,internal_note=note,executor=auth.uid() where context_id=c and id=visit.id;
  end if;
  if a='resume' then
   update infra.remedies rm set resolved_at=now_at,resolved_by=auth.uid() where rm.context_id=c and rm.resolved_at is null and
    exists(select from infra.visits v where v.context_id=c and v.id=rm.visit_id and v.request_id=r.id);
  end if;
  seq:=case when a in ('resume','unassign') then q.sequence else nextval('infra.queue_seq') end;
  insert into infra.queue_entries(context_id,request_id,sequence,priority) values(c,r.id,seq,r.priority);
  r.state:='queued';r.ready:=true;
  response:='Pedido '||r.protocol||' na fila de atendimento.';
 elsif a='priority' then
  perform infra.authorize(c,'coord');
  perform infra.require(r.state in ('received','queued','internal','exhibitor'),'Prioridade indisponível.');
  r.priority_reason:=infra.required(d,'reason',500);r.priority:=(d->>'priority')::smallint;
  update infra.queue_entries set priority=r.priority where context_id=c and request_id=r.id and left_at is null;
 elsif a='claim' then
  perform infra.require(r.state='queued' and q.id is not null and q.left_at is null,'A equipe ou a fila foi alterada.');
  perform infra.require(infra.check_location(c,r.location_id,r.occupancy_key),'A referência mudou. Confira o local antes de despachar.');
  select s.* into sh from infra.shifts s join infra.teams t on t.context_id=c and t.id=s.team_id
    where s.context_id=c and s.id=(d->>'shift_id')::uuid and now_at>=s.starts_at and now_at<s.ends_at and t.available
      and t.specialty in ('all',r.service,case when r.service='fault' then 'energy' end)
      and (t.external_lead is not null or infra.crew_person(c,t.responsible)) for update of t;
  perform infra.require(found and not exists(select from infra.visits where context_id=c and team_id=sh.team_id and finished_at is null),
    'A equipe está ocupada, fora do turno ou não é elegível.');
  if exists(select from infra.queue_entries z join infra.requests b on b.context_id=z.context_id and b.id=z.request_id
   where z.context_id=c and z.left_at is null and b.service=r.service and (-z.priority,z.sequence,z.id)<(-q.priority,q.sequence,q.id)) then
    perform infra.authorize(c,'coord');note:=infra.required(d,'reason',500);overridden:=true;
  end if;
  update infra.queue_entries set left_at=now_at where context_id=c and id=q.id;
  insert into infra.visits(context_id,request_id,queue_id,shift_id,team_id,dispatched_at) values(c,r.id,q.id,sh.id,sh.team_id,now_at) returning * into visit;
  r.state:='assigned';
 elsif a='arrive' then
  perform infra.require(r.state='assigned' and visit.id is not null,'Despacho não encontrado.');
  update infra.visits set arrived_at=now_at where context_id=c and id=visit.id;
  r.state:='working';
 elsif a='start' then
  perform infra.require(r.state='working' and visit.arrived_at is not null and visit.started_at is null,'Confira a chegada e o início do serviço.');
  update infra.visits set started_at=now_at where context_id=c and id=visit.id;
 elsif a='finish' then
  perform infra.require(r.state='working' and visit.arrived_at is not null and result_state in ('exhibitor','internal','done'),'Registre a chegada antes da conclusão.');
  response:=infra.required(d,'reply',800);
  perform infra.require((d->>'confirmed')::boolean,'Revise e confirme o registro da visita.');
  if result_state='exhibitor' then
   perform infra.require(why in ('access','cabling','not_ready','absent','other'),'Indique o impedimento do solicitante.');
  elsif result_state='internal' then
   perform infra.require(why in ('material','technical','internal_access','other') and infra.person(c,(d->>'owner')::uuid),'Informe o motivo da feira e o responsável.');
   insert into infra.remedies(context_id,visit_id,owner_id,description) values(c,visit.id,(d->>'owner')::uuid,infra.required(d,'reason',800));
  else
   r.closed_at:=now_at;
  end if;
  if d->>'file_id' is null then perform infra.required(d,'no_photo_reason',400);
  else perform infra.attach_visit(c,(d->>'file_id')::uuid,r.id,visit.id); end if;
  update infra.visits set finished_at=now_at,executor=auth.uid(),outcome=result_state,cause=why,reply=response,
    internal_note=note,no_photo_reason=d->>'no_photo_reason',materials=d->>'materials',meter_code=d->>'meter_code' where context_id=c and id=visit.id;
  r.state:=result_state;
 elsif a in ('cancel','refuse') then
  perform infra.require(r.state not in ('done','refused','cancelled','merged'),'O pedido já tem encerramento.');
  note:=infra.required(d,'reason',600);response:=infra.required(d,'reply',800);
  update infra.queue_entries set left_at=now_at where context_id=c and request_id=r.id and left_at is null;
  update infra.visits set finished_at=now_at,outcome=a,executor=auth.uid(),internal_note=note where context_id=c and id=visit.id;
  r.state:=case when a='cancel' then 'cancelled' else 'refused' end; r.closed_at:=now_at;
 elsif a='reopen' then
  perform infra.authorize(c,'coord');
  perform infra.require(r.state in ('done','cancelled','refused'),'O pedido não está encerrado.');
  note:=infra.required(d,'reason',600);r.state:='received';r.closed_at:=null;
  r.ready:=r.service<>'energy';
  response:='O pedido '||r.protocol||' foi reaberto. A central vai conferir o atendimento.';
 elsif a='rectify' then
  note:=infra.required(d,'reason',800);
 else raise exception 'Ação inválida.';
 end if;
 update infra.requests set location_id=r.location_id,occupancy_key=r.occupancy_key,sector=r.sector,entry_code=r.entry_code,
  different=r.different,priority=r.priority,priority_reason=r.priority_reason,state=r.state,ready=r.ready,
  closed_at=r.closed_at,merged_into=r.merged_into,version=r.version+1,updated_at=now_at
 where context_id=c and id=r.id returning * into r;
 perform infra.event(r,a,old_state,why,note,response,visit.id,by_contact,q.sequence,old_priority,overridden);
 return jsonb_build_object('id',r.id,'version',r.version,'state',r.state);
end $$;
--> statement-breakpoint
create function infra.crew_read(c uuid,a text,f jsonb,r text[]) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  team_only boolean := infra.field_only(r);
  roster boolean := r && array['central','technical','audit','field'];
begin
  if a = 'crew_people' then
    perform infra.authorize(c,'coord');
    return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'label',p.label,'leadership',p.leadership)
      order by p.leadership desc,p.label,p.id),'[]') from infra.commission_roster(c) p);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'specialty',t.specialty,'available',t.available,
    'version',t.version,'responsible_id',case when roster then t.responsible end,'responsible',case when roster then coalesce(p.display_name,t.external_lead) end,'external_lead',roster and t.external_lead is not null,'contractor',case when roster then t.contractor end,'busy',v.id is not null,'request_id',case when job.id is not null then v.request_id end,
    'place',place.label,'sector',place.sector,'service',job.service,'protocol',job.protocol,'request_state',job.state,
    'shifts',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'starts_at',s.starts_at,'ends_at',s.ends_at,'mine',infra.team_member(c,s.id),
      'active',s.starts_at<=now() and now()<s.ends_at,
      'external_people',case when roster then to_jsonb(s.external_people) else '[]'::jsonb end,
      'people',case when roster then coalesce((select jsonb_agg(u.display_name order by u.display_name) from infra.team_members m join public.commission_people u on u.id=m.person_id
       where m.context_id=c and m.shift_id=s.id),'[]'::jsonb) else '[]' end) order by s.starts_at desc) from infra.shifts s where s.context_id=c and s.team_id=t.id
       and (not team_only or infra.team_member(c,s.id))),'[]')) order by t.name),'[]')
    from infra.teams t left join public.commission_people p on p.id=t.responsible left join infra.visits v on v.context_id=c and v.team_id=t.id and v.finished_at is null
    left join infra.requests job on job.context_id=c and job.id=v.request_id and roster
      and (not team_only or infra.mine(c,v.shift_id))
    left join infra.locations place on place.context_id=c and place.id=job.location_id
    where t.context_id=c and (f->>'sector' is null or place.sector=f->>'sector')
      and (f->>'specialty' is null or t.specialty=f->>'specialty')
      and ((not team_only and f->>'mine' is distinct from 'true' and f->>'from' is null and f->>'to' is null)
        or exists(select from infra.shifts s where s.context_id=c and s.team_id=t.id
          and (f->>'from' is null or s.ends_at>(f->>'from')::timestamptz)
          and (f->>'to' is null or s.starts_at<(f->>'to')::timestamptz)
          and ((not team_only and f->>'mine' is distinct from 'true') or infra.team_member(c,s.id)))));
end $$;
--> statement-breakpoint
create or replace function public.infra_read(p_context uuid,p_view text,p_filter jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c uuid:=p_context; a text:=p_view; f jsonb:=p_filter;r text[];result jsonb;rev bigint;
begin
 r:=infra.authorize(c);
 perform infra.require(jsonb_typeof(f)='object' and length(f::text)<=case when a='history' and f->>'mode'='preview' then 2000000 else 16000 end and length(coalesce(f->>'q',''))<=200
  and coalesce((f->>'offset')::int,0)>=0 and coalesce((f->>'limit')::int,1)>0,'Confira os filtros da consulta.');
 select revision into rev from infra.contexts where id=c;
 case
 when a='briefs' then result:=infra.brief_read(c,f,r);
 when a='revision' then result:=to_jsonb(r);
 when a in ('crew_people','teams') then result:=infra.crew_read(c,a,f,r);
 when a in ('settings','people','requests','request','message','locations','sectors') then result:=infra.service_read(c,a,f,r);
 when a in ('works','work','work_origin','costs','suppliers','quotes','orders') then result:=infra.work_read(c,a,f,r);
 when a in ('stock_summary','stock','loans','loan','counts','movements','collection','assets','depots','forecast','requisitions') then result:=infra.stock_read(c,a,f,r);
 when a in ('food','point','energy','declaration','water','networks','meters','notices','load_history') then result:=infra.network_read(c,a,f,r);
 when a in ('safety','letters','letter','templates','providers') then result:=infra.document_read(c,a,f,r);
 when a='draft' then result:=(select fields from infra.drafts where context_id=c and author=auth.uid() and form_key=f->>'key' and granted_tasks <@ r);
 when a in ('files','file') then result:=infra.file_read(c,a,f,r);
 when a='report_lines' then result:=infra.report_lines(c,f,r);
 when a='metrics' then result:=infra.service_metrics(c,f,r);
 when a in ('park','atlas','base_revision','layers','lot_search','reference','routes') then result:=infra.park_read(c,a,f,r);
 when a in ('summary','report','tv','history','audit') then result:=infra.report(c,a,f,r);
 else raise exception 'Consulta indisponível.';
 end case;
 return jsonb_build_object('server_at',statement_timestamp(),'revision',rev,'data',result);
end $$;

--> statement-breakpoint
revoke all on function infra.commission_roster(uuid), infra.crew_person(uuid,uuid), infra.crew_read(uuid,text,jsonb,text[]) from public, anon, authenticated, service_role;

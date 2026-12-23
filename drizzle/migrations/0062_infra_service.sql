-- A request is independent of its intake reports, queue turns and attendances.
create table infra.locations(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),
 code text not null, sector text not null,label text not null,lot_id uuid,entity_id uuid,
 occupancy_key text, reference_version text, verified_by uuid not null default auth.uid(),verified_at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,lot_id),unique(context_id,code)
);
create table infra.teams(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),name text not null, specialty text not null,
 responsible uuid not null references public.commission_people(id), available boolean not null default true,
 contractor text,version int not null default 1,created_by uuid not null default auth.uid(),created_at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,name)
);
create table infra.shifts(
 context_id uuid not null,id uuid default gen_random_uuid(),team_id uuid not null,starts_at timestamptz not null,ends_at timestamptz not null,
 primary key(context_id,id), check(ends_at>starts_at),foreign key(context_id,team_id) references infra.teams
);
create table infra.team_members(
 context_id uuid not null,shift_id uuid not null,person_id uuid not null references public.commission_people(id),
 primary key(context_id,shift_id,person_id),foreign key(context_id,shift_id) references infra.shifts
);
create index infra_member_schedule on infra.team_members(person_id,shift_id);
create index infra_turn on infra.shifts(context_id,team_id,starts_at,ends_at);

create sequence infra.protocol_seq;
create sequence infra.queue_seq;
create table infra.requests(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),
 protocol text not null unique,service text not null check(service in ('energy','fault','water','sewage','maintenance','other')),
 location_id uuid, location_hint text not null,sector text not null,occupancy_key text,entry_code text,
 ready boolean not null, different boolean not null default false,priority smallint not null default 0 check(priority between 0 and 2),
 priority_reason text,state text not null default 'received' check(state in ('received','queued','assigned','working','exhibitor','internal','done','refused','cancelled','merged')),
 version int not null default 1,created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 created_by uuid default auth.uid(), closed_at timestamptz, parent_id uuid,merged_into uuid,
 primary key(context_id,id),foreign key(context_id,location_id) references infra.locations,
 foreign key(context_id,parent_id) references infra.requests,foreign key(context_id,merged_into) references infra.requests,
 check(priority=0 or nullif(btrim(priority_reason),'') is not null)
);
create unique index infra_initial_connection on infra.requests(context_id,location_id,occupancy_key,service,coalesce(entry_code,''))
 where service='energy' and not different and occupancy_key is not null and state not in ('done','refused','cancelled','merged');
create index infra_by_state on infra.requests(context_id,state,priority desc,created_at);
create index infra_by_sector on infra.requests(context_id,sector,service,created_at);
create index infra_by_cutoff on infra.requests(context_id,closed_at);
create table infra.contacts(
 context_id uuid not null,id uuid default gen_random_uuid(),request_id uuid not null,
 -- Resolve messages against the current canonical request, but preserve the
 -- original intake for historical counts and private reconciliation receipts.
 origin_request_id uuid not null,
 origin text not null check(origin in ('public','phone','whatsapp','desk','commission','field')),
 company text not null,contact text not null,phone text not null check(phone ~ '^[0-9]{10,15}$'),
 email text not null check(email ~ '^[^ @]+@[^ @]+[.][^ @]+$'),description text not null,
 main boolean not null,recorded_by uuid default auth.uid(),created_at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,request_id) references infra.requests,
 foreign key(context_id,origin_request_id) references infra.requests
);
create index infra_contacts_request on infra.contacts(context_id,request_id,created_at);
create unique index infra_contact_main on infra.contacts(context_id,request_id) where main;
create table infra.queue_entries(
 context_id uuid not null,id uuid default gen_random_uuid(),request_id uuid not null,sequence bigint not null,
 priority smallint not null,entered_at timestamptz not null default clock_timestamp(),left_at timestamptz,
 primary key(context_id,id),foreign key(context_id,request_id) references infra.requests,check(left_at>=entered_at)
);
create unique index infra_queue_single on infra.queue_entries(context_id,request_id) where left_at is null;
create index infra_queue_rank on infra.queue_entries(context_id,priority desc,sequence) where left_at is null;
create index infra_queue_history on infra.queue_entries(context_id,request_id,entered_at desc);
create table infra.visits(
 context_id uuid not null,id uuid default gen_random_uuid(),request_id uuid not null,queue_id uuid not null,shift_id uuid not null,team_id uuid not null,
 dispatched_at timestamptz not null default clock_timestamp(),arrived_at timestamptz,started_at timestamptz,finished_at timestamptz,
 dispatched_by uuid not null default auth.uid(),executor uuid,outcome text,cause text,internal_note text,reply text,no_photo_reason text,materials text,meter_code text,
 primary key(context_id,id),foreign key(context_id,request_id) references infra.requests,foreign key(context_id,queue_id) references infra.queue_entries,
 foreign key(context_id,shift_id) references infra.shifts,foreign key(context_id,team_id) references infra.teams,
 check(finished_at>=arrived_at and arrived_at>=dispatched_at),unique(context_id,queue_id)
);
create unique index infra_visit_single on infra.visits(context_id,request_id) where finished_at is null;
create unique index infra_crew_single on infra.visits(context_id,team_id) where finished_at is null;
create index infra_visits_by_ticket on infra.visits(context_id,request_id,dispatched_at);
create table infra.request_events(
 context_id uuid not null,id uuid default gen_random_uuid(),request_id uuid not null,visit_id uuid, contact_id uuid,
 action text not null,previous_state text,state text not null,cause text,note text,reply text,
 actor uuid default auth.uid(),at timestamptz not null default clock_timestamp(),previous_sequence bigint,previous_priority smallint,
 -- Link a retried field command to its exact visit, including an authorized queue override.
 operation_key uuid default nullif(current_setting('infra.operation_key',true),'')::uuid,priority_override boolean not null default false,
 primary key(context_id,id),foreign key(context_id,request_id) references infra.requests,foreign key(context_id,visit_id) references infra.visits,
 foreign key(context_id,contact_id) references infra.contacts
);
create index infra_events_history on infra.request_events(context_id,request_id,at);
create table infra.remedies(
 context_id uuid not null,visit_id uuid not null,owner_id uuid not null references public.commission_people,
 description text not null, resolved_at timestamptz,resolved_by uuid,primary key(context_id,visit_id),
 foreign key(context_id,visit_id) references infra.visits
);
create table infra.outbox(
 context_id uuid not null,id uuid default gen_random_uuid(),event_id uuid not null,contact_id uuid not null,
 message text not null,state text not null default 'prepared' check(state in ('prepared','manual','accepted','delivered','failed')),
 attempts int not null default 0, created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,event_id,contact_id),foreign key(context_id,event_id) references infra.request_events,
 foreign key(context_id,contact_id) references infra.contacts
);
create table infra.deliveries(
 id uuid default gen_random_uuid(), primary key(context_id,id),
 context_id uuid not null,message_id uuid not null,state text not null,evidence text,actor uuid default auth.uid(),at timestamptz not null default clock_timestamp(),
 foreign key(context_id,message_id) references infra.outbox
);
-- Verification material only. The private key itself never enters a row or event.
create table infra.invites(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),purpose text not null check(purpose in ('track','receipt','load','submission')),
 fingerprint bytea not null unique,contact_id uuid,location_id uuid,occupancy_key text,expires_at timestamptz not null,
 revoked_at timestamptz,issued_at timestamptz not null default clock_timestamp(),issued_by uuid default auth.uid(),
 primary key(context_id,id),foreign key(context_id,contact_id) references infra.contacts,foreign key(context_id,location_id) references infra.locations
);
create index infra_invite_contact on infra.invites(context_id,contact_id);
create table infra.link_sessions(
 context_id uuid not null,invite_id uuid not null,fingerprint bytea primary key,expires_at timestamptz not null,
 foreign key(context_id,invite_id) references infra.invites
);

-- Resolve one live occupant without disclosing financials or contact fields.
create function infra.occupancy(c uuid, lot uuid)
returns table(ref text,operator_id uuid,operator_name text,conflict boolean,since_date date,until_date date)
language sql stable set search_path='' as $$
 with source as (
 select ctx.org_id,p.id food,l.id,coalesce(p.commercial_operator_id,deal.exhibitor_id,ces.exhibitor_id) commercial,
   ln.id link,ln.supplier_id,ln.starts_on,ln.ends_on,p.contracted_on,coalesce(deal.id,ces.id) occupation
 from infra.contexts ctx join public.commercial_lots l on l.project_id=ctx.project_id and l.id=lot and l.archived_at is null
 join public.map_entities e on e.id=l.entity_id and e.project_id=l.project_id and not e.is_archived
 left join gastro_private.points p on p.project_id=ctx.project_id and p.id=l.id
 left join lateral(select g.* from public.gastro_operator_links g where g.project_id=ctx.project_id and g.lot_id=p.id
   and g.starts_on<=infra.today() order by g.starts_on desc,g.id limit 1) ln on true
 left join public.commercial_space_cessions ces on ces.id=l.cession_id and ces.project_id=l.project_id
 left join lateral(
   select o.exhibitor_id,o.id from public.lot_sale_order_items i
   join public.lot_sales s on s.id=i.sale_id and s.lot_id=i.lot_id and s.status in ('OPEN','CONFIRMED') and s.reverted_at is null
   join public.lot_sale_orders o on o.id=i.order_id and o.project_id=l.project_id and o.reverted_at is null and o.status<>'REVERTED'
   where i.lot_id=coalesce(l.commercial_package_principal_lot_id,l.id) and i.cancelled_at is null
   and i.contract_state in ('PENDING_SIGNATURE','SIGNED','LEGACY_UNVERIFIED') order by i.created_at desc,i.id limit 1
 ) deal on true where ctx.id=c
 )
 select case when x.id is not null then concat_ws('/',s.id,x.id,s.link,s.occupation,s.starts_on,s.ends_on) end,
   x.id,coalesce(x.trade_name,x.name),coalesce(s.supplier_id<>s.commercial and x.id is not null,false),
   coalesce(s.starts_on,s.contracted_on),s.ends_on
 from source s left join public.commercial_exhibitors x on x.org_id=s.org_id and x.id=case
  when s.link is not null then case when s.ends_on is null or s.ends_on>=infra.today() then s.supplier_id end
  when s.food is null or s.contracted_on<=infra.today() then s.commercial end
$$;
create function infra.person(c uuid,p uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from infra.contexts ctx join public.commission_people cp on cp.org_id=ctx.org_id
  join public.commission_responsibles r on r.org_id=cp.org_id and r.person_id=cp.id and r.active
  join public.commissions a on a.id=r.commission_id and a.org_id=cp.org_id and a.is_active
  where ctx.id=c and cp.id=p)
$$;
create function infra.team_member(c uuid,s uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from infra.team_members m join public.commission_people p on p.id=m.person_id
 where m.context_id=c and m.shift_id=s and p.user_id=auth.uid() and infra.person(c,p.id))
$$;

create function infra.mine(c uuid,s uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from infra.shifts b where b.context_id=c and b.id=s and b.starts_at<=now() and now()<b.ends_at and infra.team_member(c,s))
$$;
create function infra.register_location(c uuid,d jsonb) returns uuid language plpgsql set search_path='' as $$
declare loc uuid; lot uuid:=(d->>'lot_id')::uuid; rec record; occ record; code_value text;
begin
 if lot is not null then
  select l.id,l.entity_id,l.public_identifier,coalesce(l.display_name,e.name) label,mp.reference_revision into rec
  from infra.contexts x join public.map_projects mp on mp.id=x.project_id
  join public.commercial_lots l on l.project_id=x.project_id and l.id=lot and l.archived_at is null
  join public.map_entities e on e.project_id=x.project_id and e.id=l.entity_id and not e.is_archived where x.id=c;
  perform infra.require(found,'Local arquivado ou de outro projeto.');
  select * into occ from infra.occupancy(c,lot);
  insert into infra.locations as old(context_id,code,label,sector,lot_id,entity_id,occupancy_key,reference_version)
  values(c,upper(rec.public_identifier),rec.label,infra.required(d,'sector'),lot,rec.entity_id,case when not occ.conflict then occ.ref end,rec.reference_revision)
  on conflict (context_id,lot_id) do update set
    sector=excluded.sector,code=excluded.code,label=excluded.label,entity_id=excluded.entity_id,occupancy_key=excluded.occupancy_key,
    reference_version=excluded.reference_version,verified_at=now(),verified_by=auth.uid()
  returning id into loc;
 else
  code_value:=upper(infra.required(d,'code',80));
  insert into infra.locations(context_id,code,label,sector,occupancy_key)
  values(c,code_value,infra.required(d,'label'),infra.required(d,'sector'),'local/'||gen_random_uuid()) returning id into loc;
 end if;
 return loc;
end $$;

create function infra.check_location(c uuid,lid uuid,occupancy text) returns boolean language sql stable set search_path='' as $$
 select exists(select from infra.locations l join infra.contexts x on x.id=l.context_id join public.map_projects m on m.id=x.project_id
  left join lateral infra.occupancy(c,l.lot_id) oc on true
  where l.context_id=c and l.id=lid and l.occupancy_key is not distinct from occupancy and
   (l.lot_id is null or (l.reference_version=m.reference_revision and oc.conflict is false and oc.ref is not distinct from occupancy
     and exists(select from public.commercial_lots b where b.id=l.lot_id and b.entity_id=l.entity_id and b.archived_at is null))))
$$;

create function infra.schedule(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare team uuid:=(d->>'team_id')::uuid; lead_id uuid:=(d->>'responsible')::uuid;
 shift uuid; people uuid[]; p uuid; since timestamptz:=(d->>'starts_at')::timestamptz; until_time timestamptz:=(d->>'ends_at')::timestamptz;
begin
 if a='location' then return jsonb_build_object('id',infra.register_location(c,d)); end if;
 if a='team' then
  perform infra.require(infra.person(c,lead_id),'Selecione um responsável da Equipe.');
  insert into infra.teams(context_id,name,specialty,responsible,contractor) values(c,infra.required(d,'name'),infra.required(d,'specialty'),lead_id,d->>'contractor') returning id into team;
 else
  select responsible into strict lead_id from infra.teams where context_id=c and id=team for update;
 end if;
 if a='availability' then
  update infra.teams set available=(d->>'available')::boolean,version=version+1 where context_id=c and id=team and version=(d->>'version')::int;
  perform infra.require(found,'Disponibilidade alterada. Confira o turno.');
 elsif a='shift' or since is not null then
  perform infra.require(until_time>since,'O término do turno deve ser posterior ao início.');
  select array_agg(distinct pid order by pid) into people from (
    select lead_id pid union select value::uuid from jsonb_array_elements_text(d->'people')
  ) chosen;
  foreach p in array people loop
   perform pg_advisory_xact_lock(hashtextextended('infra-person/'||p,0));
   perform infra.require(infra.person(c,p),'Integrante sem vínculo ativo na organização.');
   perform infra.require(not exists(select from infra.team_members m join infra.shifts s on s.context_id=m.context_id and m.shift_id=s.id
    where m.person_id=p and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(since,until_time,'[)')),'Já existe uma escala para este horário.');
  end loop;
  insert into infra.shifts(context_id,team_id,starts_at,ends_at) values(c,team,since,until_time) returning id into shift;
  insert into infra.team_members(context_id,shift_id,person_id) select c,shift,unnest(people);
 end if;
 return jsonb_build_object('id',team,'shift_id',shift);
end $$;

create function infra.event(r infra.requests,a text,previous text,why text,n text,answer text,visit uuid default null,contact uuid default null,
 old_seq bigint default null,old_priority smallint default null,overridden boolean default false) returns uuid language plpgsql set search_path='' as $$
declare eid uuid; recorded_at timestamptz; response text:=answer; place text;
begin
 insert into infra.request_events(context_id,request_id,action,previous_state,state,cause,note,reply,visit_id,contact_id,previous_sequence,previous_priority,priority_override)
 values(r.context_id,r.id,a,previous,r.state,why,n,answer,visit,contact,old_seq,old_priority,overridden) returning id,at into eid,recorded_at;
 if nullif(btrim(answer),'') is not null then
  -- Keep the reviewed reply verbatim. The outgoing copy gets its time and
  -- destination from the saved event, never the phone clock or a stale form.
  if a='finish' then
   select l.label into place from infra.locations l where l.context_id=r.context_id and l.id=r.location_id;
   response:='Visita em '||coalesce(place,r.location_hint)||' · '||
    to_char(recorded_at at time zone 'America/Sao_Paulo','DD/MM "às" HH24:MI')||E'\n'||answer;
  end if;
  if position(r.protocol in response)=0 then response:=response||E'\nProtocolo '||r.protocol||'.';end if;
  insert into infra.outbox(context_id,event_id,contact_id,message)
   select r.context_id,eid,k.id,response from infra.contacts k where k.context_id=r.context_id and k.request_id=r.id and k.main;
 end if;
 return eid;
end $$;
-- A return is actionable only while it is the latest public instruction.
-- Later internal notes and extra calls do not supersede it.
create function infra.current_reply(c uuid,ticket uuid) returns uuid language sql stable set search_path='' as $$
 select e.id from infra.request_events e join infra.requests t on t.context_id=c and t.id=ticket and t.state=e.state
 where e.context_id=c and e.request_id=ticket and e.reply is not null order by e.at desc,e.id desc limit 1
$$;
create function infra.invite(c uuid,p text,h bytea,contact uuid,lid uuid,occupancy text) returns uuid language plpgsql set search_path='' as $$
declare link uuid;
begin
 perform infra.require(octet_length(h)=32,'Chave privada inválida.');
 insert into infra.invites(context_id,purpose,fingerprint,contact_id,location_id,occupancy_key,expires_at)
 values(c,p,h,contact,lid,occupancy,now()+interval '30 days') returning id into link;
 return link;
end $$;
create function infra.open_request(c uuid,d jsonb,secret_hash bytea default null) returns jsonb language plpgsql set search_path='' as $$
declare loc infra.locations; r infra.requests; intake uuid; link uuid; reason text; is_public boolean:=secret_hash is not null;
 service_name text:=infra.required(d,'service',30); other_issue boolean:=coalesce((d->>'different')::boolean,false);
 code_entry text:=upper(nullif(btrim(d->>'entry_code'),'')); hint text:=infra.required(d,'location_hint',250);
 duplicate boolean:=false; message text; ticket_no bigint;
begin
 if is_public or d->>'location_id' is null then
  select * into loc from infra.locations where context_id=c and code=upper(hint);
 else
  select * into strict loc from infra.locations where context_id=c and id=(d->>'location_id')::uuid;
 end if;
 if loc.id is not null and not infra.check_location(c,loc.id,loc.occupancy_key) then loc:=null; end if;
 perform infra.require(length(coalesce(code_entry,''))<=70,'Revise o código da entrada.');
 if service_name='energy' and loc.occupancy_key is not null and not other_issue then
  perform pg_advisory_xact_lock(hashtextextended(c::text||loc.id::text||loc.occupancy_key||coalesce(code_entry,''),0));
  select * into r from infra.requests t where t.context_id=c and t.service=service_name and not t.different and t.location_id=loc.id
   and t.occupancy_key=loc.occupancy_key and t.entry_code is not distinct from code_entry
   and t.state not in ('done','cancelled','refused','merged') for update;
  duplicate:=found;
 end if;
 if not duplicate then
  ticket_no:=nextval('infra.protocol_seq');
  insert into infra.requests(context_id,protocol,service,location_id,location_hint,sector,occupancy_key,entry_code,ready,different,parent_id)
  select c,'INF-'||x.edition||'-'||lpad(ticket_no::text,greatest(5,length(ticket_no::text)),'0'),service_name,loc.id,hint,
   coalesce(loc.sector,nullif(btrim(d->>'sector'),''),'A conferir'),loc.occupancy_key,code_entry,
   service_name<>'energy' or (coalesce((d->>'ready')::boolean,false) and coalesce((d->>'clear')::boolean,false)),other_issue,
   case when not is_public then (d->>'parent_id')::uuid end from infra.contexts x where x.id=c returning * into r;
 end if;
 insert into infra.contacts(context_id,request_id,origin_request_id,origin,company,contact,phone,email,description,main)
 values(c,r.id,r.id,case when is_public then 'public' else infra.required(d,'origin',20) end,
  infra.required(d,'company'),infra.required(d,'contact'),regexp_replace(infra.required(d,'phone',30),'[^0-9]','','g'),
  lower(infra.required(d,'email',254)),infra.required(d,'description',1200),not duplicate) returning id into intake;
 if not duplicate then
  message:='Recebemos o pedido '||r.protocol||' para '||coalesce(loc.label,hint)||'. '||case when r.ready then 'A central vai conferir o local.' else 'Avise quando o estande e o acesso estiverem prontos.' end;
 end if;
 perform infra.event(r,case when duplicate then 'repeat' else 'open' end,case when duplicate then r.state end,null,null,message,null,intake);
 if is_public then
  link:=infra.invite(c,case when duplicate then 'receipt' else 'track' end,secret_hash,intake,loc.id,loc.occupancy_key);
  -- A second person receives a private intake receipt, never the previous ticket or its contact.
  return jsonb_build_object('id',link,'purpose',case when duplicate then 'receipt' else 'track' end,'receipt',case when duplicate then 'REF-'||upper(left(intake::text,8)) else r.protocol end);
 end if;
 return jsonb_build_object('id',r.id,'protocol',r.protocol,'duplicate',duplicate,'version',r.version);
end $$;

create function infra.advance(c uuid,a text,d jsonb,by_contact uuid default null) returns jsonb language plpgsql set search_path='' as $$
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
      and infra.person(c,t.responsible) for update of t;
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
select infra.seal();

create function infra.field_only(r text[]) returns boolean language sql immutable set search_path='' as $$
 select 'field'=any(r) and not (r && array['central','technical','audit'])
$$;
create function infra.request_list(c uuid,f jsonb,r text[])
returns table(id uuid,protocol text,service text,state text,sector text,place text,location_id uuid,entry_code text,
 priority smallint,priority_reason text,version int,created_at timestamptz,closed_at timestamptz,updated_at timestamptz,
 ready boolean,sequence bigint,entered_at timestamptz,team text,mine boolean,cause text,visit_count bigint,repeat_count bigint)
language sql stable set search_path='' as $$
 select t.id,t.protocol,t.service,t.state,coalesce(l.sector,case when r && array['central','technical','audit','field'] then t.sector else 'A conferir' end),coalesce(l.label,case when r && array['central','technical','audit','field'] then t.location_hint else 'A conferir' end),
  t.location_id,case when r && array['central','technical','audit','field'] then t.entry_code end,t.priority,
  case when 'central'=any(r) then t.priority_reason end,t.version,t.created_at,t.closed_at,t.updated_at,t.ready,q.sequence,q.entered_at,
  b.name,coalesce(infra.mine(c,v.shift_id),false),prior.cause,
  (select count(*) from infra.visits vi where vi.context_id=c and vi.request_id=t.id and vi.arrived_at is not null),
  (select count(*) from infra.contacts k where k.context_id=c and k.request_id=t.id and not k.main)
 from infra.requests t left join infra.locations l on l.context_id=c and l.id=t.location_id
 left join infra.queue_entries q on q.context_id=c and q.request_id=t.id and q.left_at is null
 left join infra.visits v on v.context_id=c and v.request_id=t.id and v.finished_at is null
 left join infra.teams b on b.context_id=c and b.id=v.team_id
 left join lateral (select x.cause from infra.visits x where x.context_id=c and x.request_id=t.id and x.outcome=t.state order by x.finished_at desc limit 1) prior on t.state in ('internal','exhibitor')
 where t.context_id=c and (not infra.field_only(r) or infra.mine(c,v.shift_id))
 and (f->>'sector' is null or coalesce(l.sector,case when r && array['central','technical','audit','field'] then t.sector else 'A conferir' end)=f->>'sector') and (f->>'service' is null or t.service=f->>'service')
 and (f->>'id' is null or t.id=(f->>'id')::uuid)
 and (f->>'cause' is null or prior.cause=f->>'cause')
 and case coalesce(f->>'state','all') when 'active' then t.state not in ('done','merged','cancelled','refused')
    when 'all' then t.state<>'merged' when 'unassigned' then t.state='queued' and v.id is null
    when 'mine' then infra.mine(c,v.shift_id) else t.state=f->>'state' end
 and (f->>'from' is null or t.created_at>=(f->>'from')::timestamptz)
 and (f->>'to' is null or t.created_at<(f->>'to')::timestamptz)
 and (f->>'q' is null or concat_ws(' ',t.protocol,l.sector,l.code,l.label,case when r && array['central','technical','audit','field'] then concat_ws(' ',t.sector,t.location_hint,t.entry_code) end) ilike '%'||(f->>'q')||'%'
  -- A private intake reference helps the central locate a caller. It grants
  -- no access, and alone never verifies their right to the canonical ticket.
  or ('central'=any(r) and btrim(f->>'q') ~* '^REF-[A-F0-9]{8}$' and t.id in (
    select k.request_id from infra.contacts k join infra.invites i on i.context_id=c and i.contact_id=k.id and i.purpose='receipt'
    where k.context_id=c and left(k.id::text,8)=lower(right(btrim(f->>'q'),8)))))
 order by case when t.state='working' then 0 when t.state='assigned' then 1 when t.state='received' then 2 when t.state='queued' then 3 else 4 end,
  t.priority desc,q.sequence,t.created_at,t.id
$$;
create function infra.service_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare i uuid:=(f->>'id')::uuid; central boolean:='central'=any(r);item jsonb;limit_rows int:=least(100,coalesce((f->>'limit')::int,40));
 skip_rows int:=coalesce((f->>'offset')::int,0);team_only boolean:=infra.field_only(r);roster boolean:=r && array['central','technical','audit','field'];
begin
 if a='message' then
  -- Recheck at the moment of opening WhatsApp. This is a read, never proof
  -- of sharing or delivery. No invitation or secret goes in the external URL.
  perform infra.require(central,'Solicite acesso à central.');
  select jsonb_build_object('phone',k.phone,'message',o.message) into item
   from infra.outbox o join infra.contacts k on k.context_id=c and k.id=o.contact_id and k.main
   where o.context_id=c and o.id=i and o.state='prepared' and k.request_id=(f->>'request_id')::uuid
    and k.id=(f->>'contact_id')::uuid and o.event_id=infra.current_reply(c,k.request_id);
  perform infra.require(item is not null,'O contato ou a orientação mudou. Atualize a ficha antes de abrir o WhatsApp.');
  return item;
 elsif a='requests' then
  if f->>'board'='true' then
   -- The status switch, block causes and page all use the same scope,
   -- search, service and opening period, including team-only visibility.
   return (with source as materialized (
      select t.*,row_number() over (order by
        case t.state when 'queued' then 1 when 'received' then 2 when 'assigned' then 3 when 'working' then 4 else 5 end,
        t.priority desc,t.sequence,t.created_at,t.id) ordinal
      from infra.request_list(c,f-'state'-'cause',r) t
     ), records as materialized (
      select * from source t where (f->>'cause' is null or t.cause=f->>'cause')
        and case coalesce(f->>'state','active')
         when 'active' then t.state not in ('done','refused','cancelled')
         when 'all' then true
         when 'unassigned' then t.state='queued' and t.team is null
         when 'mine' then t.mine
         else t.state=f->>'state' end
     ), page as (select * from records order by ordinal limit limit_rows offset skip_rows)
     select jsonb_build_object(
      'total',(select count(*) from records),
      'counts',jsonb_build_object('all',count(*),'mine',count(*) filter(where mine),
       'unassigned',count(*) filter(where state='queued' and team is null),
       'active',count(*) filter(where state not in ('done','refused','cancelled')))||
       coalesce((select jsonb_object_agg(state,n) from (select state,count(*) n from source group by state) x),'{}'),
      'blocked',coalesce((select jsonb_object_agg(cause,n) from (select cause,count(*) n from source where cause is not null group by cause) x),'{}'),
      'oldest',min(entered_at) filter(where state='queued'),
      'services',coalesce((select jsonb_agg(x order by x.oldest,x.service) from
        (select service,count(*) n,min(entered_at) oldest from source where state='queued' group by service) x),'[]'),
      'rows',coalesce((select jsonb_agg(to_jsonb(p)-'ordinal' order by p.ordinal) from page p),'[]'))
     from source);
  end if;
  return (with records as materialized (select * from infra.request_list(c,f,r))
   select jsonb_build_object('total',(select count(*) from records),'rows',coalesce((select jsonb_agg(x) from
    (select * from records limit limit_rows offset skip_rows)x),'[]')));
 elsif a='request' then
  perform infra.require(central or 'field'=any(r) or 'technical'=any(r) or 'audit'=any(r),'Solicite acesso ao atendimento.');
  select to_jsonb(t) into item from infra.request_list(c,jsonb_build_object('id',i),r) t;
  perform infra.require(item is not null,'Atendimento não encontrado neste escopo.');
  return item||jsonb_build_object(
   'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'action',e.action,'at',e.at,'state',e.state,'cause',e.cause,
     'note',case when central then e.note end,'reply',e.reply,'visit_id',e.visit_id,'author',coalesce(p.nome_exibicao,'Solicitante'),
     'origin',k.origin,'previous_sequence',e.previous_sequence,'previous_priority',e.previous_priority) order by e.at)
    from infra.request_events e join infra.contexts x on x.id=c left join public.org_members p on p.org_id=x.org_id and p.user_id=e.actor
    left join infra.contacts k on k.context_id=c and k.id=e.contact_id where e.context_id=c and e.request_id=i),'[]'),
   'visits',coalesce((select jsonb_agg((to_jsonb(v)-'internal_note')||jsonb_build_object('team',b.name,'remedy',rm.description,'owner',u.display_name) order by dispatched_at)
    from infra.visits v join infra.teams b on b.context_id=c and b.id=v.team_id left join infra.remedies rm on rm.context_id=c and rm.visit_id=v.id
    left join public.commission_people u on u.id=rm.owner_id where v.context_id=c and v.request_id=i),'[]'),
   'different',case when central then (select t.different from infra.requests t where t.context_id=c and t.id=i) end,
   'contacts',case when central then (select jsonb_agg((to_jsonb(k)-'recorded_by')||jsonb_build_object('reference',
     case when exists(select from infra.invites v where v.context_id=c and v.contact_id=k.id and v.purpose='receipt')
       then 'REF-'||upper(left(k.id::text,8)) end) order by k.main desc,k.created_at)
     from infra.contacts k where k.context_id=c and k.request_id=i) end,
   'description',(select description from infra.contacts where context_id=c and request_id=i and main),
   'messages',case when central then (select jsonb_agg(to_jsonb(o)||jsonb_build_object('current',coalesce(o.event_id=(select infra.current_reply(c,i)),false))
      order by o.created_at desc,o.id desc) from infra.outbox o
     join infra.contacts k on k.context_id=c and k.id=o.contact_id
     join infra.request_events e on e.context_id=c and e.id=o.event_id and e.request_id=k.request_id
     where o.context_id=c and k.request_id=i and k.main) end,
   'links',case when central then (select jsonb_agg(jsonb_build_object('id',v.id,'purpose',v.purpose,'expires_at',v.expires_at,'contact_id',v.contact_id)
      order by v.issued_at desc)
     from infra.invites v join infra.contacts k on k.context_id=c and k.id=v.contact_id
      where v.context_id=c and k.request_id=i and v.revoked_at is null and v.expires_at>now()) end);
 elsif a='teams' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'specialty',t.specialty,'available',t.available,
    'version',t.version,'responsible',case when roster then p.display_name end,'contractor',case when roster then t.contractor end,'busy',v.id is not null,'request_id',case when job.id is not null then v.request_id end,
    'place',place.label,'sector',place.sector,'service',job.service,'protocol',job.protocol,'request_state',job.state,
    'shifts',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'starts_at',s.starts_at,'ends_at',s.ends_at,'mine',infra.team_member(c,s.id),
      'active',s.starts_at<=now() and now()<s.ends_at,
      'people',case when roster then (select jsonb_agg(u.display_name order by u.display_name) from infra.team_members m join public.commission_people u on u.id=m.person_id
       where m.context_id=c and m.shift_id=s.id) else '[]' end) order by s.starts_at desc) from infra.shifts s where s.context_id=c and s.team_id=t.id
       and (not team_only or infra.team_member(c,s.id))),'[]')) order by t.name),'[]')
    from infra.teams t join public.commission_people p on p.id=t.responsible left join infra.visits v on v.context_id=c and v.team_id=t.id and v.finished_at is null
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
 elsif a='sectors' then
  -- Names only. No access to the company operating at the location.
  return coalesce((select jsonb_agg(s.sector order by s.sector) from (
    select distinct sector from infra.locations where context_id=c and sector is not null and btrim(sector)<>''
   ) s),'[]');
 elsif a='people' then
  perform infra.require(r && array['central','field','stock','safety','technical','office','cost'],'Acesso restrito.');
  return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'label',p.display_name) order by p.display_name),'[]')
   from public.commission_people p join infra.contexts x on x.id=c and p.org_id=x.org_id where infra.person(c,p.id));
 elsif a='locations' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'label',l.label,'code',l.code,'sector',l.sector,'entity_id',l.entity_id,'lot_id',l.lot_id)
   order by l.code),'[]') from infra.locations l where context_id=c);
 elsif a='settings' then
  perform infra.authorize(c,'coord');
  return (select to_jsonb(ctx)||jsonb_build_object('accounts',case when 'grant'=any(r) then (
    select jsonb_agg(jsonb_build_object('id',m.user_id,'label',m.nome_exibicao,'rights',infra.rights(c,m.user_id)) order by m.nome_exibicao)
    from public.org_members m where m.org_id=ctx.org_id and m.is_active and 'view'=any(infra.rights(c,m.user_id))) end)
    from infra.contexts ctx where id=c);
 end if;
 raise exception 'Consulta desconhecida.';
end $$;
select infra.seal();

-- Private object vault. Bytes are never part of a query list or an event.
-- Upload and assignment are separate so a lost response can be retried.
create table infra.blobs(
 context_id uuid not null references infra.contexts, id uuid default gen_random_uuid(),body bytea not null,
 checksum bytea not null,thumbnail bytea,added_at timestamptz not null default now(),primary key(context_id,id),
 check(octet_length(body) between 12 and 4194304),
 check(thumbnail is null or (octet_length(thumbnail) between 32 and 30720
  and substring(thumbnail,1,3)=decode('ffd8ff','hex') and substring(thumbnail,octet_length(thumbnail)-1,2)=decode('ffd9','hex')
  and position(decode('457869660000','hex') in thumbnail)=0))
);
create table infra.files(
 context_id uuid not null,id uuid default gen_random_uuid(),blob_id uuid not null,kind text not null,caption text not null,
 mime text not null,byte_count int not null,created_by uuid default auth.uid(),invite_id uuid,created_at timestamptz not null default now(),
 request_id uuid,visit_id uuid,location_id uuid,previous_id uuid,confirmed_at timestamptz,restricted boolean not null default false,
 primary key(context_id,id), foreign key(context_id,blob_id) references infra.blobs,
 foreign key(context_id,request_id) references infra.requests, foreign key(context_id,visit_id) references infra.visits,
 foreign key(context_id,location_id) references infra.locations,foreign key(context_id,invite_id) references infra.invites,
 foreign key(context_id,previous_id) references infra.files,
 check(created_by is not null or invite_id is not null)
);
create index infra_files_lookup on infra.files(context_id,request_id,created_at);
create index infra_files_pending on infra.files(created_at) where confirmed_at is null;
create table infra.file_comments(
 id uuid default gen_random_uuid(), primary key(context_id,id),
 context_id uuid not null,file_id uuid not null,body text not null,author uuid not null default auth.uid(),at timestamptz not null default now(),
 foreign key(context_id,file_id) references infra.files
);
create function infra.upload(c uuid,d jsonb,inv uuid default null) returns uuid language plpgsql set search_path='' as $$
declare raw bytea:=decode(d->>'bytes','base64');m text:=d->>'mime';blob uuid;i uuid;
 thumb bytea:=decode(d->>'thumbnail','base64');frame int;
begin
 perform infra.require(octet_length(raw) between 12 and 4194304 and case m
  when 'image/jpeg' then substring(raw,1,3)=decode('ffd8ff','hex') and substring(raw,octet_length(raw)-1,2)=decode('ffd9','hex')
  when 'image/png' then substring(raw,1,8)=decode('89504e470d0a1a0a','hex') and substring(raw,octet_length(raw)-7,8)=decode('49454e44ae426082','hex')
  when 'text/csv' then d->>'kind'='history' and inv is null and convert_from(raw,'utf8') !~ '[\x01-\x08\x0b\x0c\x0e-\x1f]'
  when 'application/pdf' then substring(raw,1,5)=convert_to('%PDF-','utf8') and position(convert_to('%%EOF','utf8') in substring(raw,greatest(1,octet_length(raw)-1024)))>0
  else false end,'Arquivo inválido. Use JPEG, PNG ou PDF com até 4 MB.');
 -- Optional JPEG preview is private and expires along with the original.
 -- Reject invalid dimensions before any browser tries to display the image.
 if thumb is not null then
  frame:=least(nullif(position(decode('ffc0','hex') in thumb),0),nullif(position(decode('ffc2','hex') in thumb),0));
  perform infra.require(m in ('image/jpeg','image/png') and frame between 3 and octet_length(thumb)-9,
    'Miniatura inválida. Selecione a imagem novamente.');
  perform infra.require(get_byte(thumb,frame+4)*256+get_byte(thumb,frame+5) between 1 and 256
   and get_byte(thumb,frame+6)*256+get_byte(thumb,frame+7) between 1 and 256,'Miniatura inválida.');
 end if;
 -- Remove only abandoned uploads. Confirmed evidence has no automatic expiry.
 with expired as (delete from infra.files where context_id=c and confirmed_at is null and created_at<now()-interval '24 hours' returning blob_id)
 delete from infra.blobs where context_id=c and id in (select blob_id from expired);
 insert into infra.blobs(context_id,body,checksum,thumbnail) values(c,raw,sha256(raw),thumb) returning id into blob;
 insert into infra.files(context_id,blob_id,kind,caption,mime,byte_count,invite_id,restricted)
 values(c,blob,infra.required(d,'kind',50),infra.required(d,'caption',160),m,octet_length(raw),inv,
  coalesce((d->>'restricted')::boolean,false) or d->>'kind'='safety') returning id into i;
 return i;
end $$;
create function infra.attach_visit(c uuid,i uuid,t uuid,v uuid) returns void language plpgsql set search_path='' as $$
begin
 update infra.files set request_id=t,visit_id=v,confirmed_at=now() where context_id=c and id=i and created_by=auth.uid() and kind='visit'
  and confirmed_at is null and created_at>now()-interval '24 hours' and mime like 'image/%' and not restricted;
 perform infra.require(found,'A foto não foi confirmada. Envie novamente.');
end $$;
create function infra.external_file(inv infra.invites,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare i uuid;req uuid;
begin
 perform infra.require(inv.purpose in ('track','load','submission') and (a='public_file' or inv.purpose='track'),'Anexo indisponível para este convite.');
 if a='public_file' then
  perform infra.require(inv.purpose='submission' or d->>'mime' in ('image/jpeg','image/png'),'Use uma foto.');
  perform infra.require((select count(*) from infra.files where context_id=inv.context_id and invite_id=inv.id)<6,'Limite de anexos do atendimento.');
  i:=infra.upload(inv.context_id,d||jsonb_build_object('kind',case inv.purpose when 'submission' then 'safety' when 'load' then 'load' else 'public' end,
    'restricted',inv.purpose='submission'),inv.id);
 else
  i:=(d->>'id')::uuid;
  select request_id into req from infra.contacts where context_id=inv.context_id and id=inv.contact_id and main for share;
  perform infra.require(found,'Acesso privado indisponível.');
  update infra.files set request_id=req,location_id=inv.location_id,confirmed_at=now()
   where context_id=inv.context_id and id=i and invite_id=inv.id and confirmed_at is null and created_at>now()-interval '24 hours';
  perform infra.require(found,'Arquivo indisponível.');
 end if;
 return jsonb_build_object('id',i);
end $$;
select infra.seal();

-- A service point refers to one verified occupancy, never a guessed address.
-- The same physical location can be reused after an operator change. Previous
-- declarations and installations stay linked to their original occupant.
create table infra.service_points(
 context_id uuid not null,id uuid default gen_random_uuid(),location_id uuid not null,
 occupancy_key text not null,operator_id uuid,operator_name text not null,external boolean not null,
 verified_by uuid not null default auth.uid(),verified_at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,location_id,occupancy_key),
 foreign key(context_id,location_id) references infra.locations
);
create table infra.load_invitations(
 context_id uuid not null,id uuid not null,point_id uuid not null,template_id uuid,
 reviewed_contact text not null,created_by uuid not null default auth.uid(),created_at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,id) references infra.invites,
 foreign key(context_id,point_id) references infra.service_points,
 foreign key(context_id,template_id) references infra.templates
);
create index infra_active_load on infra.load_invitations(context_id,point_id,created_at desc);
create table infra.load_events(
 context_id uuid not null,id uuid default gen_random_uuid(),invitation_id uuid not null,
 action text not null check(action in ('prepared','manual','viewed','submitted','revoked','reminder')),
 reason text,actor uuid default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,invitation_id) references infra.load_invitations
);
create unique index infra_load_viewed on infra.load_events(context_id,invitation_id) where action='viewed';
create table infra.load_declarations(
 context_id uuid not null,id uuid not null default gen_random_uuid(),point_id uuid not null,invitation_id uuid not null,
 version int not null check(version>0),previous_id uuid,template_id uuid,term_version int,term_body text,
 code text not null,place text not null,company text not null,declarant text not null,email text not null,phone text not null,
 water boolean not null,sewage boolean not null,notes text,accepted_at timestamptz,
 confirmation text not null check(confirmation in ('draft','private_link')),
 at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,invitation_id),unique(context_id,point_id,version),
 unique(context_id,point_id,id),foreign key(context_id,point_id,previous_id) references infra.load_declarations(context_id,point_id,id),
 foreign key(context_id,point_id) references infra.service_points,foreign key(context_id,template_id) references infra.templates,
 foreign key(context_id,invitation_id) references infra.load_invitations,
 check((accepted_at is null)=(confirmation='draft')),
 check(accepted_at is null or (template_id is not null and term_body is not null and term_version is not null))
);
create table infra.load_items(
 context_id uuid not null,id uuid default gen_random_uuid(),declaration_id uuid not null,
 seq int not null,name text not null,quantity int not null check(quantity between 1 and 99999),
 power numeric(12,3) check(power>0 and power<'Infinity'),unit text not null check(unit in ('W','kW')),
 voltage text,plate text,simultaneous boolean,
 watts numeric(22,3) generated always as (quantity*power*case when unit='kW' then 1000 else 1 end) stored,
 primary key(context_id,id),unique(context_id,declaration_id,seq),
 foreign key(context_id,declaration_id) references infra.load_declarations
);
create table infra.load_reviews(
 context_id uuid not null,id uuid default gen_random_uuid(),declaration_id uuid not null,
 state text not null check(state in ('review','accepted','rectify')),reason text not null,
 reviewer uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,declaration_id) references infra.load_declarations
);
create index infra_load_review_recent on infra.load_reviews(context_id,declaration_id,at desc);
create table infra.field_checks(
 context_id uuid not null,id uuid default gen_random_uuid(),item_id uuid not null,expected int not null check(expected>=0),
 observed int not null check(observed>=0),action_needed text not null,file_id uuid,observation text,
 actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,item_id) references infra.load_items,
 foreign key(context_id,file_id) references infra.files
);
create index infra_load_checks on infra.field_checks(context_id,item_id,at desc);

-- Power, water and hydrant supply remain independent networks.
create table infra.network_nodes(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),
 network text not null check(network in ('power','distribution','hydrant_supply','sewage')),
 kind text not null,code text not null,label text not null,sector text not null,source_id text,source_version text,
 location_id uuid,linked_id uuid,condition text not null,responsible text not null,specification text,
 capacity numeric(16,4) check(capacity>0 and capacity<'Infinity'),capacity_unit text,
 pump_type text,flow numeric(16,4) check(flow>=0 and flow<'Infinity'),flow_unit text,
 depth_m numeric(14,3) check(depth_m>=0 and depth_m<'Infinity'),
 pressure numeric(14,3) check(pressure>=0 and pressure<'Infinity'),pressure_unit text,
 maintenance_on date,version int not null default 1,
 actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,network,code),unique(context_id,network,source_id),
 foreign key(context_id,location_id) references infra.locations,foreign key(context_id,linked_id) references infra.network_nodes,
 check((source_id is null)=(source_version is null)),
 check((capacity is null)=(capacity_unit is null)),check((flow is null)=(flow_unit is null)),
 check((pressure is null)=(pressure_unit is null)),
 check(case network when 'power' then kind in ('main','pole','transformer','connection','point','generator','circuit')
 when 'sewage' then kind in ('outlet','pump','connection','other')
 else kind in ('supply','hydrant','valve','tap','reservoir','pump','well','irrigation','connection','other') end)
);
create table infra.node_events(
 context_id uuid not null,id uuid default gen_random_uuid(),node_id uuid not null,kind text not null,
 reason text not null,condition text,maintenance_on date,snapshot jsonb,
 actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,node_id) references infra.network_nodes
);
create index infra_node_events on infra.node_events(context_id,node_id,at desc);
create table infra.power_entries(
 context_id uuid not null,id uuid default gen_random_uuid(),point_id uuid not null,code text not null,source_id uuid,
 declared_w numeric(18,3) check(declared_w>=0 and declared_w<'Infinity'),
 specification text,cable_plan text,water text,sewage text,requires_meter boolean not null,meter_type text,
 analysis text not null,exception text,approved_at timestamptz,starts_at timestamptz not null,ends_at timestamptz not null,
 technician text not null,actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 version int not null default 1,primary key(context_id,id),unique(context_id,point_id,code),
 foreign key(context_id,point_id) references infra.service_points,foreign key(context_id,source_id) references infra.network_nodes,
 check(ends_at>starts_at and isfinite(starts_at) and isfinite(ends_at)),
 check(not requires_meter or meter_type is not null),check(approved_at is null or specification is not null or exception is not null)
);
create table infra.entry_reviews(
 context_id uuid not null,id uuid default gen_random_uuid(),entry_id uuid not null,version int not null,
 snapshot jsonb not null,reason text not null,actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,entry_id,version),foreign key(context_id,entry_id) references infra.power_entries
);
create table infra.meter_assignments(
 context_id uuid not null,id uuid default gen_random_uuid(),entry_id uuid not null,asset_id uuid not null,
 starts_at timestamptz not null,ends_at timestamptz not null,installed_at timestamptz,released_at timestamptz,
 actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 installed_by uuid,released_by uuid,reason text,version int not null default 1,
 primary key(context_id,id),foreign key(context_id,entry_id) references infra.power_entries,
 foreign key(context_id,asset_id) references infra.assets,check(ends_at>starts_at)
);
create index infra_meter_asset on infra.meter_assignments(context_id,asset_id,starts_at,ends_at) where released_at is null;
create index infra_meter_entry on infra.meter_assignments(context_id,entry_id,starts_at,ends_at) where released_at is null;
alter table infra.reservations add foreign key(context_id,assignment_id) references infra.meter_assignments deferrable initially deferred;
alter table infra.stock_movements add foreign key(context_id,assignment_id) references infra.meter_assignments deferrable initially deferred;

-- Only cumulative readings on the fair's own main supply or circuit.
-- A change, reset or missing segment breaks the interval, never an estimate.
create table infra.park_readings(
 context_id uuid not null,id uuid default gen_random_uuid(),node_id uuid not null,device text not null,
 at timestamptz not null,kwh numeric(18,3) not null check(kwh>=0 and kwh<'Infinity'),
 discontinuity text check(discontinuity in ('reset','gap','replacement')),
 actor uuid not null default auth.uid(),recorded_at timestamptz not null default now(),notes text,
 primary key(context_id,id),unique(context_id,node_id,at),foreign key(context_id,node_id) references infra.network_nodes
);
select infra.seal();

-- Field crews receive this document only for a location currently assigned to
-- their shift. No order data, phone or email is included in this projection.
create function infra.site_access(c uuid,lid uuid,r text[]) returns boolean language sql stable set search_path='' as $$
 select r && array['technical','coord','central','audit'] or ('field'=any(r) and exists(
  select from infra.requests t join infra.visits v on v.context_id=t.context_id and v.request_id=t.id
  where t.context_id=c and t.location_id=lid and v.finished_at is null and infra.mine(c,v.shift_id)))
$$;
create function infra.current_point(c uuid,pid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from infra.service_points s where s.context_id=c and s.id=pid
  and infra.check_location(c,s.location_id,s.occupancy_key))
$$;
create function infra.valid_load(inv infra.invites) returns void language plpgsql stable set search_path='' as $$
begin
 perform infra.require(exists(select from infra.load_invitations l join infra.service_points s
  on s.context_id=l.context_id and s.id=l.point_id
  where l.context_id=inv.context_id and l.id=inv.id and inv.location_id=s.location_id and inv.occupancy_key=s.occupancy_key
   and infra.current_point(s.context_id,s.id)),
   'Este convite já não corresponde ao responsável ou à planta vigente. Peça uma nova conferência à sala.');
end $$;

create function infra.point_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare pid uuid:=(d->>'point_id')::uuid; lid uuid:=(d->>'location_id')::uuid;x infra.locations;
 p infra.service_points; occ record; tmpl uuid; new_id uuid; channel text; current_link infra.invites;
 decl infra.load_declarations; evt text:=d->>'event'; photo uuid:=(d->>'file_id')::uuid; checked infra.load_items;
begin
 if a='point' then
  perform infra.require((d->>'confirmed')::boolean,'Confirme o local e o ocupante vigente.');
  if lid is null then lid:=infra.register_location(c,d); end if;
  select * into x from infra.locations where context_id=c and id=lid for update;
  perform infra.require(found and x.occupancy_key is not null and infra.check_location(c,lid,x.occupancy_key),
    'Conferir responsável. Revise a ocupação e a referência do local antes de continuar.');
  select * into occ from infra.occupancy(c,x.lot_id);
  if x.lot_id is not null then
   perform infra.require(occ.operator_id=(d->>'operator_id')::uuid and not occ.conflict and occ.ref=x.occupancy_key,
    'Conferir responsável. O vínculo comercial ou o operador mudou.');
  end if;
  insert into infra.service_points(context_id,location_id,occupancy_key,operator_id,operator_name,external)
  values(c,lid,x.occupancy_key,occ.operator_id,coalesce(occ.operator_name,infra.required(d,'operator_name')),coalesce((d->>'external')::boolean,true))
  on conflict(context_id,location_id,occupancy_key) do update set verified_at=now(),verified_by=auth.uid()
   where (d->>'recheck')::boolean
  returning id into pid;
  perform infra.require(found,'O ponto já foi conferido. Reabra a ficha.');
  return jsonb_build_object('id',pid,'location_id',lid);
 end if;
 select * into p from infra.service_points where context_id=c and id=pid for update;
 perform infra.require(found,'Ponto não encontrado.');
 if a='load_event' and evt='revoked' then
  update infra.invites i set revoked_at=now() from infra.load_invitations h where h.context_id=c and h.id=i.id and h.point_id=pid
   and i.context_id=c and i.id=(d->>'id')::uuid and i.revoked_at is null returning i.id into new_id;
  perform infra.require(found,'Convite não disponível.');
  insert into infra.load_events(context_id,invitation_id,action,reason) values(c,new_id,evt,infra.required(d,'reason',500));
  return jsonb_build_object('id',new_id);
 end if;
 perform infra.require(infra.current_point(c,pid),'Conferir responsável. Revise a ocupação vigente.');
 if a='invite_load' then
  perform infra.require((d->>'confirmed')::boolean,'Confira o destinatário antes de gerar o convite.');
  select id into tmpl from infra.templates where context_id=c and kind='load' and approved_at is not null order by version desc limit 1;
  -- Supersede only outstanding invitations. Accepted receipts retain their own access.
  update infra.invites i set revoked_at=now() from infra.load_invitations h where h.context_id=c and h.point_id=pid
    and i.context_id=c and i.id=h.id and i.revoked_at is null
    and not exists(select from infra.load_declarations y where y.context_id=c and y.invitation_id=i.id);
  channel:=infra.required(d,'reviewed_contact');
  new_id:=infra.invite(c,'load',decode(d->>'fingerprint','hex'),null,p.location_id,p.occupancy_key);
  insert into infra.load_invitations(context_id,id,point_id,template_id,reviewed_contact) values(c,new_id,pid,tmpl,channel);
  insert into infra.load_events(context_id,invitation_id,action) values(c,new_id,'prepared');
 elsif a='load_event' then
  select i.* into current_link from infra.invites i join infra.load_invitations h on h.context_id=i.context_id and h.id=i.id
   where h.context_id=c and h.point_id=pid and h.id=(d->>'id')::uuid and i.revoked_at is null and i.expires_at>now()
    and not exists(select from infra.load_declarations z where z.context_id=c and z.invitation_id=i.id);
  perform infra.require(found and evt in ('manual','reminder'),'Convite indisponível.');
  perform infra.require(not exists(select from infra.load_events h where h.context_id=c and h.invitation_id=current_link.id
    and h.action=evt and h.at>now()-interval '24 hours'),'Já há um registro nas últimas 24 horas.');
  insert into infra.load_events(context_id,invitation_id,action,reason) values(c,current_link.id,evt,infra.required(d,'reason',500)) returning id into new_id;
 else
  select * into decl from infra.load_declarations z where z.context_id=c and z.point_id=pid order by z.version desc limit 1;
  perform infra.require(decl.id=(d->>'declaration_id')::uuid,'Uma nova declaração chegou. Confira a versão atual.');
  if a='review_load' then
   perform infra.require(d->>'state'<>'accepted' or (decl.accepted_at is not null and (d->>'confirmed')::boolean),
    'Aprovação requer declaração completa, termo aceito e revisão.');
   insert into infra.load_reviews(context_id,declaration_id,state,reason) values(c,decl.id,d->>'state',infra.required(d,'reason',1200)) returning id into new_id;
  else
   select * into checked from infra.load_items where context_id=c and declaration_id=decl.id and id=(d->>'item_id')::uuid;
   perform infra.require(found,'Confira a linha declarada.');
   if photo is not null then
    perform infra.require(exists(select from infra.files f where f.context_id=c and f.id=photo and f.confirmed_at is not null
     and f.declaration_id=decl.id and f.mime like 'image/%' and not f.restricted and f.kind='load'),'Confira a foto da vistoria.');
   end if;
   insert into infra.field_checks(context_id,item_id,expected,observed,action_needed,file_id,observation)
   values(c,checked.id,(d->>'expected')::int,(d->>'observed')::int,infra.required(d,'action_needed',600),photo,d->>'observation')
   returning id into new_id;
  end if;
 end if;
 return jsonb_build_object('id',new_id);
end $$;

-- Seeing the link in an external preview never consumes it. The page explicitly
-- opens the form via POST using the restricted session and records that action.
create function infra.load_form(inv infra.invites) returns jsonb language plpgsql set search_path='' as $$
declare v jsonb;
begin
 insert into infra.load_events(context_id,invitation_id,action) values(inv.context_id,inv.id,'viewed') on conflict do nothing;
 select jsonb_build_object('edition',x.edition,'code',l.code,'place',l.label,'sector',l.sector,
   'operator',p.operator_name,'draft',(select jsonb_build_object('fields',u.fields,'version',u.version,'at',u.at) from infra.load_drafts u where u.context_id=x.id and u.invite_id=h.id),
   'term_id',t.id,'term',t.body,'term_version',t.version,'submitted',z.id is not null,
   'version',coalesce(z.version,(select coalesce(max(y.version),0)+1 from infra.load_declarations y where y.context_id=x.id and y.point_id=p.id)))
 into v from infra.load_invitations h join infra.contexts x on x.id=h.context_id
 join infra.service_points p on p.context_id=x.id and p.id=h.point_id join infra.locations l on l.context_id=x.id and l.id=p.location_id
 left join infra.templates t on t.context_id=x.id and t.id=h.template_id
 left join infra.load_declarations z on z.context_id=x.id and z.invitation_id=h.id
 where h.context_id=inv.context_id and h.id=inv.id;
 return v;
end $$;

create function infra.submit_load(inv infra.invites,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare c uuid:=inv.context_id; h infra.load_invitations; t infra.templates; prev infra.load_declarations;
 i uuid; n int:=0; it jsonb; line infra.load_items; sum_watts numeric:=0; partial boolean:=false;
 accepted timestamptz; photo uuid:=(d->>'file_id')::uuid; contact_phone text:=regexp_replace(d->>'phone','[^0-9]','','g');
 site infra.locations;
 mail text:=lower(infra.required(d,'email',254));
begin
 select * into strict h from infra.load_invitations where context_id=c and id=inv.id for update;
 perform infra.valid_load(inv);
 perform infra.require(not exists(select from infra.load_declarations where context_id=c and invitation_id=h.id),
    'A declaração já foi recebida. Solicite outro convite para retificar.');
 select * into prev from infra.load_declarations where context_id=c and point_id=h.point_id order by version desc limit 1;
 perform infra.require(coalesce(prev.version,0)+1=(d->>'version')::int,'A versão mudou. Abra o convite outra vez.');
 perform infra.require(jsonb_typeof(d->'items')='array' and jsonb_array_length(d->'items') between 1 and 100,
    'Adicione de um a cem equipamentos.');
 perform infra.require(mail ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' and contact_phone ~ '^(55)?[1-9][0-9]{9,10}$',
    'Confira o e-mail e o telefone com DDD.');
 if h.template_id is not null then
  select * into t from infra.templates where context_id=c and kind='load' and approved_at is not null order by version desc limit 1;
  perform infra.require(t.id=h.template_id and (d->>'term_id')::uuid=t.id,'O termo foi revisto. Solicite um novo convite.');
 end if;
 perform infra.require((d->>'confirmed')::boolean,'Revise o resumo antes de enviar.');
 -- No inferred engineering decisions. Recompute every subtotal in decimal on
 -- the server. Unknown nameplate ratings are NULL, never counted as zero.
 for it in select value from jsonb_array_elements(d->'items') loop
  perform infra.require((it->>'quantity') ~ '^[1-9][0-9]{0,4}$' and it->>'unit' in ('W','kW'),
    'Quantidade deve ser inteira e positiva. Escolha W ou kW.');
  if nullif(it->>'power','') is null then partial:=true;
  else
   perform infra.require((it->>'power') ~ '^[0-9]{1,9}([.][0-9]{1,3})?$' and (it->>'power')::numeric>0,
    'Informe potência positiva com até três casas decimais.');
  end if;
 end loop;
 if t.id is not null and not partial then
  perform infra.require((d->>'accepted')::boolean,'Confirme o aceite do termo.');
  accepted:=clock_timestamp();
 end if;
 select * into strict site from infra.locations where context_id=c and id=inv.location_id;
 insert into infra.load_declarations(context_id,code,place,point_id,invitation_id,version,previous_id,template_id,term_version,term_body,
   company,declarant,email,phone,water,sewage,notes,accepted_at,confirmation)
 values(c,site.code,site.label,h.point_id,h.id,coalesce(prev.version,0)+1,prev.id,t.id,t.version,t.body,infra.required(d,'company'),
   infra.required(d,'declarant'),mail,contact_phone,(d->>'water')::boolean,(d->>'sewage')::boolean,left(d->>'notes',1500),
   accepted,case when accepted is not null then 'private_link' else 'draft' end) returning id into i;
 for it in select value from jsonb_array_elements(d->'items') loop
  n:=n+1;
  insert into infra.load_items(context_id,declaration_id,seq,name,quantity,power,unit,voltage,plate,simultaneous)
  values(c,i,n,infra.required(it,'name',120),(it->>'quantity')::int,nullif(it->>'power','')::numeric,it->>'unit',
    left(it->>'voltage',80),left(it->>'plate',300),(it->>'simultaneous')::boolean) returning * into line;
  sum_watts:=sum_watts+coalesce(line.watts,0);
 end loop;
 if photo is not null then
  update infra.files set declaration_id=i,point_id=h.point_id,location_id=inv.location_id,confirmed_at=clock_timestamp()
  where context_id=c and id=photo and invite_id=h.id and kind='load' and mime like 'image/%' and confirmed_at is null and created_at>now()-interval '24 hours';
  perform infra.require(found,'Envie novamente a foto da placa.');
 end if;
 delete from infra.load_drafts where context_id=c and invite_id=inv.id;
 insert into infra.load_events(context_id,invitation_id,action) values(c,inv.id,'submitted');
 return jsonb_build_object('id',i,'watts',sum_watts,'partial',partial,'accepted',accepted is not null);
end $$;
select infra.seal();

-- The printable copy is reconstructed from the frozen submission only. No
-- subsequent field assessment or private contact is part of this payload.
create function infra.declared(c uuid,i uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',d.id,'version',d.version,'company',d.company,'declarant',d.declarant,
  'at',d.at,'accepted_at',d.accepted_at,'confirmation',d.confirmation,'term',d.term_body,'term_version',d.term_version,
  'water',d.water,'sewage',d.sewage,'notes',d.notes,'edition',x.edition,'place',d.place,'code',d.code,
  'watts',b.total,'partial',b.partial,'items',b.items)
 from infra.load_declarations d join infra.contexts x on x.id=c
 cross join lateral (select sum(a.watts) total,bool_or(a.watts is null) partial,
  jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'quantity',a.quantity,'unit',a.unit,
    'power',a.power,'watts',a.watts,'voltage',a.voltage,'plate',a.plate,'simultaneous',a.simultaneous) order by a.seq) items
  from infra.load_items a where a.declaration_id=d.id and a.context_id=c) b
 where d.context_id=c and d.id=i
$$;
create function infra.load_receipt(inv infra.invites) returns jsonb language sql stable set search_path='' as $$
 select infra.declared(inv.context_id,y.id)-'id' from infra.load_declarations y
 where y.context_id=inv.context_id and y.invitation_id=inv.id
$$;

create function infra.load_details(c uuid,i uuid,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare p infra.service_points;
begin
 select s.* into p from infra.load_declarations d join infra.service_points s on s.context_id=c and s.id=d.point_id
 where d.context_id=c and d.id=i;
 perform infra.require(found and ('technical'=any(r) or (infra.site_access(c,p.location_id,r) and infra.current_point(c,p.id))),
    'Declaração indisponível para esta atribuição.');
 return infra.declared(c,i)||jsonb_build_object('point_id',p.id,'current',infra.current_point(c,p.id),
 'latest',i=(select g.id from infra.load_declarations g where g.context_id=c and g.point_id=p.id order by g.version desc limit 1),
 'checks',(select coalesce(jsonb_agg(jsonb_build_object('id',k.id,'item_id',k.item_id,'expected',k.expected,
   'observed',k.observed,'action_needed',k.action_needed,'at',k.at,'actor_name',(select z.nome_exibicao from public.org_members z join infra.contexts l on l.org_id=z.org_id and l.id=c where z.user_id=k.actor),'observation',k.observation,
   'file_id',case when 'technical'=any(r) then k.file_id end) order by k.at desc),'[]')
   from infra.field_checks k join infra.load_items b on b.context_id=c and b.id=k.item_id
   where k.context_id=c and b.declaration_id=i),
 'reviews',(select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'at',v.at,'state',v.state,
   'reviewer_name',(select z.nome_exibicao from public.org_members z join infra.contexts l on l.org_id=z.org_id and l.id=c where z.user_id=v.reviewer),'reason',v.reason) order by v.at desc),'[]') from infra.load_reviews v where v.context_id=c and v.declaration_id=i),
 'previous_id',case when 'technical'=any(r) then (select previous_id from infra.load_declarations where context_id=c and id=i) end);
end $$;
-- No buyer or operator directory in this geometry projection. Structure
-- centroids are displayed as grouped references, never as equipment positions.
create function infra.food_sites(c uuid)
returns table(id uuid,project_id uuid,edition int,entity_id uuid,structure_id uuid,code text,label text,
 structure_code text,structure_name text,physical_reference text,source_precision text,anchor_id uuid,anchor text,
 position_xz jsonb,location_id uuid,read_at timestamptz) language sql stable set search_path='' as $$
 select g.id,x.project_id,x.edition,g.entity_id,g.structure_id,g.public_identifier,g.name,g.structure_code,g.structure_name,
   g.physical_reference,g."precision",a.entity_id,
   case when a.entity_id is null then 'unlocated' when g.entity_id=a.entity_id then 'marker' else 'structure' end,
   a.pos,l.id,statement_timestamp()
 from infra.contexts x join gastro_private.points g on g.project_id=x.project_id
 left join infra.locations l on l.context_id=c and l.lot_id=g.id
 left join lateral (
   select m.entity_id,
    case when m.geometry->>'type'='Point' then m.geometry->'coordinates'
     else (select jsonb_build_array((max((v->>0)::numeric)+min((v->>0)::numeric))/2,
            (max((v->>1)::numeric)+min((v->>1)::numeric))/2)
       from jsonb_array_elements(m.geometry->'coordinates'->0) v) end pos
   from public.map_entity_geometries m
   join public.map_entities e on e.id=m.entity_id and e.project_id=x.project_id and not e.is_archived
   where m.project_id=x.project_id and m.entity_id in (g.entity_id,g.structure_id) and m.is_current
    and jsonb_typeof(m.geometry->'coordinates')='array' and jsonb_array_length(m.geometry->'coordinates')>0
   order by (m.entity_id=g.entity_id) desc,m.version desc limit 1
 ) a on true
 where x.id=c
$$;
-- Sort each group of digits by its value, including mixed identifiers such
-- as P2-B10. The original code and UUID break ties such as B02 and B2.
create function infra.energy_sort_key(value text) returns jsonb[] language sql immutable strict parallel safe set search_path='' as $$
 select array(
  select case when token[1] ~ '^[0-9]+$' then to_jsonb(token[1]::numeric) else to_jsonb(lower(token[1])) end
  from regexp_matches(value,'[0-9]+|[^0-9]+','g') with ordinality as parts(token,n) order by n)
$$;
create function infra.point_data(c uuid,pid uuid,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare p infra.service_points; l infra.locations; current_site boolean; restricted boolean:='technical'=any(r);
begin
 select * into p from infra.service_points where context_id=c and id=pid;
 perform infra.require(found and infra.site_access(c,p.location_id,r),'Ponto não disponível para esta atribuição.');
 select * into strict l from infra.locations where context_id=c and id=p.location_id;
 current_site:=infra.current_point(c,pid);
 perform infra.require(restricted or current_site,'Conferir responsável. A ocupação ou a planta mudou.');
 return jsonb_build_object('id',p.id,'location_id',p.location_id,'lot_id',l.lot_id,'entity_id',l.entity_id,
  'code',l.code,'place',l.label,'sector',l.sector,'operator',p.operator_name,'external',p.external,'current',current_site,
  'default_metering',p.external and (select external_metering from infra.contexts where id=c),
  'invitations',case when restricted then (
    select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'issued_at',i.issued_at,'revoked_at',i.revoked_at,
     'expires_at',i.expires_at,'reviewed_contact',h.reviewed_contact,'declaration_id',d.id,
     'events',(select jsonb_agg(jsonb_build_object('at',v.at,'action',v.action,'reason',v.reason) order by v.at desc)
      from infra.load_events v where v.context_id=c and v.invitation_id=h.id)) order by i.issued_at desc),'[]')
    from infra.load_invitations h join infra.invites i on i.context_id=c and i.id=h.id
    left join infra.load_declarations d on d.context_id=c and d.invitation_id=h.id
    where h.context_id=c and h.point_id=p.id) else '[]' end,
  'declarations',(select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'version',d.version,'at',d.at,
    'watts',(select sum(watts) from infra.load_items where context_id=c and declaration_id=d.id),
    'partial',exists(select from infra.load_items where context_id=c and declaration_id=d.id and watts is null),
    'accepted',d.accepted_at is not null,'review',(select state from infra.load_reviews where context_id=c and declaration_id=d.id order by at desc limit 1)) order by d.version desc),'[]')
    from infra.load_declarations d where d.context_id=c and d.point_id=pid),
  'entries',(select coalesce(jsonb_agg((to_jsonb(e)-'context_id')||jsonb_build_object(
    'source',(select n.code from infra.network_nodes n where n.context_id=c and n.id=e.source_id),
    'history',case when restricted then (select coalesce(jsonb_agg(to_jsonb(h)-'context_id' order by h.version desc),'[]')
     from infra.entry_reviews h where h.context_id=c and h.entry_id=e.id) else '[]' end,
    'meters',(select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'asset_id',k.id,'code',k.code,'serial',k.serial,
      'capacity',k.capacity,'capacity_unit',k.capacity_unit,'starts_at',u.starts_at,'ends_at',u.ends_at,
      'installed_at',u.installed_at,'released_at',u.released_at,'reason',u.reason,'version',u.version) order by u.at desc),'[]')
     from infra.meter_assignments u join infra.assets k on k.context_id=c and k.id=u.asset_id where u.context_id=c and u.entry_id=e.id))
    order by infra.energy_sort_key(e.code),e.code,e.id),'[]') from infra.power_entries e where e.context_id=c and e.point_id=pid));
end $$;

create function infra.network_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
begin
 case
 when a in ('point','invite_load','load_event','review_load','check_load') then return infra.point_command(c,a,d);
 when a in ('entry','assign_meter','remove_meter') then return infra.entry_command(c,a,d);
 when a in ('node','mount','reading','test','license','edge','survey') then return infra.node_command(c,a,d);
 when a in ('interference','notice') then return infra.risk_command(c,a,d);
 else raise exception 'Ação de rede indisponível.';
 end case;
end $$;
create function infra.network_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare i uuid:=(f->>'id')::uuid; l uuid:=(f->>'location_id')::uuid;
 take int:=least(coalesce((f->>'limit')::int,40),100); skip int:=coalesce((f->>'offset')::int,0);
 q text:='%'||coalesce(f->>'q','')||'%'; pid uuid;
begin
 if a='food' then
  return (with sites as materialized (
    select b.*,infra.energy_sort_key(b.code) sort_key from infra.food_sites(c) b where (i is null or b.id=i)
     and (f->>'anchor' is null or b.anchor=f->>'anchor')
     and concat_ws(' ',b.code,b.label,b.structure_name,b.structure_code,b.physical_reference) ilike q)
    select jsonb_build_object('total',(select count(*) from sites),
     'rows',coalesce(jsonb_agg(to_jsonb(s)-'sort_key' order by s.sort_key,s.code,s.id),'[]'))
    from (select * from sites order by sort_key,code,id limit take offset skip) s);
 end if;
 if a='point' then
  if i is not null then return infra.point_data(c,i,r); end if;
  if f->>'lot_id' is not null then
   perform infra.authorize(c,'technical');
   return (select jsonb_build_object('id',b.id,'code',b.public_identifier,'label',coalesce(b.display_name,e.name),
     'operator_id',o.operator_id,'operator',o.operator_name,'conflict',o.conflict or o.operator_id is null,
     'since_date',o.since_date,'until_date',o.until_date,'sector',p.sector,'location_id',p.id,'point_id',s.id,'stale',s.id is not null and not infra.current_point(c,s.id),'read_at',statement_timestamp())
     from infra.contexts x join public.commercial_lots b on b.project_id=x.project_id and b.id=(f->>'lot_id')::uuid and b.archived_at is null
     join public.map_entities e on e.project_id=b.project_id and e.id=b.entity_id and not e.is_archived
     left join lateral infra.occupancy(c,b.id) o on true
     left join infra.locations p on p.context_id=c and p.lot_id=b.id
     left join infra.service_points s on s.context_id=c and s.location_id=p.id and s.occupancy_key=o.ref
     where x.id=c);
  end if;
  perform infra.require(infra.site_access(c,l,r),'Local não atribuído.');
  select s.id into pid from infra.service_points s where s.context_id=c and s.location_id=l and infra.current_point(c,s.id);
  return case when pid is not null then infra.point_data(c,pid,r) end;
 end if;
 if a='declaration' then return infra.load_details(c,i,r); end if;
 if a='energy' then return infra.energy_data(c,f,r); end if;
 if a='meters' then return infra.meter_data(c,f,r); end if;
 if a='notices' then return infra.notices(c,f,r); end if;
 if a in ('water','networks','load_history') then return infra.node_data(c,a,f,r); end if;
 raise exception 'Consulta de rede indisponível.';
end $$;
select infra.seal();

create function infra.entry_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare p infra.service_points; e infra.power_entries; w infra.meter_assignments; existing uuid:=(d->>'id')::uuid;
 next_id uuid:=coalesce(existing,gen_random_uuid()); operation text:=d->>'operation'; asset uuid:=(d->>'asset_id')::uuid;
 input_source uuid:=(d->>'source_id')::uuid; why text:=nullif(btrim(d->>'exception'),''); required_meter boolean;
 approved boolean:=coalesce((d->>'approved')::boolean,false); k infra.assets;
begin
 if a='entry' then
  select * into p from infra.service_points where context_id=c and id=(d->>'point_id')::uuid for update;
  perform infra.require(found and infra.current_point(c,p.id),'Confira o responsável pelo ponto.');
  required_meter:=coalesce((d->>'requires_meter')::boolean,p.external and (select external_metering from infra.contexts where id=c));
  if not required_meter then
   perform infra.require(why is not null and (d->>'confirmed')::boolean,'Registre a justificativa de dispensa de medição.');
   if p.external and (select external_metering from infra.contexts where id=c) then perform infra.authorize(c,'coord'); end if;
  end if;
  if approved then
   perform infra.require((d->>'confirmed')::boolean and (nullif(btrim(d->>'specification'),'') is not null or why is not null),
    'Confirme a análise e registre a especificação ou justificativa do profissional.');
  end if;
  perform infra.require(input_source is null or exists(select from infra.network_nodes n where n.context_id=c and n.id=input_source and n.network='power'),
    'Confira a origem da alimentação.');
  if existing is not null then
   select * into e from infra.power_entries where context_id=c and id=existing and point_id=p.id for update;
   perform infra.require(found,'Entrada indisponível.');
   perform infra.version(e.version,d);
   perform infra.require(not exists(select from infra.meter_assignments where context_id=c and entry_id=e.id and released_at is null),
    'Retire ou libere o medidor antes de revisar a entrada.');
   perform infra.required(d,'reason',600);
  end if;
  insert into infra.power_entries as old(context_id,id,point_id,code,source_id,declared_w,specification,cable_plan,water,sewage,
    requires_meter,meter_type,analysis,exception,approved_at,starts_at,ends_at,technician)
   values(c,next_id,p.id,upper(infra.required(d,'code',70)),input_source,(d->>'declared_w')::numeric,
    d->>'specification',d->>'cable_plan',d->>'water',d->>'sewage',required_meter,
    case when required_meter then infra.required(d,'meter_type') end,infra.required(d,'analysis',1200),why,
    case when approved then clock_timestamp() end,(d->>'starts_at')::timestamptz,(d->>'ends_at')::timestamptz,infra.required(d,'technician'))
  on conflict(context_id,id) do update set code=excluded.code,source_id=excluded.source_id,declared_w=excluded.declared_w,
   specification=excluded.specification,cable_plan=excluded.cable_plan,water=excluded.water,sewage=excluded.sewage,requires_meter=excluded.requires_meter,
   meter_type=excluded.meter_type,analysis=excluded.analysis,exception=excluded.exception,approved_at=excluded.approved_at,
   starts_at=excluded.starts_at,ends_at=excluded.ends_at,technician=excluded.technician,actor=auth.uid(),at=clock_timestamp(),version=old.version+1
  returning * into e;
  insert into infra.entry_reviews(context_id,entry_id,version,snapshot,reason) values(c,e.id,e.version,to_jsonb(e),coalesce(d->>'reason','Cadastro'));
  return jsonb_build_object('id',e.id,'version',e.version);
 end if;
 perform infra.require((d->>'confirmed')::boolean,'Confirme a conferência do patrimônio.');
 select * into e from infra.power_entries where context_id=c and id=(d->>'entry_id')::uuid for update;
 perform infra.require(found,'Confira a entrada.');
 select * into strict p from infra.service_points where context_id=c and id=e.point_id;
 perform infra.version(e.version,d);
 if existing is not null then
  select * into w from infra.meter_assignments where context_id=c and id=existing and entry_id=e.id and released_at is null for update;
  perform infra.require(found,'O vínculo já mudou. Confira a entrada.');
  asset:=w.asset_id;
 end if;
 if a='remove_meter' then
  perform infra.require(w.id is not null,'Selecione a instalação ou reserva.');
  perform infra.required(d,'reason',600);
  operation:=case when w.installed_at is null then 'cancel' else 'remove' end;
 else
  perform infra.require(infra.current_point(c,p.id) and e.requires_meter and e.approved_at is not null,'Confira a ocupação e a aprovação técnica da entrada.');
  perform infra.require((operation='reserve' and existing is null) or (operation='install' and w.installed_at is null
    and e.starts_at<=now() and now()<e.ends_at),'Ação incompatível com a janela da entrada.');
  select * into k from infra.assets where context_id=c and id=asset;
  perform infra.require(k.meter_type=e.meter_type and k.current_edition and k.condition='fit' and k.custody='depot',
    'Confira a compatibilidade, a condição e a custódia do medidor.');
  perform infra.require(not exists(select from infra.meter_assignments m where m.context_id=c and m.id<>next_id
    and m.entry_id=e.id and m.released_at is null and m.starts_at<e.ends_at and m.ends_at>e.starts_at),
    'A entrada já tem um medidor para este período.');
 end if;
 perform infra.meter_stock(c,asset,next_id,operation,e.starts_at,e.ends_at,p.location_id,(d->>'depot_id')::uuid,coalesce(d->>'condition','fit'));
 if existing is null then
  insert into infra.meter_assignments(context_id,id,asset_id,entry_id,starts_at,ends_at,installed_at,installed_by)
   values(c,next_id,asset,e.id,e.starts_at,e.ends_at,case when operation='install' then clock_timestamp() end,case when operation='install' then auth.uid() end);
 elsif a='remove_meter' then
  update infra.meter_assignments set released_at=clock_timestamp(),released_by=auth.uid(),reason=d->>'reason',version=version+1 where context_id=c and id=next_id;
 else
  update infra.meter_assignments set installed_at=clock_timestamp(),installed_by=auth.uid(),version=version+1 where context_id=c and id=next_id;
 end if;
 update infra.power_entries set version=version+1 where context_id=c and id=e.id;
 return jsonb_build_object('id',next_id,'entry_id',e.id,'version',e.version+1);
end $$;

-- Re-evaluate at every start/end, including non-plan reservations. Simultaneous
-- demand and availability values reported together always refer to one instant.
create function infra.meter_coverage(c uuid,lo timestamptz,hi timestamptz,sector_filter text)
returns table(meter_type text,at_time timestamptz,needed bigint,installed bigint,reserved bigint,free bigint,unavailable bigint,missing bigint)
language sql stable set search_path='' as $$
 with plans as materialized (
  select e.id,e.meter_type,e.starts_at,e.ends_at from infra.power_entries e
   join infra.service_points s on s.context_id=c and s.id=e.point_id join infra.locations l on l.context_id=c and l.id=s.location_id
   where e.context_id=c and e.requires_meter and e.starts_at<hi and e.ends_at>lo and (sector_filter is null or l.sector=sector_filter)
    and infra.current_point(c,s.id)
 ), assets as materialized (select a.id,a.meter_type from infra.assets a where a.context_id=c and a.meter_type is not null and a.current_edition),
 ticks as (
  select greatest(lo,b.starts_at) t from plans b union select b.ends_at from plans b where b.ends_at<hi
  union select h.starts_at from infra.reservations h join assets k on k.id=h.asset_id where h.context_id=c and h.released_at is null and h.starts_at>=lo and h.starts_at<hi
  union select h.ends_at from infra.reservations h join assets k on k.id=h.asset_id where h.context_id=c and h.released_at is null and h.ends_at>=lo and h.ends_at<hi
 ), need as (
   select t,b.meter_type,count(*) required_count,count(m.id) filter(where m.installed_at is not null) fitted,
    count(m.id) filter(where m.installed_at is null) held
   from ticks join plans b on b.starts_at<=t and b.ends_at>t
   left join infra.meter_assignments m on m.context_id=c and m.entry_id=b.id and m.released_at is null
    and m.starts_at<=t and m.ends_at>t
   group by t,b.meter_type
 ), states as (
  select n.*,s.available,greatest(0,s.all_units-n.fitted-n.held-s.available) blocked,
   greatest(0,n.required_count-n.fitted-n.held-s.available) shortage
   from need n cross join lateral (
    select count(*) all_units,count(f.id) available from assets k left join infra.free_assets(c,n.t,n.t+interval '1 microsecond') f on f.id=k.id
    where k.meter_type=n.meter_type) s
 )
 select distinct on (v.meter_type) v.meter_type,v.t,v.required_count,v.fitted,v.held,v.available,v.blocked,v.shortage
 from states v order by v.meter_type,v.shortage desc,v.required_count desc,v.t
$$;

create function infra.meter_data(c uuid,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare lo timestamptz:=coalesce((f->>'from')::timestamptz,now()); hi timestamptz:=coalesce((f->>'to')::timestamptz,'infinity');
 target uuid:=(f->>'entry_id')::uuid; e infra.power_entries; q text:='%'||coalesce(f->>'q','')||'%';
begin
 perform infra.require(r && array['technical','stock','coord','audit'] and lo<hi,'Confira o período e a permissão de inventário.');
 if f->>'source'='depots' then
  perform infra.authorize(c,'technical');
  return (with rows as materialized (
   select d.id,d.code,s.path label,infra.energy_sort_key(d.code) sort_key from infra.depots d join infra.stock_paths(c) s on s.id=d.id
    where d.context_id=c and d.active and concat_ws(' ',s.path,d.code) ilike q)
   select jsonb_build_object('total',(select count(*) from rows),'rows',coalesce(jsonb_agg(to_jsonb(t)-'sort_key' order by t.sort_key,t.code,t.id),'[]'))
   from (select * from rows order by sort_key,code,id limit least(coalesce((f->>'limit')::int,40),100) offset coalesce((f->>'offset')::int,0)) t);
 end if;
 if target is not null then
  select * into strict e from infra.power_entries where context_id=c and id=target;
  lo:=e.starts_at;hi:=e.ends_at;
 end if;
 return (with candidates as materialized (
  select k.id,k.code,k.serial,k.condition,k.custody,k.meter_type,k.capacity,k.capacity_unit,d.code depot,infra.energy_sort_key(k.code) sort_key,
    k.code||' · '||k.serial||' · '||k.meter_type label,fr.id is not null available
   from infra.assets k left join infra.depots d on d.context_id=c and d.id=k.depot_id
   left join infra.free_assets(c,lo,hi) fr on fr.id=k.id
   where k.context_id=c and k.current_edition and k.meter_type is not null
    and (f->>'asset_id' is null or k.id=(f->>'asset_id')::uuid)
    and (target is null or (k.meter_type=e.meter_type and fr.id is not null))
    and concat_ws(' ',k.code,k.serial,k.meter_type) ilike q)
  select jsonb_build_object('total',(select count(*) from candidates),'rows',coalesce(jsonb_agg(to_jsonb(b)-'sort_key' order by b.sort_key,b.code,b.id),'[]'),
  'coverage',case when target is null then (select coalesce(jsonb_agg(to_jsonb(m)),'[]') from infra.meter_coverage(c,lo,hi,f->>'sector') m) end)
   from (select * from candidates order by sort_key,code,id limit least(coalesce((f->>'limit')::int,40),100) offset coalesce((f->>'offset')::int,0)) b);
end $$;
select infra.seal();

-- The catalogue below is a deterministic geometry-only projection of the
-- registered A0 and the renderer's complementary technical plans. No operating status, occupant or measured
-- field value is inferred from a drawing. Join on project and plan revision.
create table infra.plan_elements(
 project_id uuid not null,base_reference text not null,source_version text not null,code text not null,
 network text not null,kind text not null,label text not null,original_mode text,
 x numeric(14,7) not null,z numeric(14,7) not null,end_x numeric(14,7),end_z numeric(14,7),
 diameter_mm numeric(8,2),source_node text,target_node text,
 drawing text not null check(drawing in ('A0','A2','A3')),cad_layer text,cad_seq integer,plan_u numeric(12,6),plan_v numeric(12,6),
 lot_ref text,display_support text,primary key(project_id,base_reference,code),
 foreign key(project_id,base_reference,display_support) references infra.plan_elements,
 check(display_support is null or kind='transformer'),
 check(drawing<>'A0' or (cad_layer is not null and cad_seq is not null and plan_u is not null and plan_v is not null)),
 check((end_x is null)=(end_z is null))
);
create index infra_plan_bounds on infra.plan_elements using gist(
 box(point(x,z),point(coalesce(end_x,x),coalesce(end_z,z)))
);
-- Segment endpoints are stored in both frames. A path is one selectable
-- object, even across changes in the slope of the local XZ transformation.
create table infra.plan_segments(
 project_id uuid not null,base_reference text not null,code text not null,ordinal int not null check(ordinal>0),
 u numeric(12,6) not null,v numeric(12,6) not null,end_u numeric(12,6) not null,end_v numeric(12,6) not null,
 x numeric(14,7) not null,z numeric(14,7) not null,end_x numeric(14,7) not null,end_z numeric(14,7) not null,
 primary key(project_id,base_reference,code,ordinal),
 foreign key(project_id,base_reference,code) references infra.plan_elements,check(x<>end_x or z<>end_z)
);
create index infra_plan_segment_bounds on infra.plan_segments using gist(box(point(x,z),point(end_x,end_z)));
-- The source drawing and its exact vectors are deliberately absent from git.
-- Both helper routines are owner-only, invoker-rights and outside the API.
-- Never substitute another drawing when this revision has not been installed.
create function infra.plan_2026_4_ready() returns boolean language plpgsql stable set search_path='' as $$
declare
 project constant uuid:='0538d132-34dd-4347-a33c-526edac7339c';
 elements text; segments text;
begin
 select encode(infra.digest(string_agg(row_to_json(g)::text,chr(10) order by g.code collate "C")),'hex')
 into elements from infra.plan_elements g where g.project_id=project and g.base_reference='2026.4';
 select encode(infra.digest(string_agg(row_to_json(g)::text,chr(10) order by g.code collate "C",g.ordinal)),'hex')
 into segments from infra.plan_segments g where g.project_id=project and g.base_reference='2026.4';
 if elements is null and segments is null then
   if exists(select from infra.audit_events where operation='plan_2026_4') then
     raise exception 'Catálogo geométrico da revisão 2026.4 ausente após importação.';
   end if;
   return false;
 end if;
 if elements is distinct from '748ca88c99a5553cf7a536bb86125c5791f83de6ad981993d3c80eb242cdf5f3'
 or segments is distinct from '93c725d39eeaef632938d8351d17979d9e0b415ffe87dc3170fe7fed7ff9ad1b' then
   raise exception 'Catálogo geométrico da revisão 2026.4 incompleto ou divergente.';
 end if;
 return true;
end $$;

-- Install a single, byte-verified geometry revision as one data transaction.
-- No dynamic SQL, no writes to the source, no replacement or partial import.
create function infra.install_plan_2026_4(payload text) returns text language plpgsql set search_path='' as $$
declare
 project constant uuid:='0538d132-34dd-4347-a33c-526edac7339c';
 fingerprint constant text:='6ae987864c36859bfa2bb6a8d5dd238ea9a03ab8f79e98dc948298817054e3ce';
 bundle jsonb;
 context_key uuid;
begin
 perform infra.require(encode(infra.digest(payload),'hex')=fingerprint,
   'Pacote de geometria divergente. Confira a versão da origem.');
 select c.id into context_key from infra.contexts c
 join public.map_projects p on p.id=c.project_id and c.org_id=p.org_id
 where c.project_id=project and c.edition=2028 and p.reference_revision='2026.4'
 and p.coordinate_system='LOCAL_NORMALIZED' and not p.is_archived for update of c;
 perform infra.require(context_key is not null,'Projeto ou revisão de planta incompatível.');
 if infra.plan_2026_4_ready() then return 'preserved'; end if;
 bundle:=payload::jsonb;
 insert into infra.plan_elements(project_id,base_reference,source_version,code,network,kind,label,original_mode,
    x,z,end_x,end_z,diameter_mm,source_node,target_node,drawing,cad_layer,cad_seq,plan_u,plan_v,lot_ref,display_support)
 select project,'2026.4',p->>0,p->>1,p->>2,p->>3,p->>4,p->>5,
   (p->>6)::numeric,(p->>7)::numeric,(p->>8)::numeric,(p->>9)::numeric,(p->>10)::numeric,
   p->>11,p->>12,p->>13,p->>14,(p->>15)::integer,(p->>16)::numeric,(p->>17)::numeric,p->>18,p->>19
 from jsonb_array_elements(bundle->'elements') as items(p);
 insert into infra.plan_segments(project_id,base_reference,code,ordinal,u,v,end_u,end_v,x,z,end_x,end_z)
 select project,'2026.4',s->>0,(s->>1)::integer,(s->>2)::numeric,(s->>3)::numeric,
   (s->>4)::numeric,(s->>5)::numeric,(s->>6)::numeric,(s->>7)::numeric,(s->>8)::numeric,(s->>9)::numeric
 from jsonb_array_elements(bundle->'segments') as pieces(s);
 perform infra.require(infra.plan_2026_4_ready(),'Catálogo geométrico ausente.');
 insert into infra.audit_events(context_id,operation,command_id,resource,reason)
 values(context_key,'plan_2026_4',gen_random_uuid(),project,current_user||' · A0 17/11/2026 · SHA-256 '||fingerprint);
 return 'registered';
end $$;
select infra.seal();

-- Shortlist by current assignment. A missing plan is a coverage gap, not a
-- fictitious entry or meter. Non-food service locations can be registered even
-- before a commercial assignment exists.
create function infra.energy_sites(c uuid,f jsonb,r text[])
returns table(id uuid,point_id uuid,lot_id uuid,location_id uuid,code text,label text,sector text,
 external boolean,conflict boolean,stale boolean,load_state text,watts numeric,partial boolean,
 entries int,approved int,required_meters int,installed int,needs_plan boolean,first_pending uuid,latest_id uuid)
language sql stable set search_path='' as $$
 with ctx as materialized (select * from infra.contexts where contexts.id=c),
 occupied as materialized (
   select t.lot_id from ctx x join public.lot_sale_orders h on h.project_id=x.project_id and h.reverted_at is null and h.status<>'REVERTED'
    join public.lot_sale_order_items t on t.order_id=h.id and t.cancelled_at is null and t.contract_state in ('SIGNED','PENDING_SIGNATURE','LEGACY_UNVERIFIED')
    join public.lot_sales s on s.id=t.sale_id and s.lot_id=t.lot_id and s.status in ('OPEN','CONFIRMED') and s.reverted_at is null
   union select z.id from ctx x join gastro_private.points z on z.project_id=x.project_id and z.commercial_operator_id is not null
   union select h.lot_id from ctx x join public.gastro_operator_links h on h.project_id=x.project_id and h.starts_on<=infra.today() and (h.ends_on is null or h.ends_on>=infra.today())
 ), registered as materialized (
  select p.id pid,l.lot_id,l.id lid,l.code,l.label,l.sector,p.external, false conflict,
    not infra.current_point(c,p.id) stale,x.external_metering
   from ctx x join infra.locations l on l.context_id=c join infra.service_points p on p.context_id=c and p.location_id=l.id
   where (r && array['technical','coord','audit','central'] or infra.site_access(c,l.id,r))
 ), candidates as (
  select * from registered
  union all
  select null::uuid,b.id,l.id,b.public_identifier,coalesce(b.display_name,e.name),coalesce(l.sector,b.block,'A conferir'),
    not b.is_covered,oc.conflict,false,x.external_metering
   from ctx x join public.commercial_lots b on b.project_id=x.project_id and b.archived_at is null
   join public.map_entities e on e.project_id=x.project_id and e.id=b.entity_id and not e.is_archived
   left join infra.locations l on l.context_id=c and l.lot_id=b.id
   left join lateral infra.occupancy(c,b.id) oc on true
   where r && array['technical','coord','audit'] and (not b.is_covered or b.commercial_unit='FOOD_POINT')
    and (b.cession_id is not null or b.id in (select o.lot_id from occupied o)
      or b.commercial_package_principal_lot_id in (select o.lot_id from occupied o))
    and oc.operator_id is not null and not exists(select from registered z where z.lot_id=b.id and not z.stale)
 ), points as (
  select s.*,z.id latest,z.accepted_at,b.total,b.partial,review.state,
    coalesce(info.n,0)::int n,coalesce(info.approved,0)::int approved,coalesce(info.needed,0)::int needed,
    coalesce(info.fitted,0)::int fitted,info.pending,
    (select case when bool_or(v.action='viewed') then 'viewed' when bool_or(v.action in ('manual','reminder')) then 'manual' else 'prepared' end
     from infra.load_invitations h join infra.invites i on i.context_id=c and i.id=h.id and i.revoked_at is null and i.expires_at>now()
     join infra.load_events v on v.context_id=c and v.invitation_id=h.id where h.context_id=c and h.point_id=s.pid
     and not exists(select from infra.load_declarations u where u.context_id=c and u.invitation_id=h.id) having count(*)>0) invite
   from candidates s
   left join lateral (select * from infra.load_declarations y where y.context_id=c and y.point_id=s.pid order by y.version desc limit 1) z on true
   left join lateral (select sum(i.watts) total,bool_or(i.watts is null) partial from infra.load_items i where i.context_id=c and i.declaration_id=z.id) b on true
   left join lateral (select v.state from infra.load_reviews v where v.context_id=c and v.declaration_id=z.id order by v.at desc limit 1) review on true
   left join lateral (
    select count(*) n,count(e.approved_at) approved,count(*) filter(where e.requires_meter) needed,
     count(*) filter(where u.installed_at is not null) fitted,
     (array_agg(e.id order by infra.energy_sort_key(e.code),e.code,e.id) filter(where e.requires_meter and u.installed_at is null))[1] pending
    from infra.power_entries e left join infra.meter_assignments u on u.context_id=c and u.entry_id=e.id and u.released_at is null
    where e.context_id=c and e.point_id=s.pid and e.starts_at<coalesce((f->>'to')::timestamptz,'infinity')
     and e.ends_at>coalesce((f->>'from')::timestamptz,'-infinity')
   ) info on true
   where (f->>'sector' is null or s.sector=f->>'sector')
    and (f->>'q' is null or concat_ws(' ',s.code,s.label,s.sector) ilike '%'||(f->>'q')||'%')
    and (not s.stale or ('technical'=any(r) and f->>'state'='stale'))
 )
 select coalesce(p.pid,p.lot_id),p.pid,p.lot_id,p.lid,p.code,p.label,p.sector,p.external,p.conflict,p.stale,
  coalesce(p.invite,p.state,case when p.latest is null then 'pending' when p.accepted_at is null then 'draft' else 'submitted' end),
  p.total,p.partial,p.n,p.approved,p.needed,p.fitted,p.external_metering and p.external and p.n=0,p.pending,p.latest
 from points p
$$;
create function infra.energy_data(c uuid,f jsonb,r text[]) returns jsonb language sql stable set search_path='' as $$
 -- An invitation for an amendment can be open while the latest submission
 -- is still a draft. Count the actual acceptance independently of that event.
 with sites as materialized (
  select t.*, d.accepted_at is not null and not t.partial as complete,
    -- A newer check supersedes the earlier observation for the same appliance.
    exists(select from infra.load_items i
      cross join lateral (select h.observed from infra.field_checks h
       where h.context_id=c and h.item_id=i.id order by h.at desc,h.id desc limit 1) latest
      where i.context_id=c and i.declaration_id=d.id and latest.observed<>i.quantity) as divergent
  from infra.energy_sites(c,f,r) t
  left join infra.load_declarations d on d.context_id=c and d.point_id=t.point_id and d.id=t.latest_id
 ), filtered as materialized (
  select * from sites where case f->>'state'
   when 'stale' then stale when 'plan' then needs_plan when 'missing' then required_meters>installed
   when 'undeclared' then not complete when 'complete' then complete
   when 'entries' then entries>0 when 'analysis' then approved<entries when 'divergent' then divergent
   when 'metered' then required_meters>0 when 'installed' then installed>0
   when 'conflict' then conflict else f->>'state' is null or load_state=f->>'state' end
 ), ordered as (
   select p.*,row_number() over(order by sector='A conferir',infra.energy_sort_key(sector),infra.energy_sort_key(code),code,id) sort_rank
   from filtered p
 ), page as (select * from ordered order by sort_rank
   limit least(coalesce((f->>'limit')::int,40),100) offset coalesce((f->>'offset')::int,0)),
 -- Resolve only a verified, current geometry in the selected project. A shared
 -- structure is a navigation landmark, never an exact equipment position.
 mapped as (
   select p.*,a.entity_id as map_target, a.entity_id<>l.entity_id as at_structure
   from page p join infra.contexts x on x.id=c
   left join public.commercial_lots l on not p.stale and l.project_id=x.project_id and l.id=p.lot_id and l.archived_at is null
   left join gastro_private.points g on g.project_id=x.project_id and g.id=l.id
   left join lateral (
      select m.entity_id from public.map_entity_geometries m
      join public.map_entities e on e.project_id=x.project_id and e.id=m.entity_id and not e.is_archived
      where m.project_id=x.project_id and m.entity_id in (l.entity_id,g.structure_id) and m.is_current
       and jsonb_typeof(m.geometry->'coordinates')='array' and jsonb_array_length(m.geometry->'coordinates')>0
      order by (m.entity_id=l.entity_id) desc,m.version desc limit 1
   ) a on true
 )
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce(
  (select jsonb_agg(to_jsonb(t)-'sort_rank' order by sort_rank) from mapped t),'[]'),
 'eligible',count(*),'complete',count(*) filter(where complete),'divergent',count(*) filter(where divergent),
 'plans_missing',count(*) filter(where needs_plan),'points_unmetered',count(*) filter(where required_meters>installed),
 'entries',coalesce(sum(entries),0),'approved',coalesce(sum(approved),0),'required',coalesce(sum(required_meters),0),'installed',coalesce(sum(installed),0),
 'conflicts',count(*) filter(where conflict),'coverage_date',statement_timestamp()) from sites where not stale
$$;
select infra.seal();

create function infra.plan(c uuid) returns setof infra.plan_elements language sql stable set search_path='' as $$
 select e.* from infra.contexts x join public.map_projects m on m.id=x.project_id and m.org_id=x.org_id and not m.is_archived
 join infra.plan_elements e on e.project_id=m.id and e.base_reference=m.reference_revision where x.id=c
$$;
create table infra.mounts(
 context_id uuid not null,id uuid default gen_random_uuid(),node_id uuid not null,version int not null,base_revision text not null,
 mode text not null check(mode in ('ground','facade','reception','pole','unconfirmed')),pole_id uuid,
 height_m numeric(9,3),orientation_deg numeric(9,4),offset_m numeric(9,3),support text,reason text not null,
 plan_x numeric(14,7) not null,plan_z numeric(14,7) not null,
 field_x numeric(14,7),field_z numeric(14,7),precision_note text not null,
 actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,node_id,version),foreign key(context_id,node_id) references infra.network_nodes,
 foreign key(context_id,pole_id) references infra.network_nodes,check((field_x is null)=(field_z is null)),
 check(case when mode='pole' then pole_id is not null and height_m is not null and orientation_deg is not null
   and offset_m is not null and support is not null and height_m>0 and offset_m>0 and orientation_deg between -360 and 360
   else pole_id is null and height_m is null and offset_m is null and orientation_deg is null end)
);
create table infra.hydraulic_tests(
 context_id uuid not null,id uuid default gen_random_uuid(),node_id uuid not null,tested_on date not null,
 technician text not null,description text not null,file_id uuid not null,
 flow numeric(16,4) check(flow>=0 and flow<'Infinity'),flow_unit text,
 pressure numeric(14,3) check(pressure>=0 and pressure<'Infinity'),pressure_unit text,
 actor uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,node_id) references infra.network_nodes,foreign key(context_id,file_id) references infra.files,
 check((flow is null)=(flow_unit is null)),check((pressure is null)=(pressure_unit is null))
);
create table infra.licenses(
 context_id uuid not null,id uuid default gen_random_uuid(),node_id uuid not null,kind text not null,document text not null,
 starts_on date not null,ends_on date not null,file_id uuid,
 actor uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,node_id,document,starts_on),foreign key(context_id,node_id) references infra.network_nodes,
 foreign key(context_id,file_id) references infra.files,check(ends_on>=starts_on)
);
create index infra_license_due on infra.licenses(context_id,ends_on);
create table infra.network_edges(
 context_id uuid not null,id uuid default gen_random_uuid(),node_id uuid not null,target_id uuid not null,
 feature_id uuid not null,geometry_version int not null,network text not null,diameter_mm numeric(10,3),
 reason text not null,actor uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,feature_id,geometry_version),
 foreign key(context_id,node_id) references infra.network_nodes,foreign key(context_id,target_id) references infra.network_nodes,
 check(node_id<>target_id),check(diameter_mm>0 and diameter_mm<'Infinity')
);
create table infra.surveys(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),source text not null,revision text not null,
 base_revision text not null,units_per_meter numeric(17,10) not null check(units_per_meter>0 and units_per_meter<'Infinity'),
 precision_m numeric(12,4) not null check(precision_m>=0 and precision_m<'Infinity'),
 reason text not null,responsible text not null,actor uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,source,revision)
);
create table infra.control_points(
 context_id uuid not null,survey_id uuid not null,seq int not null,label text not null,
 x numeric(14,7) not null,z numeric(14,7) not null,easting_m numeric(20,6) not null,northing_m numeric(20,6) not null,
 primary key(context_id,survey_id,seq),unique(context_id,survey_id,x,z),
 foreign key(context_id,survey_id) references infra.surveys
);
create function infra.survey(c uuid,d jsonb) returns uuid language plpgsql set search_path='' as $$
declare h infra.surveys;j jsonb;n int:=0;
begin
 perform infra.require((d->>'confirmed')::boolean and jsonb_array_length(d->'controls') between 3 and 30,
  'Confira pelo menos três pontos de controle.');
 perform infra.require(infra.base_revision(c)=d->>'base_revision','A planta mudou. Confira os pontos antes de continuar.');
 insert into infra.surveys(context_id,source,revision,base_revision,units_per_meter,precision_m,reason,responsible)
  values(c,infra.required(d,'source'),infra.required(d,'revision'),d->>'base_revision',(d->>'units_per_meter')::numeric,
   (d->>'precision_m')::numeric,infra.required(d,'reason',600),infra.required(d,'responsible')) returning * into h;
 for j in select value from jsonb_array_elements(d->'controls') loop
  n:=n+1;
  insert into infra.control_points values(c,h.id,n,infra.required(j,'label'),(j->>'x')::numeric,(j->>'z')::numeric,
   (j->>'easting_m')::numeric,(j->>'northing_m')::numeric);
 end loop;
 perform infra.require(exists(select from infra.control_points a join infra.control_points b on b.survey_id=h.id and b.context_id=c and b.seq=2
    join infra.control_points v on v.survey_id=h.id and v.context_id=c and v.seq>2
    where a.context_id=c and a.survey_id=h.id and a.seq=1 and abs((b.z-a.z)*(v.x-a.x)-(b.x-a.x)*(v.z-a.z))>0.00000001),
   'Os pontos de controle não podem estar todos na mesma reta.');
 perform infra.require(not exists(
  select from infra.control_points a join infra.control_points b on b.context_id=c and b.survey_id=a.survey_id and b.seq>a.seq
   where a.context_id=c and a.survey_id=h.id and (abs(a.x)>200 or abs(a.z)>200 or
   abs(sqrt((a.x-b.x)^2+(a.z-b.z)^2)/h.units_per_meter - sqrt((a.easting_m-b.easting_m)^2+(a.northing_m-b.northing_m)^2))>h.precision_m)),
   'As distâncias divergem da escala e precisão declaradas.');
 return h.id;
end $$;
create function infra.node_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare n infra.network_nodes; ref infra.plan_elements; i uuid:=(d->>'id')::uuid;
 src text:=d->>'source_id'; network_name text:=d->>'network'; kind_name text:=d->>'kind';
 j uuid:=(d->>'node_id')::uuid; linked uuid:=(d->>'linked_id')::uuid; y uuid; file_ref uuid:=(d->>'file_id')::uuid;
 reason_text text:=d->>'reason'; rev text; t timestamptz;
begin
 if a='survey' then return jsonb_build_object('id',infra.survey(c,d)); end if;
 if a='node' and i is null then
  if src is not null then
   select * into ref from infra.plan(c) where code=src;
   perform infra.require(found and ref.kind=kind_name and ref.network=network_name and ref.source_version=d->>'source_version',
     'A fonte não corresponde ao cadastro. Confira o equipamento e a planta.');
  end if;
  insert into infra.network_nodes(context_id,network,kind,code,label,sector,source_id,source_version,location_id,linked_id,condition,responsible,
    specification,capacity,capacity_unit,pump_type,flow,flow_unit,depth_m,pressure,pressure_unit,maintenance_on)
  values(c,network_name,kind_name,upper(infra.required(d,'code')),infra.required(d,'label'),infra.required(d,'sector'),src,ref.source_version,
    (d->>'location_id')::uuid,linked,infra.required(d,'condition'),infra.required(d,'responsible'),d->>'specification',(d->>'capacity')::numeric,
    d->>'capacity_unit',d->>'pump_type',(d->>'flow')::numeric,d->>'flow_unit',(d->>'depth_m')::numeric,(d->>'pressure')::numeric,
    d->>'pressure_unit',(d->>'maintenance_on')::date) returning * into n;
  y:=n.id; reason_text:='Cadastro';
 else
  select * into n from infra.network_nodes where context_id=c and id=coalesce(j,i) for update;
  perform infra.require(found,'Equipamento não encontrado.');
  perform infra.version(n.version,d);
  if file_ref is not null then
   perform infra.require(exists(select from infra.files x where x.context_id=c and x.id=file_ref and x.confirmed_at is not null
     and not x.restricted and x.kind in ('network','hydraulic','reading') and x.node_id=n.id),'Anexe o arquivo na ficha do equipamento.');
  end if;
  if a='node' then
   perform infra.required(d,'reason',600);
   update infra.network_nodes set condition=infra.required(d,'condition'),responsible=infra.required(d,'responsible'),
     label=infra.required(d,'label'),sector=infra.required(d,'sector'),maintenance_on=(d->>'maintenance_on')::date,
     linked_id=linked,specification=d->>'specification',capacity=(d->>'capacity')::numeric,capacity_unit=d->>'capacity_unit',
     pump_type=d->>'pump_type',flow=(d->>'flow')::numeric,flow_unit=d->>'flow_unit',depth_m=(d->>'depth_m')::numeric,
     pressure=(d->>'pressure')::numeric,pressure_unit=d->>'pressure_unit'
   where context_id=c and id=n.id and id is distinct from linked returning * into n;
   perform infra.require(found,'Confira o equipamento vinculado.');
   y:=n.id;
  elsif a='reading' then
   perform infra.require(n.network='power' and n.kind in ('main','circuit'),'Somente leituras da entrada principal ou de circuitos do parque.');
   t:=(d->>'at')::timestamptz;
   perform infra.require(t<=now() and isfinite(t),'Confira o horário da leitura.');
   insert into infra.park_readings(context_id,node_id,device,at,kwh,discontinuity,notes)
    values(c,n.id,infra.required(d,'device'),t,(d->>'kwh')::numeric,d->>'discontinuity',d->>'notes') returning id into y;
  elsif a='mount' then
   perform infra.require(n.kind='transformer' and (d->>'confirmed')::boolean,'Confirme a revisão deste transformador.');
   select * into ref from infra.plan(c) where code=n.source_id and source_version=n.source_version;
   rev:=infra.base_revision(c);
   perform infra.require(ref.code is not null and rev=d->>'base_revision','Confira a revisão da planta e o marcador de origem.');
   if d->>'mode'='pole' then
    perform infra.require(exists(select from infra.network_nodes k join infra.plan(c) q on q.code=k.source_id and q.source_version=k.source_version
      where k.context_id=c and k.id=(d->>'pole_id')::uuid and k.kind='pole') and nullif(btrim(d->>'support'),'') is not null,
      'Associe explicitamente o poste conferido e informe o suporte.');
   end if;
   insert into infra.mounts(context_id,node_id,version,base_revision,mode,pole_id,height_m,orientation_deg,offset_m,support,reason,
     plan_x,plan_z,field_x,field_z,precision_note)
   values(c,n.id,n.version+1,rev,d->>'mode',(d->>'pole_id')::uuid,(d->>'height_m')::numeric,(d->>'orientation_deg')::numeric,
    (d->>'offset_m')::numeric,d->>'support',infra.required(d,'reason',600),ref.x,ref.z,(d->>'field_x')::numeric,(d->>'field_z')::numeric,
    infra.required(d,'precision_note')) returning id into y;
  elsif a='edge' then
   perform infra.require(exists(select from infra.network_nodes k where k.context_id=c and k.id=(d->>'target_id')::uuid and k.network=n.network),
    'Escolha outro equipamento da mesma rede.');
   perform infra.require(exists(select from infra.map_features f join infra.geometry_versions g
     on g.context_id=c and g.feature_id=f.id and g.version=f.version
     where f.context_id=c and f.id=(d->>'feature_id')::uuid and f.version=(d->>'geometry_version')::int and f.archived_at is null
      and g.shape='line' and g.base_revision=infra.base_revision(c) and f.layer=case n.network when 'power' then 'power'
       when 'hydrant_supply' then 'hydrants' else 'water' end),'Revise o trajeto marcado no mapa.');
   insert into infra.network_edges(context_id,node_id,target_id,feature_id,geometry_version,network,diameter_mm,reason)
   values(c,n.id,(d->>'target_id')::uuid,(d->>'feature_id')::uuid,(d->>'geometry_version')::int,n.network,
     (d->>'diameter_mm')::numeric,infra.required(d,'reason',600)) returning id into y;
  elsif a='test' and n.network<>'power' then
   perform infra.require((d->>'tested_on')::date<=infra.today() and file_ref is not null,'Informe a data do ensaio e o arquivo vinculado.');
   insert into infra.hydraulic_tests(context_id,node_id,tested_on,technician,description,file_id,flow,flow_unit,pressure,pressure_unit)
   values(c,n.id,(d->>'tested_on')::date,infra.required(d,'technician'),infra.required(d,'description',1200),
    file_ref,(d->>'flow')::numeric,d->>'flow_unit',(d->>'pressure')::numeric,d->>'pressure_unit') returning id into y;
  elsif a='license' and n.network<>'power' then
   insert into infra.licenses(context_id,node_id,kind,document,starts_on,ends_on,file_id)
    values(c,n.id,infra.required(d,'kind'),infra.required(d,'document'),(d->>'starts_on')::date,(d->>'ends_on')::date,file_ref) returning id into y;
  else raise exception 'Confira o tipo de equipamento.';end if;
  update infra.network_nodes set version=version+1 where context_id=c and id=n.id returning * into n;
 end if;
 insert into infra.node_events(context_id,node_id,kind,reason,condition,maintenance_on,snapshot)
 values(c,n.id,a,coalesce(reason_text,a),n.condition,n.maintenance_on,case when a='node' then to_jsonb(n) else jsonb_build_object('id',y) end);
 return jsonb_build_object('id',y,'node_id',n.id,'version',n.version);
end $$;
select infra.seal();

create function infra.reading_intervals(c uuid,i uuid)
returns table(id uuid,node_id uuid,at timestamptz,previous_at timestamptz,device text,kwh numeric,delta numeric,issue text,actor uuid,notes text)
language sql stable set search_path='' as $$
 with v as (select t.*,lag(t.kwh) over w prev,lag(t.device) over w prior,lag(t.at) over w prior_at
 from infra.park_readings t where t.context_id=c and (i is null or t.node_id=i)
 window w as (partition by t.node_id order by t.at))
 select v.id,v.node_id,v.at,v.prior_at,v.device,v.kwh,
  case when v.prior=v.device and v.discontinuity is null and v.kwh>=v.prev then v.kwh-v.prev end,
  coalesce(v.discontinuity,case when v.prior is null then 'first' when v.prior<>v.device then 'replacement' when v.kwh<v.prev then 'gap' end),
  v.actor,v.notes from v order by v.at desc
$$;
create function infra.node_data(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare node uuid:=(f->>'id')::uuid; take int:=least(coalesce((f->>'limit')::int,40),100);skip int:=coalesce((f->>'offset')::int,0);
 q text:=translate(lower(coalesce(f->>'q','')),'áàãâéêíóôõúçÁÀÃÂÉÊÍÓÔÕÚÇ','aaaaeeioooucaaaaeeiooouc');
 proto text:=f->>'network'; n infra.network_nodes; rev text;
 infra_only boolean:=not r && array['technical','audit','coord','central'];
 since_at timestamptz:=coalesce((f->>'from')::timestamptz,'-infinity');
 until_at timestamptz:=coalesce((f->>'to')::timestamptz,'infinity');
begin
 if a='load_history' then
  perform infra.require(r && array['technical','audit','coord'],'Acesso às leituras indisponível.');
  -- Resolve each interval against its true predecessor before filtering or paginating.
  return (with readings as materialized (
   select k.*,j.kind,j.code,j.label,j.sector from infra.reading_intervals(c,node) k join infra.network_nodes j on j.context_id=c and j.id=k.node_id
   where k.at>=since_at and k.at<until_at and (f->>'sector' is null or f->>'sector'=j.sector)
    and (f->>'kind' is null or f->>'kind'=j.kind)
    and strpos(translate(lower(concat_ws(' ',j.code,j.label,j.sector,k.device)),'áàãâéêíóôõúçÁÀÃÂÉÊÍÓÔÕÚÇ','aaaaeeioooucaaaaeeiooouc'),q)>0
  ), chosen as materialized (
   select * from readings where case f->>'state'
    when 'valid' then delta is not null when 'first' then issue='first'
    when 'break' then issue in ('reset','replacement','gap') else true end
  )
   select jsonb_build_object('rows',coalesce(jsonb_agg(v order by v.at desc,v.id),'[]'),'total',(select count(*) from chosen),
    'summary',(select jsonb_build_object('all',count(*),'valid',count(delta),'first',count(*) filter(where issue='first'),
     'break',count(*) filter(where issue in ('reset','replacement','gap'))) from readings))
    from (select * from chosen order by at desc,id limit take offset skip) v);
 end if;
 if f->>'source'='plan' then
  perform infra.require(exists(select from infra.plan(c)), 'Planta de redes indisponível para a revisão atual.');
  return (with elements as materialized (
   select p.code id,p.code,p.label,p.kind,p.network,p.source_version,p.original_mode,p.x,p.z,p.end_x,p.end_z,
    p.diameter_mm,p.source_node,p.target_node,p.drawing,p.cad_layer,p.lot_ref,p.display_support,t.id registered
   from infra.plan(c) p left join infra.network_nodes t on t.context_id=c and t.source_id=p.code and t.source_version=p.source_version
   where (proto is null or p.network=proto) and (a<>'water' or p.network<>'power')
    and (f->>'kind' is null or p.kind=f->>'kind') and (f->>'source_id' is null or p.code=f->>'source_id')
    and (f->>'drawing' is null or p.drawing=f->>'drawing')
    and case f->>'state' when 'registered' then t.id is not null when 'pending' then t.id is null and p.kind<>'pipe' else true end
    and strpos(translate(lower(concat_ws(' ',p.code,p.label,p.original_mode,p.source_node,p.target_node,p.lot_ref,p.display_support,
      p.drawing,p.diameter_mm,case p.kind when 'reservoir' then 'reservatório' when 'pipe' then 'trecho' end)),
      'áàãâéêíóôõúçÁÀÃÂÉÊÍÓÔÕÚÇ','aaaaeeioooucaaaaeeiooouc'),q)>0)
   select jsonb_build_object('total',(select count(*) from elements),'rows',coalesce(
    jsonb_agg(t order by (t.drawing='A2'),(t.kind in ('transformer','hydrant')) desc,t.code),'[]'))
    from (select * from elements order by (drawing='A2'),(kind in ('transformer','hydrant')) desc,code limit take offset skip) t);
 end if;
 if node is null then
  -- Count equipment, not rows of test reports or renewals. Different documents
  -- can expire independently on the same well. Retain the last end per document.
  return (with deadlines as (
   select x.node_id,min(x.due) license_due,max(x.due) license_until
   from (select t.node_id,t.kind,t.document,max(t.ends_on) due from infra.licenses t
     where t.context_id=c group by t.node_id,t.kind,t.document) x group by x.node_id
  ), tests as (
   select k.node_id,max(k.tested_on) last_test from infra.hydraulic_tests k where k.context_id=c group by k.node_id
  ), nodes as materialized (
   select v.id,v.code,v.label,v.network,v.kind,v.sector,v.source_id,v.condition,v.version,v.maintenance_on,p.drawing,
    d.license_until,d.license_due,b.last_test,least(v.maintenance_on,d.license_due) due_on,
    (select k.mode from infra.mounts k where k.context_id=c and k.node_id=v.id order by k.version desc limit 1) mount
    from infra.network_nodes v left join deadlines d on d.node_id=v.id left join tests b on b.node_id=v.id
    left join infra.plan(c) p on p.code=v.source_id and p.source_version=v.source_version
    where v.context_id=c and (proto is null or v.network=proto) and (a<>'water' or v.network<>'power')
    and (f->>'kind' is null or v.kind=f->>'kind') and (f->>'sector' is null or v.sector=f->>'sector')
    and (f->>'from' is null and f->>'to' is null or exists(select from infra.node_events e where e.node_id=v.id
      and e.context_id=c and e.at>=since_at and e.at<until_at))
    and strpos(translate(lower(concat_ws(' ',v.code,v.label,v.sector,v.source_id,v.condition)),
      'áàãâéêíóôõúçÁÀÃÂÉÊÍÓÔÕÚÇ','aaaaeeioooucaaaaeeiooouc'),q)>0
  ), chosen as materialized (
   select * from nodes where case f->>'state'
    when 'due' then due_on<=infra.today()+30 when 'tested' then last_test is not null
    when 'untested' then last_test is null when 'readable' then kind in ('main','circuit')
    when 'review' then kind='transformer' and coalesce(mount,'unconfirmed')='unconfirmed' else true end
  )
   select jsonb_build_object('total',(select count(*) from chosen),
    'summary',(select jsonb_build_object('all',count(*),'tested',count(last_test),
     'due',count(*) filter(where due_on<=infra.today()+30),'overdue',count(*) filter(where due_on<infra.today()),
     'readable',count(*) filter(where kind in ('main','circuit')),
     'review',count(*) filter(where kind='transformer' and coalesce(mount,'unconfirmed')='unconfirmed')) from nodes),
    'rows',coalesce(jsonb_agg(t order by case when f->>'state'='due' then t.due_on end,t.code,t.id),'[]'))
    from (select * from chosen order by case when f->>'state'='due' then due_on end,code,id limit take offset skip) t);
 end if;
 select * into n from infra.network_nodes where context_id=c and id=node;
 perform infra.require(found,'Equipamento indisponível.');
 if infra_only then return jsonb_build_object('id',n.id,'label',n.label,'code',n.code,'network',n.network,
   'kind',n.kind,'sector',n.sector,'condition',n.condition,'limited',true,
   'drawing',(select p.drawing from infra.plan(c) p where p.code=n.source_id and p.source_version=n.source_version)); end if;
 rev:=infra.base_revision(c);
 return (to_jsonb(n)-'context_id')||jsonb_build_object('base_revision',rev,'source',(
   select to_jsonb(src)-'project_id' from infra.plan(c) src where src.code=n.source_id and src.source_version=n.source_version),
  'events',(select coalesce(jsonb_agg(to_jsonb(t)-'context_id'-'snapshot' order by t.at desc),'[]')
   from infra.node_events t where t.context_id=c and t.node_id=node),
  'mounts',(select coalesce(jsonb_agg((to_jsonb(v)-'context_id')||jsonb_build_object('pole',b.code,
     'pole_source',b.source_id,'stale',v.base_revision<>rev) order by v.version desc),'[]')
    from infra.mounts v left join infra.network_nodes b on b.context_id=c and b.id=v.pole_id where v.context_id=c and v.node_id=node),
  'tests',(select coalesce(jsonb_agg(to_jsonb(k)-'context_id' order by k.tested_on desc),'[]') from infra.hydraulic_tests k
     where k.context_id=c and k.node_id=node),
  'licenses',(select coalesce(jsonb_agg(to_jsonb(t)-'context_id' order by t.ends_on desc),'[]') from infra.licenses t
     where t.context_id=c and t.node_id=node),
  'edges',(select coalesce(jsonb_agg((to_jsonb(t)-'context_id')||jsonb_build_object('from',b.code,'to',z.code) order by t.at desc),'[]')
   from infra.network_edges t join infra.network_nodes b on b.context_id=c and b.id=t.node_id
   join infra.network_nodes z on z.context_id=c and z.id=t.target_id where t.context_id=c and (t.node_id=node or t.target_id=node)));
end $$;
select infra.seal();

-- A saved draft belongs to one live invitation, is readable through that
-- invitation alone and is discarded upon a successful submission.
create table infra.load_drafts(
 context_id uuid not null,invite_id uuid not null,fields jsonb not null,version int not null default 1,
 at timestamptz not null default now(),primary key(context_id,invite_id),
 foreign key(context_id,invite_id) references infra.load_invitations
);
create function infra.save_load_draft(inv infra.invites,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare v int;
begin
 perform 1 from infra.load_invitations where context_id=inv.context_id and id=inv.id for update;
 perform infra.require(not exists(select from infra.load_declarations where context_id=inv.context_id and invitation_id=inv.id)
   and jsonb_typeof(d->'fields')='object' and length((d->'fields')::text)<=120000,'Rascunho indisponível ou muito extenso.');
 select version into v from infra.load_drafts where context_id=inv.context_id and invite_id=inv.id for update;
 perform infra.version(coalesce(v,0),d);
 insert into infra.load_drafts as old(context_id,invite_id,fields)
 values(inv.context_id,inv.id,(d->'fields')-array['confirmed','accepted','file_id','term_id'])
 on conflict(context_id,invite_id) do update set fields=excluded.fields,version=old.version+1,at=now() returning version into v;
 return jsonb_build_object('version',v);
end $$;
select infra.seal();

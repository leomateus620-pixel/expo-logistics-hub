-- Physical delivery and the financial ledger have different clocks.
create table infra.disciplines(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),label text not null,active boolean not null default true,
 author uuid not null default auth.uid(),created_at timestamptz not null default now(),primary key(context_id,id),unique(context_id,label)
);
create table infra.cost_centers(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),label text not null,code text not null,
 author uuid not null default auth.uid(),created_at timestamptz not null default now(),primary key(context_id,id),unique(context_id,code)
);
create table infra.suppliers(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),name text not null,cnpj text,specialty text not null,
 contact text,owner_id uuid references public.commission_people,source text,external_id text,version int not null default 1,
 author uuid not null default auth.uid(),created_at timestamptz not null default now(),primary key(context_id,id),unique(context_id,cnpj),
 check(cnpj is null or cnpj~'^[A-Z0-9]{12}[0-9]{2}$')
);
create table infra.works(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),
 mode text not null check(mode in ('temporary','permanent','recurring')),title text not null,scope text,
 sector text not null,place text not null,location_id uuid,entity_id uuid,owner_id uuid not null references public.commission_people,
 technician text,executor text,requester text,team_id uuid,discipline_id uuid not null,center_id uuid,
 area_m2 numeric(14,3) check(area_m2>0),planned_start date,due date,started_at timestamptz,finished_at timestamptz,
 state text not null default 'planned' check(state in('planned','running','material','supplier','paused','done','cancelled')),
 impact text check(impact in ('safety','access','operation')),action_needed text,reason text,
 method text not null check(method in ('direct','weighted','quantity')),criterion text,progress numeric(6,3) check(progress between 0 and 100),
 collection text check(collection in ('pending','checking','done')),template_key uuid,periodicity text,lead_days int check(lead_days>=0),
 occurrence text,previous_context uuid,previous_work uuid,version int not null default 1,created_at timestamptz not null default now(),
 created_by uuid not null default auth.uid(),updated_at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,discipline_id) references infra.disciplines,foreign key(context_id,center_id) references infra.cost_centers,
 foreign key(context_id,location_id) references infra.locations,foreign key(context_id,team_id) references infra.teams,
 foreign key(previous_context,previous_work) references infra.works,unique(context_id,template_key,occurrence),
 check(due>=planned_start),check((previous_context is null)=(previous_work is null)),
 check(mode<>'permanent' or (scope is not null and technician is not null and executor is not null and center_id is not null and due is not null and planned_start is not null)),
 check(mode<>'recurring' or (template_key is not null and periodicity in ('edition','month','year') and occurrence is not null)),
 check(method<>'direct' or criterion is not null)
);
create index infra_work_board on infra.works(context_id,state,sector,due);
create index infra_work_owner on infra.works(context_id,owner_id,updated_at);
create table infra.work_requests(
 context_id uuid not null,work_id uuid not null,request_id uuid not null,
 author uuid not null default auth.uid(),at timestamptz not null default now(),primary key(context_id,request_id),
 foreign key(context_id,work_id) references infra.works,foreign key(context_id,request_id) references infra.requests
);
create table infra.work_suppliers(
 context_id uuid not null,work_id uuid not null,supplier_id uuid not null,role text not null,
 author uuid not null default auth.uid(),at timestamptz not null default now(),primary key(context_id,work_id,supplier_id),
 foreign key(context_id,work_id) references infra.works,foreign key(context_id,supplier_id) references infra.suppliers
);
create table infra.milestones(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,title text not null,mandatory boolean not null default true,
 weight numeric(6,3) check(weight>0 and weight<=100),progress numeric(6,3) not null default 0 check(progress between 0 and 100),
 due date,completed_on date,author uuid not null default auth.uid(),created_at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,work_id,title),foreign key(context_id,work_id) references infra.works
);
create table infra.paint_sections(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,place text not null,unit text not null,
 planned numeric(14,3) not null check(planned>0),applied numeric(14,3) not null default 0,
 deferred numeric(14,3) not null default 0,reason text,carry_over numeric(14,3) not null default 0,
 author uuid not null default auth.uid(),created_at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works,unique(context_id,work_id,place),
 check(applied>=0 and deferred>=0 and applied+deferred<=planned and carry_over between 0 and planned and (deferred=0 or reason is not null))
);
create table infra.progress_entries(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,milestone_id uuid,section_id uuid,
 previous numeric(6,3),current_value numeric(6,3) not null check(current_value between 0 and 100),
 old_quantity numeric(14,3),new_quantity numeric(14,3),deferred numeric(14,3),reference_date date not null,observation text,correction text,file_id uuid,
 author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works,foreign key(context_id,milestone_id) references infra.milestones,
 foreign key(context_id,section_id) references infra.paint_sections,foreign key(context_id,file_id) references infra.files
);
create index infra_progress_work on infra.progress_entries(context_id,work_id,reference_date);
create table infra.work_events(
 context_id uuid not null,id bigint generated always as identity,work_id uuid not null,action text not null,
 old_state text,state text,reason text,result text,author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works
);
create index infra_work_history on infra.work_events(context_id,work_id,at);
alter table infra.files add column work_id uuid,add column supplier_id uuid,
 add foreign key(context_id,work_id) references infra.works,add foreign key(context_id,supplier_id) references infra.suppliers;

create function infra.discipline(c uuid,title text) returns uuid language plpgsql set search_path='' as $$
declare did uuid;
begin
 perform infra.require(length(btrim(title)) between 1 and 100,'Informe a disciplina da obra.');
 insert into infra.disciplines(context_id,label) values(c,btrim(title)) on conflict(context_id,label) do nothing returning id into did;
 if did is null then select id into strict did from infra.disciplines where context_id=c and label=btrim(title) and active;end if;
 return did;
end $$;
create function infra.plan_steps(c uuid,w uuid,steps jsonb,weighted boolean) returns void language plpgsql set search_path='' as $$
declare part jsonb;
begin
 perform infra.require(jsonb_array_length(steps) between 1 and 100,'Adicione ao menos uma etapa.');
 for part in select value from jsonb_array_elements(steps) loop
  perform infra.require(not weighted or (part->>'weight')::numeric>0,'Cada etapa precisa de um peso positivo.');
  insert into infra.milestones(context_id,work_id,title,weight,due,mandatory) values(c,w,infra.required(part,'title'),
    case when weighted then (part->>'weight')::numeric end,(part->>'due')::date,coalesce((part->>'mandatory')::boolean,true));
 end loop;
 perform infra.require(not weighted or (select sum(weight)=100 from infra.milestones where context_id=c and work_id=w),'Os pesos devem totalizar 100%.');
end $$;
create function infra.work_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare i uuid:=(d->>'id')::uuid; w infra.works;prior text;rec infra.requests;owner_id_value uuid:=(d->>'owner_id')::uuid;
 did uuid;mid uuid:=(d->>'milestone_id')::uuid;step infra.milestones;fid uuid:=(d->>'file_id')::uuid;
 pct numeric(6,3);new_stage numeric:=(d->>'percent')::numeric;on_date date:=coalesce((d->>'date')::date,infra.today());
 mode_key text:=d->>'mode';method_key text:=coalesce(d->>'method','direct');dest uuid:=(d->>'destination')::uuid;new_id uuid;
 why text:=nullif(btrim(d->>'reason'),'');result_text text;action_state text:=d->>'state';part jsonb;
 planned_qty numeric;done_qty numeric;deferred_qty numeric;prev_qty numeric;source_work uuid;paint infra.paint_sections;section uuid:=(d->>'section_id')::uuid;
begin
 if a='discipline' then return jsonb_build_object('id',infra.discipline(c,d->>'label'));end if;
 if a='cost_center' then
  insert into infra.cost_centers(context_id,label,code) values(c,infra.required(d,'label'),infra.required(d,'code')) returning id into i;
  return jsonb_build_object('id',i);
 end if;
 if a='convert' then
  select * into strict rec from infra.requests where context_id=c and id=(d->>'request_id')::uuid and state<>'merged' for update;
  select work_id into source_work from infra.work_requests where context_id=c and request_id=rec.id;
  if found then return jsonb_build_object('id',source_work,'duplicate',true);end if;
  if i is null then a:='work';end if;
 end if;
 if a='work' and i is null then
  perform infra.require(infra.person(c,owner_id_value),'Escolha um responsável da equipe institucional.');
  did:=infra.discipline(c,d->>'discipline');
  perform infra.require(mode_key in ('temporary','permanent','recurring'),'Escolha uma modalidade.');
  if d?'entity_id' then
   perform infra.require(exists(select from infra.contexts x join public.map_entities e on e.project_id=x.project_id and e.id=(d->>'entity_id')::uuid and not e.is_archived where x.id=c),'Ponto fora do parque.');
  end if;
  insert into infra.works(context_id,mode,title,scope,place,sector,location_id,entity_id,owner_id,technician,executor,requester,team_id,discipline_id,center_id,
    area_m2,planned_start,due,method,criterion,impact,action_needed,collection,template_key,periodicity,lead_days,occurrence)
  values(c,mode_key,infra.required(d,'title'),nullif(btrim(d->>'scope'),''),infra.required(d,'place'),infra.required(d,'sector'),coalesce(rec.location_id,(d->>'location_id')::uuid),
    (d->>'entity_id')::uuid,owner_id_value,nullif(btrim(d->>'technician'),''),nullif(btrim(d->>'executor'),''),d->>'requester',(d->>'team_id')::uuid,did,(d->>'center_id')::uuid,
    (d->>'area_m2')::numeric,(d->>'planned_start')::date,(d->>'due')::date,method_key,nullif(btrim(d->>'criterion'),''),d->>'impact',d->>'action_needed',
    case when mode_key='temporary' then 'pending' end,case when mode_key='recurring' then gen_random_uuid() end,d->>'periodicity',(d->>'lead_days')::int,d->>'occurrence')
    returning * into w;
  i:=w.id;
  if d?'steps' or method_key='weighted' or mode_key='permanent' then perform infra.plan_steps(c,i,d->'steps',method_key='weighted');end if;
  if method_key='quantity' then
   perform infra.require(jsonb_array_length(d->'sections') between 1 and 200,'Informe as frentes e quantidades previstas.');
   for part in select value from jsonb_array_elements(d->'sections') loop
    insert into infra.paint_sections(context_id,work_id,place,unit,planned) values(c,i,infra.required(part,'place'),infra.required(d,'unit',20),(part->>'planned')::numeric);
   end loop;
  end if;
  if d?'geometry' then
   perform infra.geometry_command(c,'feature',((d->'geometry')-'id')||jsonb_build_object('layer','works','work_id',i,'label',w.title,'sector',w.sector));
  end if;
 else
  select * into strict w from infra.works where context_id=c and id=i for update;
  perform infra.version(w.version,d);prior:=w.state;
  perform infra.require(prior not in ('done','cancelled') or a in ('next_work','work_state','convert'),'Reabra a obra com justificativa para registrar alterações.');
  if a='next_work' then
   perform infra.authorize(dest,'coord');
   perform infra.require(w.mode='recurring' and exists(select from infra.contexts x join infra.contexts y on y.org_id=x.org_id and y.project_id=x.project_id where x.id=c and y.id=dest and (x.edition<y.edition or (dest=c and w.periodicity<>'edition'))),'Confira o ciclo de destino.');
   perform infra.require((d->>'confirmed')::boolean and infra.person(dest,coalesce(owner_id_value,w.owner_id)),'Revise as quantidades, o local e o responsável.');
   did:=infra.discipline(dest,(select label from infra.disciplines where context_id=c and id=w.discipline_id));
   insert into infra.works(context_id,mode,title,scope,place,sector,owner_id,discipline_id,method,criterion,planned_start,due,template_key,periodicity,lead_days,occurrence,previous_context,previous_work)
   values(dest,w.mode,w.title,infra.required(d,'scope',3000),w.place,w.sector,coalesce(owner_id_value,w.owner_id),did,w.method,w.criterion,(d->>'planned_start')::date,(d->>'due')::date,w.template_key,w.periodicity,w.lead_days,infra.required(d,'occurrence'),c,i)
   returning id into new_id;
   if w.method='quantity' then
    perform infra.require(jsonb_array_length(d->'sections') between 1 and 200,'Revise as quantidades por trecho.');
    for part in select value from jsonb_array_elements(d->'sections') loop
     select * into strict paint from infra.paint_sections where context_id=c and work_id=i and id=(part->>'id')::uuid;
     planned_qty:=(part->>'planned')::numeric;deferred_qty:=coalesce((part->>'carry')::numeric,0);
     perform infra.require(deferred_qty<=paint.planned-paint.applied and planned_qty>=deferred_qty,'O saldo transferido deve caber no total revisado.');
     -- The new total already includes the accepted carry-over. Never add it again.
     insert into infra.paint_sections(context_id,work_id,place,unit,planned,carry_over) values(dest,new_id,paint.place,paint.unit,planned_qty,deferred_qty);
    end loop;
   elsif w.method='weighted' then perform infra.plan_steps(dest,new_id,d->'steps',true);
   end if;
   insert into infra.work_events(context_id,work_id,action,state,result) values(dest,new_id,'prepare','planned',w.occurrence);
   update infra.contexts set revision=revision+1,updated_at=now() where id=dest and dest<>c;
   return jsonb_build_object('id',new_id,'context_id',dest,'version',1);
  elsif a='work' then
   perform infra.require(owner_id_value is null or infra.person(c,owner_id_value),'Responsável sem vínculo vigente.');
   perform infra.require(w.state in ('planned','paused') or not(d?'executor' or d?'supplier_id'),'Pause e confira a mobilização antes de trocar o executor.');
   update infra.works set executor=coalesce(d->>'executor',executor),owner_id=coalesce(owner_id_value,owner_id),
    technician=coalesce(d->>'technician',technician),due=coalesce((d->>'due')::date,due),team_id=coalesce((d->>'team_id')::uuid,team_id),
    action_needed=coalesce(d->>'action_needed',action_needed),impact=case when d?'impact' then nullif(d->>'impact','') else impact end where context_id=c and id=i;
   why:=infra.required(d,'reason',500);
  elsif a='milestone' then
   if mid is null then
    perform infra.require(w.method<>'weighted','A medição ponderada exige o plano integral aprovado.');
    perform infra.plan_steps(c,i,jsonb_build_array(d),false);
   else
    perform infra.require(w.method<>'weighted','Atualize o marco pela medição da etapa.');
    update infra.milestones set completed_on=on_date where context_id=c and work_id=i and id=mid and completed_on is null;
    perform infra.require(found,'Marco já concluído ou inexistente.');
   end if;
  elsif a in ('progress','paint') then
   perform infra.require(on_date<=infra.today(),'A medição não pode ser futura.');
   perform infra.require(w.state='running','Inicie a execução antes de medir o avanço.');
   if a='paint' and w.method='quantity' then
    select * into strict paint from infra.paint_sections where context_id=c and id=section and work_id=i;
    prev_qty:=paint.applied;
    done_qty:=(d->>'applied')::numeric;
    deferred_qty:=coalesce((d->>'deferred')::numeric,0);
    perform infra.require(done_qty>=0 and deferred_qty>=0 and done_qty+deferred_qty<=paint.planned,'Revise o executado e o adiado do trecho.');
    perform infra.require((done_qty>=prev_qty and deferred_qty=0) or why is not null,'Informe a razão da correção ou do adiamento.');
    update infra.paint_sections set applied=done_qty,deferred=deferred_qty,reason=why where context_id=c and id=section;
    select 100*sum(applied)/sum(planned) into pct from infra.paint_sections where context_id=c and work_id=i;
   elsif a='progress' and w.method='weighted' then
    select * into strict step from infra.milestones where context_id=c and work_id=i and id=mid;
    prev_qty:=step.progress;done_qty:=new_stage;
    update infra.milestones set progress=new_stage,completed_on=case when new_stage=100 then on_date end where context_id=c and id=mid;
    select sum(weight*progress)/100 into pct from infra.milestones where context_id=c and work_id=i;
   else
    perform infra.require(a='progress' and w.method='direct' and mid is null and section is null,'Use o critério de medição da obra.');
    pct:=new_stage;
   end if;
   perform infra.require(pct between 0 and 100 and (pct>=coalesce(w.progress,0) or why is not null),'Avanço de 0 a 100. Corrigir para menos exige justificativa.');
   if fid is not null then
    perform infra.require(exists(select from infra.files where context_id=c and id=fid and confirmed_at is not null and work_id=i and not restricted and kind='work'),'Vincule a foto à obra antes de medir.');
   end if;
   insert into infra.progress_entries(context_id,work_id,milestone_id,section_id,previous,current_value,old_quantity,new_quantity,deferred,reference_date,observation,correction,file_id)
    values(c,i,mid,section,w.progress,pct,prev_qty,done_qty,deferred_qty,on_date,d->>'observation',why,fid);
   update infra.works set progress=pct where context_id=c and id=i;
   result_text:=pct||'%';
  elsif a='work_state' then
   perform infra.require(action_state<>prior and (prior not in ('done','cancelled') or action_state='planned') and
    (action_state<>'planned' or prior in ('done','cancelled')),'Transição indisponível para esta obra.');
   if action_state='running' then
    perform infra.require(infra.can_mobilize(c,i,infra.today()),'A matriz publicada exige regularização documental antes do início.');
    perform infra.require((d->>'confirmed')::boolean,'Confirme a autorização de serviço de quem responde pela execução.');
   elsif action_state='done' then
    perform infra.require(prior='running' and (d->>'confirmed')::boolean,'Confira a execução e o aceite.');
    perform infra.require(not exists(select from infra.milestones where context_id=c and work_id=i and mandatory and completed_on is null),'Há marcos obrigatórios pendentes.');
    if w.method='quantity' then
     perform infra.require(not exists(select from infra.paint_sections where context_id=c and work_id=i and applied+deferred<>planned),'Registre o motivo e a quantidade adiada dos trechos pendentes.');
    elsif w.mode='permanent' or w.method='weighted' then
     perform infra.require(w.progress=100,'Registre a medição final.');
    end if;
    if w.mode='permanent' then
     perform infra.require(exists(select from infra.files where context_id=c and work_id=i and kind='work' and mime like 'image/%' and confirmed_at is not null and not restricted),'Anexe a evidência final da obra.');
    end if;
    result_text:=infra.required(d,'result',1500);
   else
    why:=infra.required(d,'reason',500);
    if action_state in ('material','paused','supplier') then perform infra.required(d,'action_needed');end if;
   end if;
   update infra.works set state=action_state,reason=why,action_needed=d->>'action_needed',
    started_at=case when action_state='planned' then null when action_state='running' then coalesce(started_at,now()) else started_at end,
    finished_at=case when action_state in ('done','cancelled') then now() end where context_id=c and id=i;
  elsif a<>'convert' then raise exception 'Alteração inválida.';end if;
  update infra.works set version=version+1,updated_at=now() where context_id=c and id=i returning * into w;
 end if;
 if rec.id is not null then insert into infra.work_requests(context_id,work_id,request_id) values(c,i,rec.id);end if;
 if d->>'supplier_id' is not null and a='work' then
  insert into infra.work_suppliers(context_id,work_id,supplier_id,role) values(c,i,(d->>'supplier_id')::uuid,coalesce(d->>'role','Execução')) on conflict do nothing;
 end if;
 insert into infra.work_events(context_id,work_id,action,old_state,state,reason,result) values(c,i,case when rec.id is null then a else 'convert' end,prior,w.state,why,coalesce(result_text,rec.protocol));
 return jsonb_build_object('id',i,'version',w.version,'state',w.state,'progress',w.progress);
end $$;

-- An exception is counted once per work. All reasons stay available to the drill-down.
create function infra.work_list(c uuid,f jsonb) returns table(id uuid,title text,mode text,state text,sector text,place text,discipline text,
 owner_name text,executor text,impact text,reason text,action_needed text,due date,collection text,progress numeric,version int,
 entity_id uuid,location_id uuid,critical boolean,issues text[],next_step text,last_step text,updated_at timestamptz)
 language sql stable set search_path='' as $$
 with list as (
 select w.id,w.title,w.mode,w.state,w.sector,w.place,b.label,v.display_name,w.executor,w.impact,w.reason,w.action_needed,w.due,w.collection,w.progress,w.version,
  coalesce(w.entity_id,l.entity_id) entity_id,w.location_id,
  case when w.state in ('done','cancelled') then '{}'::text[] else
   array_remove(array[case when w.impact is not null then w.impact end,
    case when w.state in ('material','supplier','paused') then w.state end,case when w.due<infra.today() then 'overdue' end,
    case when exists(select from infra.milestones m where m.context_id=c and m.work_id=w.id and m.mandatory and m.due<infra.today() and m.completed_on is null) then 'milestone' end,
    case when w.executor is null then 'unassigned' end],null) end flags,
  (select title from infra.milestones m where m.context_id=c and m.work_id=w.id and m.completed_on is null order by m.due,m.created_at,m.id limit 1) next_step,
  (select title from infra.milestones m where m.context_id=c and m.work_id=w.id and m.completed_on is not null order by m.completed_on desc,m.id limit 1) last_step,
  w.updated_at
 from infra.works w join infra.disciplines b on b.context_id=c and b.id=w.discipline_id
 join public.commission_people v on v.id=w.owner_id left join infra.locations l on l.context_id=c and l.id=w.location_id
 where w.context_id=c and (f->>'id' is null or w.id=(f->>'id')::uuid)
 and (f->>'mode' is null or w.mode=f->>'mode') and (f->>'sector' is null or w.sector=f->>'sector')
 and (f->>'discipline' is null or b.label=f->>'discipline')
 and (f->>'discipline_id' is null or b.id=(f->>'discipline_id')::uuid)
 and (f->>'from' is null or coalesce(w.due::timestamp at time zone 'America/Sao_Paulo',w.finished_at,'infinity')>=(f->>'from')::timestamptz)
 and (f->>'to' is null or coalesce(w.planned_start::timestamp at time zone 'America/Sao_Paulo',w.created_at)<(f->>'to')::timestamptz)
 and (f->>'q' is null or concat_ws(' ',w.title,w.place,w.sector,w.executor,b.label,v.display_name) ilike '%'||(f->>'q')||'%')
 )
 select j.id,j.title,j.mode,j.state,j.sector,j.place,j.label,j.display_name,j.executor,j.impact,j.reason,j.action_needed,j.due,j.collection,j.progress,j.version,
 j.entity_id,j.location_id,cardinality(array_remove(j.flags,'unassigned'))>0,j.flags,j.next_step,j.last_step,j.updated_at
 from list j where case coalesce(f->>'state','all') when 'all' then true when 'active' then j.state not in ('done','cancelled')
 when 'collection' then j.collection in ('checking','pending') when 'critical' then cardinality(array_remove(j.flags,'unassigned'))>0
 else j.state=f->>'state' or f->>'state'=any(j.flags) end
 order by cardinality(array_remove(j.flags,'unassigned'))>0 desc,j.due,j.updated_at desc,j.id
$$;
create function infra.tv_works(c uuid) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(t),'[]') from (select sector,discipline,state from infra.work_list(c,'{"state":"critical"}') limit 8)t
$$;
select infra.seal();
-- Signed totals are computed in PostgreSQL only. Each recognized expense
-- has one origin, even if a request is converted into a work.
create table infra.budget_versions(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),work_id uuid,request_id uuid,
 kind text not null check(kind in ('study','approved')),version int not null,reason text not null,
 source text not null,competence date not null,currency text not null default 'BRL' check(currency='BRL'),
 author uuid not null default auth.uid(),created_at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works,foreign key(context_id,request_id) references infra.requests,
 unique nulls not distinct (context_id,work_id,request_id,kind,version),check(num_nonnulls(work_id,request_id)<=1)
);
create table infra.budget_lines(
 context_id uuid not null,id uuid default gen_random_uuid(),budget_id uuid not null,label text not null,quantity numeric(14,3) not null check(quantity>0),
 unit text not null,unit_price numeric(15,4) not null check(unit_price>=0),discount numeric(14,2) not null default 0 check(discount>=0),
 freight numeric(14,2) not null default 0 check(freight>=0),amount numeric(15,2) generated always as(round(quantity*unit_price-discount+freight,2)) stored,
 primary key(context_id,id),foreign key(context_id,budget_id) references infra.budget_versions,check(amount>=0)
);
create table infra.commitments(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),work_id uuid,request_id uuid,supplier_id uuid,
 label text not null,amount numeric(15,2) not null check(amount>0),competence date not null,source text not null,document text,closed_at timestamptz,ordered boolean not null default false,
 author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works,foreign key(context_id,request_id) references infra.requests,
 foreign key(context_id,supplier_id) references infra.suppliers,check(num_nonnulls(work_id,request_id)<=1)
);
create table infra.cost_entries(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),work_id uuid,request_id uuid,supplier_id uuid,
 commitment_id uuid,source_key text not null,origin text not null check(origin in ('expense','receipt','reverse','historical','return')),
 reversed_id uuid,amount numeric(15,2) not null,label text not null,competence date not null,
 currency text not null default 'BRL' check(currency='BRL'),document text,author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,origin,source_key),foreign key(context_id,work_id) references infra.works,
 foreign key(context_id,request_id) references infra.requests,foreign key(context_id,supplier_id) references infra.suppliers,
 foreign key(context_id,commitment_id) references infra.commitments,foreign key(context_id,reversed_id) references infra.cost_entries,
 check(num_nonnulls(work_id,request_id)<=1),check(case when origin in ('reverse','return') then amount<0 and reversed_id is not null else amount>0 and reversed_id is null end)
);
create unique index infra_cost_reversals on infra.cost_entries(context_id,reversed_id) where origin='reverse';
create index infra_cost_period on infra.cost_entries(context_id,competence,work_id,request_id);
create table infra.cost_allocations(
 context_id uuid not null,cost_id uuid not null,id uuid default gen_random_uuid(),destination uuid not null,work_id uuid not null,
 reversed_id uuid,amount numeric(15,2) not null,reason text not null,author uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,cost_id) references infra.cost_entries,
 foreign key(destination,work_id) references infra.works,
 unique(context_id,reversed_id),foreign key(context_id,reversed_id) references infra.cost_allocations,
 check((amount>0 and reversed_id is null) or (amount<0 and reversed_id is not null))
);
create index infra_cost_splits on infra.cost_allocations(context_id,cost_id);
create table infra.quotes(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,supplier_id uuid not null,
 scope text not null,valid_until date not null,delivery_on date not null,terms text not null,freight numeric(15,2) not null default 0 check(freight>=0),
 replacement text,missing text,document text,author uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works,foreign key(context_id,supplier_id) references infra.suppliers
);
create table infra.quote_items(
 context_id uuid not null,id uuid default gen_random_uuid(),quote_id uuid not null,label text not null,unit text not null,
 quantity numeric(14,3) not null check(quantity>0),unit_price numeric(15,4) not null check(unit_price>=0),
 discount numeric(15,2) not null default 0 check(discount>=0),amount numeric(15,2) generated always as(round(quantity*unit_price-discount,2)) stored,
 primary key(context_id,id),foreign key(context_id,quote_id) references infra.quotes,check(amount>=0)
);
create table infra.quote_choices(
 context_id uuid not null,quote_id uuid not null,reason text not null,author uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,quote_id),foreign key(context_id,quote_id) references infra.quotes
);
create table infra.supplier_events(
 context_id uuid not null,id uuid default gen_random_uuid(),supplier_id uuid not null,work_id uuid,event text not null,description text not null,
 author uuid not null default auth.uid(),at timestamptz not null default now(),primary key(context_id,id),
 foreign key(context_id,supplier_id) references infra.suppliers,foreign key(context_id,work_id) references infra.works
);

create function infra.cost_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare i uuid:=(d->>'id')::uuid;wid uuid:=(d->>'work_id')::uuid;rid uuid:=(d->>'request_id')::uuid;sid uuid:=(d->>'supplier_id')::uuid;
 kid uuid:=(d->>'commitment_id')::uuid;title text:=d->>'label';cost infra.cost_entries;part jsonb;v int;total numeric:=(d->>'amount')::numeric;
 target uuid:=coalesce((d->>'destination')::uuid,c);on_date date:=coalesce((d->>'competence')::date,infra.today());ref text;
begin
 if a='supplier' then
  if i is not null then
   insert into infra.supplier_events(context_id,supplier_id,work_id,event,description) values(c,i,wid,infra.required(d,'event'),infra.required(d,'description',1500));
  else
   perform infra.require(infra.person(c,(d->>'owner_id')::uuid),'Selecione o responsável interno.');
   insert into infra.suppliers(context_id,name,cnpj,specialty,contact,owner_id,source,external_id)
    values(c,infra.required(d,'name'),nullif(regexp_replace(upper(d->>'cnpj'),'[./ -]','','g'),''),infra.required(d,'specialty'),d->>'contact',
     (d->>'owner_id')::uuid,d->>'source',d->>'external_id') returning id into i;
  end if;
 elsif a in ('budget','quote') then
  perform infra.require(jsonb_array_length(d->'lines') between 1 and 200,'Revise os itens e as unidades.');
  if a='budget' then
   perform infra.require(d->>'kind'<>'approved' or (d->>'confirmed')::boolean,'Revise a nova referência.');
   perform pg_advisory_xact_lock(hashtextextended(concat_ws('/',c,wid,rid,d->>'kind'),1));
   select coalesce(max(version),0)+1 into v from infra.budget_versions where context_id=c and work_id is not distinct from wid and request_id is not distinct from rid and kind=d->>'kind';
   insert into infra.budget_versions(context_id,work_id,request_id,kind,version,reason,source,competence)
    values(c,wid,rid,d->>'kind',v,infra.required(d,'reason',500),infra.required(d,'source'),on_date) returning id into i;
  else
   insert into infra.quotes(context_id,work_id,supplier_id,scope,valid_until,delivery_on,terms,freight,replacement,missing,document)
    values(c,wid,sid,infra.required(d,'scope',2000),(d->>'valid_until')::date,(d->>'delivery_on')::date,infra.required(d,'terms',1200),
     coalesce((d->>'freight')::numeric,0),d->>'replacement',d->>'missing',d->>'document') returning id into i;
  end if;
  for part in select value from jsonb_array_elements(d->'lines') loop
   if a='budget' then
    insert into infra.budget_lines(context_id,budget_id,label,quantity,unit,unit_price,discount,freight)
     values(c,i,infra.required(part,'label'),(part->>'quantity')::numeric,infra.required(part,'unit',16),(part->>'unit_price')::numeric,
      coalesce((part->>'discount')::numeric,0),coalesce((part->>'freight')::numeric,0));
   else
    insert into infra.quote_items(context_id,quote_id,label,quantity,unit,unit_price,discount)
     values(c,i,infra.required(part,'label'),(part->>'quantity')::numeric,infra.required(part,'unit',16),(part->>'unit_price')::numeric,coalesce((part->>'discount')::numeric,0));
   end if;
  end loop;
 elsif a='order_choice' then
  perform infra.authorize(c,'cost');
  perform infra.require((d->>'confirmed')::boolean and exists(select from infra.quotes where context_id=c and id=i and valid_until>=infra.today()),'Confira a validade e confirme a escolha.');
  insert into infra.quote_choices(context_id,quote_id,reason) values(c,i,infra.required(d,'reason',600));
 elsif a='order' then return infra.order_command(c,d);
 elsif a='commitment' then
  insert into infra.commitments(context_id,work_id,request_id,supplier_id,label,amount,competence,document,source)
  values(c,wid,rid,sid,infra.required(d,'label'),total,on_date,d->>'document',infra.required(d,'source')) returning id into i;
 elsif a='expense' then
  if kid is not null then
   perform 1 from infra.commitments k where k.context_id=c and k.id=kid and k.work_id is not distinct from wid and k.request_id is not distinct from rid and k.closed_at is null and not k.ordered and k.competence<=on_date for update;
   perform infra.require(found and total<=(select k.amount-coalesce(sum(t.amount),0) from infra.commitments k left join infra.cost_entries t on t.context_id=c and t.commitment_id=k.id where k.context_id=c and k.id=kid group by k.amount),'Compromisso ou saldo incompatível.');
  end if;
  insert into infra.cost_entries(context_id,work_id,request_id,supplier_id,commitment_id,origin,source_key,amount,label,competence,document)
  values(c,wid,rid,sid,kid,'expense',infra.required(d,'source'),total,infra.required(d,'label'),on_date,d->>'document') returning id into i;
 elsif a in ('allocate','reverse_cost') then
  select * into strict cost from infra.cost_entries where context_id=c and id=i and amount>0 for update;
  ref:=infra.required(d,'reason',600);
  perform infra.require(not exists(select from infra.cost_entries where context_id=c and reversed_id=i and origin='reverse'),'O lançamento já foi estornado.');
  if a='allocate' then
   perform infra.authorize(target,'cost');
   perform infra.require(exists(select from infra.contexts x join infra.contexts y on x.org_id=y.org_id and x.project_id=y.project_id where x.id=c and y.id=target),'Rateio entre contextos incompatíveis.');
   perform infra.require(total+coalesce((select sum(amount) from infra.cost_allocations where context_id=c and cost_id=i),0)
    <=cost.amount+coalesce((select sum(amount) from infra.cost_entries where context_id=c and reversed_id=i),0),'Rateio superior ao valor reconhecido.');
   insert into infra.cost_allocations(context_id,cost_id,destination,work_id,amount,reason) values(c,i,target,wid,total,ref);
   update infra.contexts set revision=revision+1 where id=target and id<>c;
  else
   perform infra.require((d->>'confirmed')::boolean and cost.origin='expense','Para materiais, use a devolução do recebimento.');
   perform infra.require(on_date>=cost.competence,'O estorno não pode anteceder a competência de origem.');
   insert into infra.cost_entries(context_id,work_id,request_id,supplier_id,commitment_id,source_key,origin,reversed_id,amount,label,competence)
    values(c,cost.work_id,cost.request_id,cost.supplier_id,cost.commitment_id,i::text,'reverse',i,-cost.amount,ref,on_date);
   update infra.contexts set revision=revision+1 where id<>c and id in
    (select destination from infra.cost_allocations where context_id=c and cost_id=i);
  end if;
 else raise exception 'Operação financeira inválida.';end if;
 return jsonb_build_object('id',i,'version',v);
end $$;
select infra.seal();
create function infra.financial(c uuid,f jsonb) returns jsonb language sql stable set search_path='' as $$
 with params as (
  select (f->>'work_id')::uuid wid,(f->>'request_id')::uuid rid,
   coalesce((f->>'from')::timestamptz,'-infinity') lo,coalesce((f->>'to')::timestamptz,'infinity') hi
 ), request_sectors as (
   select t.id,coalesce(l.sector,'A conferir') sector from infra.requests t left join infra.locations l
    on l.context_id=c and l.id=t.location_id where t.context_id=c and f->>'sector' is not null
 ),budgets as (
  select b.id,b.kind,b.version,b.reason,b.source,b.competence,b.work_id,b.request_id,
    row_number() over(partition by b.kind,b.work_id,b.request_id order by b.version desc) pos,
    (select sum(l.amount) from infra.budget_lines l where l.context_id=c and l.budget_id=b.id) amount
  from infra.budget_versions b left join infra.work_requests wr on wr.context_id=c and wr.request_id=b.request_id
    left join infra.works w on w.context_id=c and w.id=coalesce(wr.work_id,b.work_id)
    left join request_sectors rs on rs.id=b.request_id cross join params p
  where b.context_id=c and (p.wid is null or p.wid=w.id) and (p.rid is null or p.rid=b.request_id)
    and (f->>'sector' is null or coalesce(w.sector,rs.sector)=f->>'sector') and b.competence::timestamp at time zone 'America/Sao_Paulo'<p.hi
 ),obligations as (
  select k.id,k.label,k.source,k.document,k.amount,k.competence,k.work_id,k.request_id,s.name supplier,
   k.ordered,
   greatest(k.amount-coalesce((select sum(t.amount) from infra.cost_entries t where t.context_id=c and t.commitment_id=k.id
     and t.competence::timestamp at time zone 'America/Sao_Paulo'<p.hi),0),0) outstanding
  from infra.commitments k left join infra.work_requests wr on wr.context_id=c and wr.request_id=k.request_id
    left join infra.works w on w.context_id=c and w.id=coalesce(k.work_id,wr.work_id)
    left join request_sectors rs on rs.id=k.request_id
    left join infra.suppliers s on s.context_id=c and s.id=k.supplier_id cross join params p
  where k.context_id=c and (p.wid is null or p.wid=w.id) and (p.rid is null or p.rid=k.request_id)
    and (f->>'sector' is null or coalesce(w.sector,rs.sector)=f->>'sector') and k.competence::timestamp at time zone 'America/Sao_Paulo'<p.hi
    and (k.closed_at is null or k.closed_at>=p.hi)
 ),ledger as (
   select t.id,t.origin,t.label,t.amount,t.competence,t.source_key,t.document,t.request_id,coalesce(t.work_id,wr.work_id) wid,s.name supplier,
    t.reversed_id,coalesce((select sum(a.amount) from infra.cost_allocations a where a.context_id=c and a.cost_id=coalesce(t.reversed_id,t.id) and a.at<p.hi),0) allocated
   from infra.cost_entries t left join infra.work_requests wr on wr.context_id=c and wr.request_id=t.request_id
    left join infra.suppliers s on s.context_id=c and s.id=t.supplier_id cross join params p
   where t.context_id=c and (p.rid is null or t.request_id=p.rid)
   and t.competence::timestamp at time zone 'America/Sao_Paulo'>=p.lo and t.competence::timestamp at time zone 'America/Sao_Paulo'<p.hi
 ),splits as (
   select t.id,t.origin,t.label,t.competence,t.source_key,t.document,t.request_id,t.supplier,t.wid,t.amount-
     case when t.origin='reverse' then -t.allocated when t.reversed_id is null then t.allocated else 0 end amount,null::uuid split_id from ledger t
   union all
   select case when a.context_id=c then t.id else a.id end,'allocation',case when a.context_id=c then t.label else 'Rateio de outra edição' end,t.competence,null,null,case when a.context_id=c then t.request_id end,
     (select s.name from infra.suppliers s where s.context_id=c and t.context_id=c and s.id=t.supplier_id),a.work_id,case when t.origin='reverse' then -a.amount else a.amount end,a.id
   from infra.cost_allocations a join infra.cost_entries t on t.context_id=a.context_id and (t.id=a.cost_id or (t.reversed_id=a.cost_id and t.origin='reverse'))
   cross join params p where a.destination=c and a.at<p.hi and (p.rid is null or (t.context_id=c and t.request_id=p.rid))
     and t.competence::timestamp at time zone 'America/Sao_Paulo'>=p.lo and t.competence::timestamp at time zone 'America/Sao_Paulo'<p.hi
 ),recognized as (
   select k.*,w.title work,b.label discipline,cc.code center
   from splits k left join infra.works w on w.context_id=c and w.id=k.wid
   left join infra.disciplines b on b.context_id=c and b.id=w.discipline_id left join infra.cost_centers cc on cc.context_id=c and cc.id=w.center_id cross join params p
   left join request_sectors rs on rs.id=k.request_id
   where (p.wid is null or k.wid=p.wid) and (f->>'sector' is null or coalesce(w.sector,rs.sector)=f->>'sector') and k.amount<>0
 ),summary as (
  select (select sum(amount) from budgets where pos=1 and kind='approved') approved,(select sum(amount) from budgets where pos=1 and kind='study') study,
    coalesce((select sum(outstanding) from obligations),0) committed,coalesce((select sum(amount) from recognized),0) executed
 )
 select to_jsonb(s)||jsonb_build_object('balance',approved-executed,'free',approved-executed-committed,
  'by_discipline',coalesce((select jsonb_agg(v) from (select coalesce(discipline,'Sem apropriação') label,sum(amount) amount from recognized group by 1 order by 2 desc)v),'[]'),
  'by_center',coalesce((select jsonb_agg(v) from (select coalesce(center,'Sem centro') label,sum(amount) amount from recognized group by 1 order by 2 desc)v),'[]'),
  'by_supplier',coalesce((select jsonb_agg(v) from (select coalesce(supplier,'Sem fornecedor') label,sum(amount) amount from recognized group by 1 order by 2 desc)v),'[]'),
  'lines_count',(select count(*) from recognized),
  'lines',coalesce((select jsonb_agg(v) from (select * from recognized order by competence desc,id,wid,split_id limit 250 offset coalesce((f->>'offset')::int,0))v),'[]'),
  'budgets',coalesce((select jsonb_agg(to_jsonb(b)||jsonb_build_object('lines',(select jsonb_agg(l) from infra.budget_lines l where l.context_id=c and l.budget_id=b.id)) order by b.version desc) from budgets b),'[]'),
  'commitments',coalesce((select jsonb_agg(k order by k.competence desc) from obligations k),'[]'),
  'ledger',coalesce((select jsonb_agg(t) from (select l.*,
    l.amount+coalesce((select sum(v.amount) from infra.cost_entries v where v.context_id=c and v.reversed_id=l.id
      and v.competence::timestamp at time zone 'America/Sao_Paulo'<p.hi),0)-l.allocated available,
    exists(select from infra.cost_entries v where v.context_id=c and v.reversed_id=l.id and v.origin='reverse'
      and v.competence::timestamp at time zone 'America/Sao_Paulo'<p.hi) reversed
     from ledger l cross join params p where f->>'sector' is null and (p.wid is null or l.wid=p.wid)
     order by l.competence desc,l.id limit 150)t),'[]')) from summary s
$$;
create function infra.work_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare i uuid:=(f->>'id')::uuid;limit_rows int:=least(coalesce((f->>'limit')::int,30),150);skip_rows int:=coalesce((f->>'offset')::int,0);
 detail jsonb;
begin
 if a='work_origin' then
   return (select jsonb_build_object('label',coalesce(l.display_name,e.name,e.public_identifier),'code',e.public_identifier,'id',e.id,'sector',l.block)
    from infra.contexts x join public.map_entities e on e.project_id=x.project_id and e.id=i and not e.is_archived
    left join public.commercial_lots l on l.entity_id=e.id and l.project_id=e.project_id and l.archived_at is null where x.id=c);
 elsif a='works' then
  return (with rows as materialized (select * from infra.work_list(c,f)),
   universe as materialized (select id,critical,state from rows where f->>'state' is null
    union all select id,critical,state from infra.work_list(c,f-'state') where f->>'state' is not null),
   page as materialized (select * from rows order by critical desc,due,updated_at desc,id limit limit_rows offset skip_rows),
   areas as (select work_id, min(unit) unit,sum(planned) planned,sum(applied) applied,sum(deferred) deferred,
    sum(planned-applied) balance,count(*) sections,count(*) filter(where applied=planned) complete
    from infra.paint_sections where context_id=c and work_id in (select id from page)
    group by work_id having count(distinct unit)=1),
   steps as (select work_id,count(*) steps,count(*) filter(where completed_on is not null) complete,
    min(due) filter(where completed_on is null) next_due
    from infra.milestones where context_id=c and work_id in (select id from page) group by work_id),
   last_readings as (select work_id,reference_date,current_value,
     row_number() over(partition by work_id order by at desc,id) idx from infra.progress_entries
     where context_id=c and work_id in (select id from page)),
   readings as (select work_id,jsonb_agg(jsonb_build_array(reference_date,current_value) order by idx desc) latest
      from last_readings where idx<=8 group by work_id),
   mapped as (select work_id,count(*) spots from infra.map_features where context_id=c and archived_at is null
       and work_id in (select id from page) group by work_id)
   select jsonb_build_object('total',(select count(*) from rows),
    'counts',(select jsonb_build_object('all',count(*),'running',count(*) filter(where state='running'),
      'material',count(*) filter(where state='material'),'critical',count(*) filter(where critical),
      'done',count(*) filter(where state='done')) from universe),
    'rows',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object(
      'amounts',to_jsonb(u)-'work_id','plan',to_jsonb(m)-'work_id','trend',p.latest,'spots',coalesce(j.spots,0),
      'method',b.method,'criterion',b.criterion,'planned_start',b.planned_start,'started_at',b.started_at,'finished_at',b.finished_at)
      order by t.critical desc,t.due,t.updated_at desc,t.id) from page t
      join infra.works b on b.context_id=c and b.id=t.id left join areas u on u.work_id=t.id
      left join steps m on m.work_id=t.id left join readings p on p.work_id=t.id left join mapped j on j.work_id=t.id),'[]'),
    'measured',(select count(progress) from rows),'average',(select round(avg(progress),2) from rows),
    'critical',(select count(*) from rows where critical),'running',(select count(*) from rows where state='running'),
    'materials',(select count(*) from rows where state='material'),
    'disciplines',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label) order by label) from infra.disciplines where context_id=c and active),'[]'),
    'centers',case when r && array['cost','coord'] then coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',code||' · '||label) order by code) from infra.cost_centers where context_id=c),'[]') end));
 elsif a='work' then
  select to_jsonb(w)||to_jsonb(t) into detail from infra.works w join infra.work_list(c,jsonb_build_object('id',i)) t on t.id=w.id where w.context_id=c and w.id=i;
  perform infra.require(detail is not null,'Obra não encontrada nesta edição.');
  return detail||jsonb_build_object(
    'steps',coalesce((select jsonb_agg(m order by m.due,m.created_at,m.id) from infra.milestones m where context_id=c and work_id=i),'[]'),
    'sections',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('balance',planned-applied) order by place) from infra.paint_sections p where context_id=c and work_id=i),'[]'),
    'measurements',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('person',m.nome_exibicao,'step',b.title,'place',s.place) order by p.at desc)
      from infra.progress_entries p join infra.contexts x on x.id=c left join public.org_members m on m.org_id=x.org_id and m.user_id=p.author
      left join infra.milestones b on b.context_id=c and b.id=p.milestone_id left join infra.paint_sections s on s.context_id=c and s.id=p.section_id
      where p.context_id=c and p.work_id=i),'[]'),
    'history',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('person',m.nome_exibicao) order by e.id desc)
      from infra.work_events e join infra.contexts x on x.id=c left join public.org_members m on m.org_id=x.org_id and m.user_id=e.author where e.context_id=c and e.work_id=i),'[]'),
    'suppliers',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.name,'role',k.role)) from infra.work_suppliers k join infra.suppliers s on s.context_id=c and s.id=k.supplier_id where k.context_id=c and k.work_id=i),'[]'),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'label',q.protocol)) from infra.work_requests l join infra.requests q on q.context_id=c and q.id=l.request_id where l.context_id=c and l.work_id=i),'[]'),
    'mobilization',infra.mobilization(c,i,infra.today()));
 elsif a='costs' then
  perform infra.authorize(c,'cost');
  return infra.financial(c,f);
 elsif a='suppliers' then
  perform infra.require(r && array['cost','safety','stock','coord','office'],'Consulta restrita a fornecedores.');
  if (f->>'directory')::boolean is not true then
   -- Select lists do not need a phone, tax identifier or an event history.
   return (with names as materialized (select id,name label,specialty from infra.suppliers s where s.context_id=c and (i is null or i=s.id)
     and (f->>'q' is null or concat_ws(' ',s.name,s.specialty) ilike '%'||(f->>'q')||'%'))
    select jsonb_build_object('total',(select count(*) from names),'rows',coalesce((select jsonb_agg(t order by t.label,t.id) from
     (select * from names order by label,id limit limit_rows offset skip_rows)t),'[]')));
  end if;
  return (with fronts as materialized (select id,title,sector from infra.work_list(c,f-'q'-'id'-'state')),
   links as materialized (
    select supplier_id,work_id from infra.work_suppliers where context_id=c
    union select supplier_id,work_id from infra.quotes where context_id=c and 'cost'=any(r)
    union select supplier_id,work_id from infra.orders where context_id=c and r && array['stock','cost','coord']),
   tasks as (
    select k.supplier_id,jsonb_agg(jsonb_build_object('id',w.id,'label',w.title,'sector',w.sector) order by w.title,w.id) fronts
    from links k join fronts w on w.id=k.work_id group by k.supplier_id),
   deliveries as (select o.supplier_id,count(*) orders,count(*) filter(where t.pending) pending,
     count(*) filter(where t.pending and o.due<infra.today()) late,min(o.due) filter(where t.pending) next_due
     from infra.orders o join (select order_id,bool_or(outstanding>0) pending from infra.line_supply(c) group by order_id)t on t.order_id=o.id
     where o.context_id=c and r && array['coord','stock','cost'] and (f->>'sector' is null or o.work_id in (select id from fronts))
      and (f->>'from' is null or o.due::timestamp at time zone 'America/Sao_Paulo'>=(f->>'from')::timestamptz)
      and (f->>'to' is null or o.due::timestamp at time zone 'America/Sao_Paulo'<(f->>'to')::timestamptz) group by o.supplier_id),
   quotes as (select supplier_id,count(*) proposals from infra.quotes where context_id=c and 'cost'=any(r) and work_id in (select id from fronts) group by supplier_id),
   directory as materialized (
    select s.id,s.name label,s.specialty,coalesce(t.fronts,'[]') fronts,
      case when 'cost'=any(r) then s.cnpj end cnpj,case when 'cost'=any(r) then s.contact end contact,
      case when i=s.id and 'cost'=any(r) then s.source end source,
      case when i=s.id and 'cost'=any(r) then s.external_id end external_id,
      case when r && array['coord','cost','stock'] then p.display_name end owner,
      case when 'cost'=any(r) then coalesce(k.proposals,0) end proposals,
      case when r && array['coord','cost','stock'] then coalesce(d.orders,0) end orders,
      case when r && array['coord','cost','stock'] then coalesce(d.pending,0) end pending,
      case when r && array['coord','cost','stock'] then coalesce(d.late,0) end late,d.next_due
    from infra.suppliers s left join public.commission_people p on p.id=s.owner_id
    left join tasks t on t.supplier_id=s.id left join deliveries d on d.supplier_id=s.id left join quotes k on k.supplier_id=s.id
    where s.context_id=c and (i is null or i=s.id)
      and ((f->>'sector' is null and f->>'from' is null and f->>'to' is null) or t.fronts is not null or d.orders>0)
      and (f->>'q' is null or concat_ws(' ',s.name,s.specialty,case when 'cost'=any(r) then s.cnpj end) ilike '%'||(f->>'q')||'%')),
   chosen as materialized (select * from directory where case f->>'state'
     when 'open' then pending>0 when 'late' then late>0 when 'linked' then jsonb_array_length(fronts)>0 when 'quoted' then proposals>0 else true end),
   page as (select * from chosen order by late desc,next_due,label,id limit limit_rows offset skip_rows)
    select jsonb_build_object('total',(select count(*) from chosen),
     'counts',(select jsonb_build_object('all',count(*),'linked',count(*) filter(where jsonb_array_length(fronts)>0),
      'open',count(*) filter(where pending>0),'late',count(*) filter(where late>0),'quoted',count(*) filter(where proposals>0)) from directory),
     'rows',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('events',
       case when i=t.id and 'cost'=any(r) then coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'event',e.event,
       'description',e.description,'at',e.at,'work_id',e.work_id) order by e.at desc) from infra.supplier_events e
       where e.context_id=c and e.supplier_id=t.id),'[]') end)
       order by t.late desc,t.next_due,t.label,t.id) from page t),'[]')));
 elsif a='quotes' then
  perform infra.authorize(c,'cost');
  return (select coalesce(jsonb_agg(t order by t.total,t.delivery_on,t.id),'[]') from (
   select q.*,s.name supplier,w.title work,w.due,items.lines,items.amount+q.freight total,pc.reason choice,pc.at chosen_at,
    count(*) over() total_rows,
    (select m.nome_exibicao from infra.contexts x join public.org_members m on m.org_id=x.org_id and m.user_id=pc.author
     where x.id=c order by m.is_active desc,m.id limit 1) chosen_by,
    (select id from infra.orders o where o.context_id=c and o.quote_id=q.id) order_id,
    q.valid_until<infra.today() expired,q.delivery_on>w.due late
   from infra.quotes q join infra.suppliers s on s.context_id=c and s.id=q.supplier_id join infra.works w on w.context_id=c and w.id=q.work_id
   left join infra.quote_choices pc on pc.context_id=c and pc.quote_id=q.id
   cross join lateral(select jsonb_agg(x order by x.label) lines,sum(x.amount) amount from infra.quote_items x where x.context_id=c and x.quote_id=q.id) items
   where q.context_id=c and (f->>'work_id' is null or q.work_id=(f->>'work_id')::uuid)
    and (f->>'supplier_id' is null or s.id=(f->>'supplier_id')::uuid)
   order by items.amount+q.freight,q.delivery_on,q.id limit limit_rows offset skip_rows)t);
 elsif a='orders' then return infra.orders_read(c,f,r);
 end if;
 raise exception 'Consulta de obra inválida.';
end $$;
select infra.seal();

-- Versioned public quotation brief. Only fields on the share list enter
-- the snapshot. The document never joins the ledger or other proposals.
create table infra.quotation_briefs(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,work_version int not null,
 snapshot jsonb not null,created_at timestamptz not null default now(),author uuid not null default auth.uid(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works
);
create table infra.brief_photos(
 context_id uuid not null,brief_id uuid not null,file_id uuid not null,
 primary key(context_id,brief_id,file_id),foreign key(context_id,brief_id) references infra.quotation_briefs,
 foreign key(context_id,file_id) references infra.files
);
create function infra.brief_requirements(c uuid,w uuid) returns jsonb language plpgsql stable set search_path='' as $$
begin
 return (select coalesce(jsonb_agg(jsonb_build_object('label',k.label,'lead_days',k.lead_days,'version',r.version)
    order by k.label,k.id),'[]') from infra.works t join lateral (select * from infra.requirement_sets v
     where v.context_id=c and v.discipline_id=t.discipline_id and v.published_at is not null
      and v.valid_from<=coalesce(t.planned_start,infra.today()) order by v.version desc limit 1) r
    on r.retired_at is null and
    (r.valid_until is null or r.valid_until>=coalesce(t.planned_start,infra.today()))
    join infra.requirements k on k.context_id=c and k.set_id=r.id and k.supplier_id is null and k.person_ref is null
     and (k.sector is null or k.sector=t.sector) and k.mandatory and (k.work_id is null or k.work_id=w)
    where t.context_id=c and t.id=w);
end $$;
create function infra.brief_command(c uuid,d jsonb,r text[]) returns jsonb language plpgsql set search_path='' as $$
declare w infra.works;b uuid;photo uuid;lines jsonb:='[]';entry jsonb;criteria jsonb;reply date:=(d->>'reply_on')::date;
begin
 perform infra.require(r && array['coord','cost'],'Acesso restrito ao pedido de orçamento.');
 select * into strict w from infra.works where context_id=c and id=(d->>'id')::uuid for update;
 perform infra.version(w.version,d);
 perform infra.require((d->>'confirmed')::boolean and reply is not null and reply<=(d->>'delivery')::date,'Revise datas, áreas, fotos e escopo antes de compartilhar.');
 criteria:=infra.brief_requirements(c,w.id);
 perform infra.require(criteria=d->'requirements','Os requisitos mudaram. Revise o pedido de orçamento.');
 perform infra.require(jsonb_array_length(d->'lines') between 1 and 200,'Preencha os itens a cotar.');
 for entry in select value from jsonb_array_elements(d->'lines') loop
   perform infra.require((entry->>'quantity')::numeric(14,3)>0,'Confira a quantidade.');
   lines:=lines||jsonb_build_object('label',infra.required(entry,'label',200),'unit',infra.required(entry,'unit',16),
     'quantity',(entry->>'quantity')::numeric(14,3));
 end loop;
 insert into infra.quotation_briefs(context_id,work_id,work_version,snapshot) values(c,w.id,w.version,jsonb_build_object(
   'scope',infra.required(d,'scope',3000),'place',infra.required(d,'place'),'discipline',(select label from infra.disciplines where context_id=c and id=w.discipline_id),
   'lines',lines,'reply_on',reply,'delivery',(d->>'delivery')::date,'requirements',criteria)) returning id into b;
 perform infra.require(jsonb_array_length(coalesce(d->'photos','[]'))<=8,'Selecione no máximo oito fotos.');
 for photo in select value::uuid from jsonb_array_elements_text(d->'photos') loop
  perform infra.require(exists(select from infra.files f where f.context_id=c and f.id=photo and f.kind='work'
    and f.work_id=w.id and f.kind='work' and f.mime like 'image/%' and infra.file_allowed(c,f,r)),'Revise a permissão e o vínculo da imagem.');
  insert into infra.brief_photos values(c,b,photo);
 end loop;
 return jsonb_build_object('id',b);
end $$;
create function infra.brief_read(c uuid,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare w uuid:=(f->>'work_id')::uuid;
begin
 perform infra.require(r && array['coord','cost'],'Acesso restrito ao pedido de orçamento.');
 return jsonb_build_object('requirements',infra.brief_requirements(c,w),
  'briefs',coalesce((select jsonb_agg(snapshot||jsonb_build_object('id',b.id,'at',created_at,
   'photos',coalesce((select jsonb_agg(p.file_id) from infra.brief_photos p where p.context_id=c and p.brief_id=b.id),'[]'))
   order by created_at desc) from infra.quotation_briefs b where context_id=c and work_id=w),'[]'));
end $$;
select infra.seal();

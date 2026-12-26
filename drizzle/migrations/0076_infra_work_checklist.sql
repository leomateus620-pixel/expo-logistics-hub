-- Infraestrutura · 0076. Keep existing measurements, approved weights and source
-- identities. The three entry points use the same work, step and file records.
alter table infra.works
  drop constraint works_method_check,
  add constraint works_method_check check (method in ('direct','weighted','quantity','checklist')),
  alter column owner_id drop not null,
  add column external_owner text,
  add constraint work_person_or_name check (
    num_nonnulls(owner_id,external_owner)=1 and length(btrim(external_owner)) between 2 and 140
  );
--> statement-breakpoint
-- Preserve the order entered even when all steps share the transaction timestamp.
alter table infra.milestones
  add column sequence_no bigint generated always as identity,
  add column completed_by uuid,
  add constraint infra_step_work unique(context_id,work_id,id);
--> statement-breakpoint
revoke all on sequence infra.milestones_sequence_no_seq from public,anon,authenticated,service_role;
--> statement-breakpoint
alter table infra.files
  add column milestone_id uuid,
  add constraint infra_file_step foreign key(context_id,work_id,milestone_id)
    references infra.milestones(context_id,work_id,id),
  add constraint infra_file_step_kind check(milestone_id is null or
    (work_id is not null and kind='work' and not restricted and section_id is null));
--> statement-breakpoint
create index infra_work_step_files on infra.files(context_id,work_id,milestone_id)
  where milestone_id is not null;
--> statement-breakpoint
-- A name entered for an external lead is local attribution only. Only a current
-- institutional assignment can authorize an authenticated owner.
create function infra.owns_work(c uuid,w uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from infra.works t join public.commission_people p on p.id=t.owner_id
   where t.context_id=c and t.id=w and p.user_id=auth.uid() and infra.crew_person(c,p.id))
$$;
--> statement-breakpoint
revoke all on function infra.owns_work(uuid,uuid) from public,anon,authenticated,service_role;
--> statement-breakpoint
create or replace function infra.work_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare i uuid:=(d->>'id')::uuid; w infra.works;prior text;rec infra.requests;owner_id_value uuid:=(d->>'owner_id')::uuid;
 external_name text:=nullif(btrim(d->>'external_owner'),'');done_steps int;total_steps int;note text;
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
  perform infra.require(num_nonnulls(owner_id_value,external_name)=1 and
    (external_name is not null or infra.crew_person(c,owner_id_value)),
    'Escolha alguém da comissão de Infraestrutura ou informe um nome.');
  if method_key='checklist' then
   perform infra.require(jsonb_typeof(d->'steps')='array' and jsonb_array_length(d->'steps') between 1 and 100,
     'Adicione de 1 a 100 etapas.');
   perform infra.require((select count(distinct lower(btrim(v->>'title'))) from jsonb_array_elements(d->'steps') v)
     =jsonb_array_length(d->'steps'),'Use uma descrição diferente em cada etapa.');
  end if;
  did:=infra.discipline(c,d->>'discipline');
  perform infra.require(mode_key in ('temporary','permanent','recurring'),'Escolha uma modalidade.');
  if d?'entity_id' then
   perform infra.require(exists(select from infra.contexts x join public.map_entities e on e.project_id=x.project_id and e.id=(d->>'entity_id')::uuid and not e.is_archived where x.id=c),'Ponto fora do parque.');
   if method_key='checklist' then
    perform infra.require(infra.required(d,'place')=(infra.work_read(c,'work_origin',jsonb_build_object('id',d->>'entity_id'),'{}')->>'label'),
      'O local mudou na planta. Selecione-o de novo.');
   end if;
  end if;
  insert into infra.works(context_id,mode,title,scope,place,sector,location_id,entity_id,owner_id,external_owner,progress,technician,executor,requester,team_id,discipline_id,center_id,
    area_m2,planned_start,due,method,criterion,impact,action_needed,collection,template_key,periodicity,lead_days,occurrence)
  values(c,mode_key,infra.required(d,'title'),nullif(btrim(d->>'scope'),''),infra.required(d,'place'),infra.required(d,'sector'),coalesce(rec.location_id,(d->>'location_id')::uuid),
    (d->>'entity_id')::uuid,owner_id_value,external_name,case when method_key='checklist' then 0 end,nullif(btrim(d->>'technician'),''),nullif(btrim(d->>'executor'),''),d->>'requester',(d->>'team_id')::uuid,did,(d->>'center_id')::uuid,
    (d->>'area_m2')::numeric,(d->>'planned_start')::date,(d->>'due')::date,method_key,nullif(btrim(d->>'criterion'),''),d->>'impact',d->>'action_needed',
    case when mode_key='temporary' then 'pending' end,case when mode_key='recurring' then gen_random_uuid() end,d->>'periodicity',(d->>'lead_days')::int,d->>'occurrence')
    returning * into w;
  i:=w.id;
  if method_key='checklist' then
   insert into infra.milestones(context_id,work_id,title)
   select c,i,infra.required(v,'title',180) from jsonb_array_elements(d->'steps') with ordinality as e(v,pos) order by pos;
  elsif d?'steps' or method_key='weighted' or mode_key='permanent' then perform infra.plan_steps(c,i,d->'steps',method_key='weighted');end if;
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
   if owner_id_value is null and external_name is null then
    owner_id_value:=w.owner_id;external_name:=w.external_owner;
   end if;
   perform infra.require((d->>'confirmed')::boolean and num_nonnulls(owner_id_value,external_name)=1
     and (external_name is not null or infra.crew_person(dest,owner_id_value)),'Revise as quantidades, o local e o responsável da comissão.');
   did:=infra.discipline(dest,(select label from infra.disciplines where context_id=c and id=w.discipline_id));
   insert into infra.works(context_id,mode,title,scope,place,sector,entity_id,owner_id,external_owner,progress,discipline_id,method,criterion,planned_start,due,template_key,periodicity,lead_days,occurrence,previous_context,previous_work)
   values(dest,w.mode,w.title,infra.required(d,'scope',3000),w.place,w.sector,
    (select e.id from public.map_entities e join infra.contexts x on x.project_id=e.project_id
      where x.id=dest and e.id=w.entity_id and not e.is_archived),
    owner_id_value,external_name,case when w.method='checklist' then 0 end,did,w.method,w.criterion,(d->>'planned_start')::date,(d->>'due')::date,w.template_key,w.periodicity,w.lead_days,infra.required(d,'occurrence'),c,i)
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
   elsif w.method='checklist' then
    insert into infra.milestones(context_id,work_id,title) select dest,new_id,title from infra.milestones
     where context_id=c and work_id=i order by sequence_no;
   elsif w.method='weighted' then perform infra.plan_steps(dest,new_id,d->'steps',true);
   end if;
   insert into infra.work_events(context_id,work_id,action,state,result) values(dest,new_id,'prepare','planned',w.occurrence);
   update infra.contexts set revision=revision+1,updated_at=now() where id=dest and dest<>c;
   return jsonb_build_object('id',new_id,'context_id',dest,'version',1);
  elsif a='work' then
   perform infra.require(num_nonnulls(owner_id_value,external_name)<=1 and
    (owner_id_value is null or infra.crew_person(c,owner_id_value)),'Responsável sem vínculo vigente com a comissão.');
   perform infra.require(w.state in ('planned','paused') or not(d?'executor' or d?'supplier_id'),'Pause e confira a mobilização antes de trocar o executor.');
   update infra.works set executor=coalesce(d->>'executor',executor),owner_id=case when external_name is null then coalesce(owner_id_value,owner_id) end,
    external_owner=case when owner_id_value is null then coalesce(external_name,external_owner) end,
    technician=coalesce(d->>'technician',technician),due=coalesce((d->>'due')::date,due),team_id=coalesce((d->>'team_id')::uuid,team_id),
    action_needed=coalesce(d->>'action_needed',action_needed),impact=case when d?'impact' then nullif(d->>'impact','') else impact end where context_id=c and id=i;
   why:=infra.required(d,'reason',500);
  elsif a='milestone' and w.method='checklist' then
   -- The parent row is locked and versioned. Recheck authorization after waiting.
   if not ('coord'=any(infra.authorize(c)) or infra.owns_work(c,i)) then
    raise exception using errcode='42501',message='A obra mudou de responsável.';
   end if;
   why:=null;
   if mid is null then
    note:=infra.required(d,'title',180);
    perform infra.require((select count(*)<100 and count(*) filter(where lower(title)=lower(note))=0
      from infra.milestones where context_id=c and work_id=i),'Confira se esta etapa já existe ou se atingiu o limite de 100.');
    insert into infra.milestones(context_id,work_id,title) values(c,i,note) returning id into mid;
    why:='Etapa incluída · '||note;
   else
    perform infra.require(d->>'date' is not null and on_date<=infra.today(),'Informe a conclusão sem data futura.');
    perform infra.require((d->>'confirmed')::boolean,'Confirme a conclusão da etapa.');
    perform infra.require(prior in ('planned','running'),'Retome a execução antes de concluir etapas.');
    if prior='planned' then
     -- Use the same service authorization and safety checks as the portfolio.
     perform infra.work_command(c,'work_state',jsonb_build_object('id',i,'version',w.version,'state','running','confirmed',true));
     select * into strict w from infra.works where context_id=c and id=i;
     prior:=w.state;
    end if;
    update infra.milestones set completed_on=on_date,completed_by=auth.uid(),progress=100
     where context_id=c and work_id=i and id=mid and completed_on is null returning title into note;
    perform infra.require(found,'Etapa concluída ou indisponível nesta obra.');
   end if;
   select count(completed_on),count(*) into done_steps,total_steps from infra.milestones where context_id=c and work_id=i;
   pct:=round(done_steps*100.0/total_steps,3);
   result_text:=note||' · '||done_steps||'/'||total_steps||' · '||pct||'%';
   if why is null or pct is distinct from w.progress then
    insert into infra.progress_entries(context_id,work_id,milestone_id,previous,current_value,reference_date,observation,correction)
      values(c,i,mid,w.progress,pct,case when why is null then on_date else infra.today() end,result_text,why);
   end if;
   update infra.works set progress=pct where context_id=c and id=i;
   if done_steps=total_steps then
    insert into infra.work_events(context_id,work_id,action,old_state,state,result) values(c,i,a,prior,prior,result_text);
    -- One transaction including the permanent-work photo gate. A failed
    -- acceptance leaves the last step open and the previous measurement intact.
    return infra.work_command(c,'work_state',jsonb_build_object('id',i,'version',w.version,
      'state','done','confirmed',true,'result','Checklist concluído · '||result_text));
   end if;
  elsif a='milestone' then
   if mid is null then
    perform infra.require(w.method<>'weighted','A medição ponderada exige o plano integral aprovado.');
    perform infra.plan_steps(c,i,jsonb_build_array(d),false);
   else
    perform infra.require(w.method<>'weighted','Atualize o marco pela medição da etapa.');
    update infra.milestones set completed_on=on_date,completed_by=auth.uid() where context_id=c and work_id=i and id=mid and completed_on is null;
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
    update infra.milestones set progress=new_stage,completed_by=case when new_stage=100 then auth.uid() end,completed_on=case when new_stage=100 then on_date end where context_id=c and id=mid;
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
    elsif w.mode='permanent' or w.method in ('weighted','checklist') then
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
--> statement-breakpoint
create or replace function infra.work_list(c uuid,f jsonb) returns table(id uuid,title text,mode text,state text,sector text,place text,discipline text,
 owner_name text,executor text,impact text,reason text,action_needed text,due date,collection text,progress numeric,version int,
 entity_id uuid,location_id uuid,critical boolean,issues text[],next_step text,last_step text,updated_at timestamptz)
 language sql stable set search_path='' as $$
 with list as (
 select w.id,w.title,w.mode,w.state,w.sector,w.place,b.label,coalesce(v.display_name,w.external_owner) display_name,w.executor,w.impact,w.reason,w.action_needed,w.due,w.collection,w.progress,w.version,
  coalesce(w.entity_id,l.entity_id) entity_id,w.location_id,
  case when w.state in ('done','cancelled') then '{}'::text[] else
   array_remove(array[case when w.impact is not null then w.impact end,
    case when w.state in ('material','supplier','paused') then w.state end,case when w.due<infra.today() then 'overdue' end,
    case when exists(select from infra.milestones m where m.context_id=c and m.work_id=w.id and m.mandatory and m.due<infra.today() and m.completed_on is null) then 'milestone' end,
    case when w.executor is null then 'unassigned' end],null) end flags,
  (select title from infra.milestones m where m.context_id=c and m.work_id=w.id and m.completed_on is null order by m.due,m.created_at,m.sequence_no limit 1) next_step,
  (select title from infra.milestones m where m.context_id=c and m.work_id=w.id and m.completed_on is not null order by m.completed_on desc,m.id limit 1) last_step,
  w.updated_at
 from infra.works w join infra.disciplines b on b.context_id=c and b.id=w.discipline_id
 left join public.commission_people v on v.id=w.owner_id left join infra.locations l on l.context_id=c and l.id=w.location_id
 where w.context_id=c and (f->>'id' is null or w.id=(f->>'id')::uuid)
 and (f->>'mode' is null or w.mode=f->>'mode') and (f->>'sector' is null or w.sector=f->>'sector')
 and (f->>'discipline' is null or b.label=f->>'discipline')
 and (f->>'discipline_id' is null or b.id=(f->>'discipline_id')::uuid)
 and (f->>'from' is null or coalesce(w.due::timestamp at time zone 'America/Sao_Paulo',w.finished_at,'infinity')>=(f->>'from')::timestamptz)
 and (f->>'to' is null or coalesce(w.planned_start::timestamp at time zone 'America/Sao_Paulo',w.created_at)<(f->>'to')::timestamptz)
 and (f->>'q' is null or concat_ws(' ',w.title,w.place,w.sector,w.executor,b.label,v.display_name,w.external_owner) ilike '%'||(f->>'q')||'%')
 )
 select j.id,j.title,j.mode,j.state,j.sector,j.place,j.label,j.display_name,j.executor,j.impact,j.reason,j.action_needed,j.due,j.collection,j.progress,j.version,
 j.entity_id,j.location_id,cardinality(array_remove(j.flags,'unassigned'))>0,j.flags,j.next_step,j.last_step,j.updated_at
 from list j where case coalesce(f->>'state','all') when 'all' then true when 'active' then j.state not in ('done','cancelled')
 when 'collection' then j.collection in ('checking','pending') when 'critical' then cardinality(array_remove(j.flags,'unassigned'))>0
 else j.state=f->>'state' or f->>'state'=any(j.flags) end
 order by cardinality(array_remove(j.flags,'unassigned'))>0 desc,j.due,j.updated_at desc,j.id
$$;
--> statement-breakpoint
create or replace function infra.work_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare i uuid:=(f->>'id')::uuid;limit_rows int:=least(coalesce((f->>'limit')::int,30),150);skip_rows int:=coalesce((f->>'offset')::int,0);
 detail jsonb;
begin
 if a='work_origin' then
   return (select jsonb_build_object('label',coalesce(
      case when nullif(btrim(l.lot_number::text),'') is not null then
        concat_ws(' · ','Quadra '||nullif(btrim(l.block),''),'Lote '||btrim(l.lot_number::text)) end,
      nullif(btrim(l.display_name),''),nullif(btrim(e.name),''),e.public_identifier),'code',e.public_identifier,'id',e.id,'sector',l.block)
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
    'can_check','coord'=any(r) or infra.owns_work(c,i),
    'steps',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('completed_name',person.nome_exibicao,
      'files',coalesce(proofs.n,0)) order by m.due,m.created_at,m.sequence_no)
      from infra.milestones m join infra.contexts x on x.id=c
      left join public.org_members person on person.org_id=x.org_id and person.user_id=m.completed_by
      left join (select z.milestone_id,count(*) n from infra.files z
        where z.context_id=c and z.work_id=i and z.milestone_id is not null and infra.file_allowed(c,z,r)
        group by z.milestone_id) proofs on proofs.milestone_id=m.id
      where m.context_id=c and m.work_id=i),'[]'),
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
--> statement-breakpoint
create or replace function infra.park_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare x infra.contexts;fid uuid:=(f->>'id')::uuid;output jsonb;
begin
 select * into strict x from infra.contexts where id=c;
 if a='park' then return infra.park_context(c); end if;
 if a='atlas' then
  perform infra.require(coalesce(f->>'drawing','A0') in ('A0','A2'),'Referência indisponível.');
  return infra.atlas(c,coalesce(f->>'drawing','A0'));
 end if;
 if a='base_revision' then return to_jsonb(infra.base_revision(c));end if;
 if a='layers' then
  -- Pull each work once. Multiple paths use this same percentage and state.
  -- Keep names, supporting files and checklist details behind a separate read.
  output:=jsonb_build_object('features',infra.markings(c,f,r),'objects',infra.scene_items(c,f,r),
   'links',infra.scene_links(c),'works',(
   select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'work_id',w.id,'mode',w.mode,'label',w.title,'sector',w.sector,
    'entity_id',w.entity_id,'location_id',w.location_id,'lot_id',l.lot_id,'state',w.state,'layer','works','progress',w.progress,
    'critical',w.critical,'place',w.place,'discipline',w.discipline,'due',w.due,'at',w.updated_at,'outdated',
    case when w.entity_id is null then false else e.id is null or (l.id is not null and l.reference_version is distinct from mp.reference_revision) end)
    order by w.critical desc,w.due,w.title,w.id),'[]')
   from (select * from infra.work_list(c,(f-'state'-'id')||jsonb_build_object('state',f->>'work_state')) base
           where base.id is distinct from (f->>'selected_work')::uuid
         union all select * from infra.work_list(c,jsonb_build_object('id',f->>'selected_work'))
           where f->>'selected_work' is not null) w
   join public.map_projects mp on mp.id=x.project_id
   left join infra.locations l on l.context_id=c and l.id=w.location_id
   left join public.map_entities e on e.project_id=x.project_id and e.id=w.entity_id and not e.is_archived
   where w.state<>'cancelled' or f->>'work_state'='cancelled' or f->>'focus_id'=w.id::text),'tickets',(
   select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'label',t.protocol||' · '||t.place,'sector',t.sector,
   'location_id',t.location_id,'entity_id',p.entity_id,'lot_id',p.lot_id,'state',t.state,'service',t.service,
   'team',t.team,'layer','requests','request_id',t.id,'outdated',p.reference_version is distinct from mp.reference_revision)),'[]')
   from infra.request_list(c,f,r) t left join infra.locations p on p.context_id=c and p.id=t.location_id
   join public.map_projects mp on mp.id=x.project_id where t.state not in ('cancelled','merged','refused')
   and (t.state<>'done' or f->>'from' is not null or f->>'to' is not null or f->>'state'='done' or f->>'focus_id'=t.id::text or f->>'id'=t.id::text)));
  return output;
 elsif a='routes' then
  perform infra.authorize(c,'technical');
  return (with links as materialized (
   select m.id,m.version,m.label||' · '||m.sector label from infra.map_features m join infra.geometry_versions g
    on g.context_id=c and m.context_id=c and m.id=g.feature_id and m.version=g.version and g.shape='line'
    where m.archived_at is null and m.layer=case f->>'network' when 'power' then 'power' when 'hydrant_supply' then 'hydrants' else 'water' end
    and g.base_revision=(select infra.base_revision(c)) and concat_ws(' ',m.label,m.sector) ilike '%'||coalesce(f->>'q','')||'%')
   select jsonb_build_object('total',(select count(*) from links),'rows',coalesce(jsonb_agg(t order by t.label),'[]'))
     from (select * from links order by label limit least(coalesce((f->>'limit')::int,40),100) offset coalesce((f->>'offset')::int,0)) t);
 elsif a='lot_search' then
  return (with candidates as materialized (select l.id,l.public_identifier code,l.block,l.lot_number,e.name,l.entity_id,l.display_name as label,p.id as location_id
   from public.commercial_lots l join public.map_entities e on e.project_id=x.project_id and e.id=l.entity_id and not e.is_archived
   left join infra.locations p on p.context_id=c and p.lot_id=l.id
   where l.project_id=x.project_id and l.archived_at is null and (fid is null or l.id=fid)
   and (f->>'q' is null or concat_ws(' ',l.public_identifier,l.block,l.lot_number,l.display_name,e.name) ilike '%'||(f->>'q')||'%') order by l.public_identifier)
   select jsonb_build_object('total',(select count(*) from candidates),'rows',coalesce((select jsonb_agg(v) from
    (select * from candidates limit least(100,coalesce((f->>'limit')::int,40)) offset coalesce((f->>'offset')::int,0))v),'[]')));
 elsif a='reference' then
  perform infra.require(r && array['coord','technical','central','audit'],'Revisão restrita.');
  return (select coalesce(jsonb_agg(jsonb_build_object('version',g.version,'reference',g.base_revision,'at',g.at,'author',m.nome_exibicao,
    'accuracy',g.accuracy,'source',g.source,'geometry_version',g.geometry_version,'path',infra.feature_path(g),'reason',g.reason,
    'lineage',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'label',l.public_identifier,'relationship',k.relationship)),'[]')
      from public.map_lot_lineage k join public.commercial_lots l on l.id=k.target_lot_id and l.project_id=x.project_id and l.archived_at is null
      where k.source_lot_id=g.lot_id)) order by g.version desc),'[]')
    from infra.geometry_versions g left join public.org_members m on m.user_id=g.author and m.org_id=x.org_id
    where g.context_id=c and g.feature_id=fid);
 end if;
 raise exception 'Referência indisponível.';
end $$;
--> statement-breakpoint
create or replace function infra.file_allowed(c uuid,item infra.files,r text[]) returns boolean language sql stable set search_path='' as $$
 select item.context_id=c and item.confirmed_at is not null and case
 when item.restricted or item.kind='safety' then item.restricted and item.kind='safety' and 'safety'=any(r)
 when item.kind in ('cost','quote','order','receipt','history') then 'cost'=any(r)
 when item.kind in ('load','network','reading','notice','hydraulic','meter') then 'technical'=any(r)
 when item.kind='letter' then 'office'=any(r) or 'issue'=any(r)
 when item.kind in ('loan','stock') then r && array['stock','audit']
 when item.kind='work' then r && array['central','coord','technical','audit'] or
   (item.request_id is null and item.supplier_id is null and infra.owns_work(c,item.work_id)) or
   ('cost'=any(r) and item.mime like 'image/%' and item.work_id is not null
    and item.request_id is null and item.supplier_id is null)
 when item.kind in ('visit','photo','public') then r && array['central','audit','technical'] or
   ('field'=any(r) and item.request_id is not null and item.work_id is null and item.supplier_id is null and
    exists(select from infra.visits v where v.context_id=c and v.request_id=item.request_id
       and v.finished_at is null and infra.mine(c,v.shift_id)))
 else false end
$$;
--> statement-breakpoint
create or replace function infra.file_rights(c uuid,a text,d jsonb,r text[]) returns void
language plpgsql stable set search_path='' as $$
declare k text; item infra.files; allowed boolean; target_work uuid;
begin
 if a='draft' then
  allowed:=r && array['central','field','cost','stock','adjust','safety','technical','office','issue','templates'];
 else
  if a='file' then
   k:=d->>'kind';
   if coalesce((d->>'restricted')::boolean,false) and k is distinct from 'safety' then
    raise exception using errcode='42501',message='Use a origem restrita de Segurança do Trabalho.';
   end if;
  else
   select * into item from infra.files where context_id=c and id=(d->>'id')::uuid;
   if not found or (a='file_commit' and item.created_by is distinct from auth.uid())
     or (item.confirmed_at is not null and not infra.file_allowed(c,item,r)) then
    raise exception using errcode='42501',message='Arquivo indisponível para esta função.';
   end if;
   k:=item.kind;
  end if;
  if k='work' and not r && array['coord','central','technical'] then
   -- Do not broaden access to ticket, supplier or location files. A new
   -- version inherits the original bounds, even when the payload says otherwise.
   if a='file_comment' then target_work:=item.work_id;
   elsif d->>'previous_id' is not null then
    select p.work_id into target_work from infra.files p where p.context_id=c and p.id=(d->>'previous_id')::uuid
      and p.kind='work' and p.request_id is null and p.supplier_id is null and infra.file_allowed(c,p,r);
   elsif num_nonnulls(d->>'supplier_id',d->>'request_id',d->>'location_id',d->>'section_id')=0 then
    target_work:=(d->>'work_id')::uuid;
   end if;
  end if;
  allowed:=case
    when k='safety' then 'safety'=any(r)
    when k='letter' then 'office'=any(r)
    when k in ('loan','stock') then 'stock'=any(r)
    when k in ('order','receipt','cost','history','quote') then 'cost'=any(r)
    when k in ('load','network','reading','notice','hydraulic','meter') then 'technical'=any(r)
    when k in ('visit','public','photo') then r && array['central','technical','field']
    when k='work' then r && array['coord','central','technical'] or infra.owns_work(c,target_work)
    else false end;
 end if;
 if allowed is not true then
  raise exception using errcode='42501',message='Seu perfil não permite alterar este tipo de registro.';
 end if;
end $$;
--> statement-breakpoint
create or replace function infra.file_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare i uuid:=(d->>'id')::uuid;r text[]:=infra.authorize(c);item infra.files;prior infra.files;ticket uuid;
begin
 if a='draft' then
  insert into infra.drafts(context_id,form_key,fields,granted_tasks) values(c,infra.required(d,'key',150),d->'fields',r)
  on conflict(context_id,author,form_key) do update set fields=excluded.fields,granted_tasks=excluded.granted_tasks,updated_at=now();
  return jsonb_build_object('id',c);
 end if;
 if a='file' then
  perform infra.throttle(infra.digest('file/'||auth.uid()),120);
  return jsonb_build_object('id',infra.upload(c,d));
 end if;
 -- Serialize a field write against reassignment before locking the file.
 if infra.field_only(r) and exists(select from infra.files where context_id=c and id=i and kind in ('visit','photo','public')) then
  if a='file_comment' or d->>'previous_id' is not null then
   select request_id into ticket from infra.files where context_id=c
     and id=case when a='file_comment' then i else (d->>'previous_id')::uuid end;
  else ticket:=(d->>'request_id')::uuid;end if;
  perform 1 from infra.requests where context_id=c and id=ticket for no key update;
  perform infra.require(exists(select from infra.visits where context_id=c and request_id=ticket
    and finished_at is null and infra.mine(c,shift_id)),'Atendimento fora da sua escala.');
 end if;
 select * into strict item from infra.files where context_id=c and id=i for update;
 if a='file_commit' then
  perform infra.require(item.created_by=auth.uid() and item.confirmed_at is null and item.created_at>now()-interval '24 hours','Envio indisponível.');
  if d->>'previous_id' is not null then
   perform infra.require(item.kind not in ('safety','letter'),'Registre esta revisão diretamente no processo de origem.');
   select * into prior from infra.files p where p.context_id=c and p.id=(d->>'previous_id')::uuid
    and infra.file_allowed(c,p,r) and p.kind=item.kind and p.restricted=item.restricted for update;
   perform infra.require(found,'Confira a origem do arquivo.');
   perform infra.require(not exists(select from infra.files where context_id=c and previous_id=prior.id),
    'Já há uma versão mais recente. Confira o histórico.');
   -- Derive every resource link from the original. An invitation is a credential
   -- for its own upload only. It must never grant a reader access to a revision.
   d:=d||jsonb_build_object('request_id',prior.request_id,'location_id',prior.location_id,'work_id',prior.work_id,
    'supplier_id',prior.supplier_id,'asset_id',prior.asset_id,'item_id',prior.item_id,'movement_id',prior.movement_id,
    'node_id',prior.node_id,
    'entry_id',prior.entry_id,
    'declaration_id',prior.declaration_id,
    'notice_id',prior.notice_id,
    'test_id',prior.test_id,
    'license_id',prior.license_id,
    'point_id',prior.point_id,
    'reading_id',prior.reading_id,
    'assignment_id',prior.assignment_id,
    'letter_id',prior.letter_id,
    'section_id',prior.section_id,'milestone_id',prior.milestone_id,
    'import_id',prior.import_id,
    'loan_id',prior.loan_id,'receipt_id',prior.receipt_id,'order_id',prior.order_id,'quote_id',prior.quote_id,'cost_id',prior.cost_id);
  end if;
  perform infra.require(num_nonnulls(d->>'request_id',d->>'work_id',d->>'location_id',d->>'supplier_id',
   d->>'loan_id',d->>'order_id',d->>'receipt_id',d->>'asset_id',d->>'item_id',d->>'movement_id',
   d->>'quote_id',d->>'cost_id',d->>'entry_id',d->>'declaration_id',d->>'notice_id',d->>'node_id',
   d->>'test_id',d->>'license_id',d->>'point_id',d->>'reading_id',d->>'assignment_id',d->>'import_id',
   d->>'section_id',d->>'letter_id')>0,'Vincule a evidência ao registro de origem.');
  if item.kind in ('visit','public','photo') and not r && array['central','technical'] then
   perform infra.require(d->>'request_id' is not null and num_nonnulls(d->>'work_id',d->>'supplier_id',d->>'location_id')=0,
    'Escolha um atendimento da sua equipe.');
  end if;
  perform infra.require((d->>'letter_id' is null or item.kind='letter') and
   (d->>'section_id' is null or item.kind='work') and
   (num_nonnulls(d->>'item_id',d->>'asset_id')=0 or item.kind in ('stock','meter')) and
   (d->>'import_id' is null or item.kind='history') and
   (num_nonnulls(d->>'node_id',d->>'entry_id',d->>'declaration_id',d->>'notice_id',d->>'test_id',d->>'license_id',d->>'point_id',d->>'reading_id',d->>'assignment_id')=0 or item.kind in ('load','network','hydraulic','reading','notice','meter')),'Origem restrita. Confira a categoria do anexo.');
  perform infra.require((d->>'loan_id' is null or item.kind='loan') and
   (d->>'movement_id' is null or item.kind='stock') and (d->>'quote_id' is null or item.kind='quote') and
   (d->>'order_id' is null or item.kind='order') and (d->>'receipt_id' is null or item.kind='receipt') and
   (d->>'cost_id' is null or item.kind='cost'),'A categoria do arquivo deve corresponder à origem.');
  perform infra.check_file_links(c,item.kind,d);
  if d->>'milestone_id' is not null then
   perform infra.require(item.kind='work' and exists(select from infra.milestones m where m.context_id=c
     and m.work_id=(d->>'work_id')::uuid and m.id=(d->>'milestone_id')::uuid),'A etapa não pertence à obra.');
  end if;
  if item.kind='work' and not r && array['central','technical','coord'] then
   perform 1 from infra.works where context_id=c and id=(d->>'work_id')::uuid for share;
   perform infra.file_rights(c,a,d,r);
  end if;
  update infra.files set
   milestone_id=(d->>'milestone_id')::uuid,
   node_id=(d->>'node_id')::uuid,
   entry_id=(d->>'entry_id')::uuid,
   declaration_id=(d->>'declaration_id')::uuid,
   notice_id=(d->>'notice_id')::uuid,
   test_id=(d->>'test_id')::uuid,
   license_id=(d->>'license_id')::uuid,
   point_id=(d->>'point_id')::uuid,
   reading_id=(d->>'reading_id')::uuid,
   assignment_id=(d->>'assignment_id')::uuid,
   letter_id=(d->>'letter_id')::uuid,
   section_id=(d->>'section_id')::uuid,
   import_id=(d->>'import_id')::uuid,
   asset_id=(d->>'asset_id')::uuid,
   item_id=(d->>'item_id')::uuid,
   movement_id=(d->>'movement_id')::uuid,
   loan_id=(d->>'loan_id')::uuid,
   receipt_id=(d->>'receipt_id')::uuid,
   order_id=(d->>'order_id')::uuid,
   quote_id=(d->>'quote_id')::uuid,
   cost_id=(d->>'cost_id')::uuid,
   confirmed_at=now(),previous_id=prior.id,visit_id=prior.visit_id,request_id=(d->>'request_id')::uuid,
   work_id=(d->>'work_id')::uuid,supplier_id=(d->>'supplier_id')::uuid,location_id=(d->>'location_id')::uuid where context_id=c and id=i returning * into item;
  perform infra.require(infra.file_allowed(c,item,r),'O anexo não pertence ao seu escopo.');
 elsif a='file_comment' then
  perform infra.require(infra.file_allowed(c,item,r),'Acesso restrito.');
  insert into infra.file_comments(context_id,file_id,body) values(c,i,infra.required(d,'body',600));
 end if;
 return jsonb_build_object('id',i);
end $$;
--> statement-breakpoint
create or replace function infra.file_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare item infra.files; id_filter uuid:=(f->>'id')::uuid;
begin
 if a='file' then
  select * into item from infra.files x where x.context_id=c and x.id=id_filter and infra.file_allowed(c,x,r);
  if not found then raise exception using errcode='42501',message='Arquivo indisponível para esta função.'; end if;
  return (select jsonb_build_object('mime',item.mime,'bytes',encode(b.body,'base64'),'checksum',encode(b.checksum,'hex'))
    from infra.blobs b where b.context_id=c and b.id=item.blob_id);
 end if;
 -- A comparison can cross pages. Resolve the two references against current
 -- grants in one query, without accepting another context from the caller.
 if f?'ids' then
  perform infra.require(jsonb_typeof(f->'ids')='array' and jsonb_array_length(f->'ids') between 1 and 2,
    'Selecione até duas fotos.');
 end if;
 return (with permitted as materialized (
  select x.id,x.blob_id,x.kind,x.caption,x.mime,x.byte_count,x.created_at,x.request_id,x.visit_id,x.location_id,x.previous_id,x.work_id,x.supplier_id,
    l.label location_name,req.protocol,w.title work_name,x.milestone_id,ms.title milestone_name,vendor.name supplier_name,
    pat.code asset_code,sku.code item_code,cat.label item_name,term.code loan_code,
    x.node_id,x.entry_id,x.declaration_id,x.notice_id,x.test_id,x.license_id,x.point_id,x.reading_id,x.assignment_id,x.letter_id,x.section_id,x.import_id,
    x.asset_id,x.item_id,x.movement_id,x.loan_id,x.receipt_id,x.order_id,x.quote_id,x.cost_id,
    coalesce(p.nome_exibicao,'Solicitante') author,x.restricted
  from infra.files x join infra.contexts ctx on ctx.id=c left join public.org_members p on p.org_id=ctx.org_id and p.user_id=x.created_by
   left join infra.requests req on req.context_id=c and req.id=x.request_id
   left join infra.works w on w.context_id=c and w.id=x.work_id
   left join infra.milestones ms on ms.context_id=c and ms.work_id=x.work_id and ms.id=x.milestone_id
   left join infra.suppliers vendor on vendor.context_id=c and vendor.id=x.supplier_id
   left join infra.locations l on l.context_id=c and l.id=coalesce(x.location_id,req.location_id)
   left join infra.assets pat on x.kind in ('stock','meter') and pat.context_id=c and pat.id=x.asset_id
   left join infra.items sku on x.kind in ('stock','meter') and sku.context_id=c and sku.id=coalesce(x.item_id,pat.item_id)
   left join infra.item_catalog cat on cat.context_id=c and cat.id=sku.catalog_id
   left join infra.loans term on x.kind='loan' and term.context_id=c and term.id=x.loan_id
  where x.context_id=c and infra.file_allowed(c,x,r)
    and (f->>'work_id' is null or x.work_id=(f->>'work_id')::uuid or x.request_id in (select request_id from infra.work_requests where context_id=c and work_id=(f->>'work_id')::uuid))
    and (f->>'supplier_id' is null or x.supplier_id=(f->>'supplier_id')::uuid)
    and (f->>'request_id' is null or x.request_id=(f->>'request_id')::uuid)
    and (f->>'location_id' is null or l.id=(f->>'location_id')::uuid)
    and (f->>'node_id' is null or x.node_id=(f->>'node_id')::uuid)
    and (f->>'entry_id' is null or x.entry_id=(f->>'entry_id')::uuid)
    and (f->>'declaration_id' is null or x.declaration_id=(f->>'declaration_id')::uuid)
    and (f->>'notice_id' is null or x.notice_id=(f->>'notice_id')::uuid)
    and (f->>'test_id' is null or x.test_id=(f->>'test_id')::uuid)
    and (f->>'license_id' is null or x.license_id=(f->>'license_id')::uuid)
    and (f->>'point_id' is null or x.point_id=(f->>'point_id')::uuid)
    and (f->>'reading_id' is null or x.reading_id=(f->>'reading_id')::uuid)
    and (f->>'assignment_id' is null or x.assignment_id=(f->>'assignment_id')::uuid)
    and (f->>'letter_id' is null or x.letter_id=(f->>'letter_id')::uuid)
    and (f->>'milestone_id' is null or x.milestone_id=(f->>'milestone_id')::uuid)
    and (f->>'section_id' is null or x.section_id=(f->>'section_id')::uuid)
    and (f->>'import_id' is null or x.import_id=(f->>'import_id')::uuid)
    and (f->>'asset_id' is null or x.asset_id=(f->>'asset_id')::uuid)
    and (f->>'item_id' is null or x.item_id=(f->>'item_id')::uuid)
    and (f->>'movement_id' is null or x.movement_id=(f->>'movement_id')::uuid)
    and (f->>'loan_id' is null or x.loan_id=(f->>'loan_id')::uuid)
    and (f->>'receipt_id' is null or x.receipt_id=(f->>'receipt_id')::uuid)
    and (f->>'order_id' is null or x.order_id=(f->>'order_id')::uuid)
    and (f->>'quote_id' is null or x.quote_id=(f->>'quote_id')::uuid)
    and (f->>'cost_id' is null or x.cost_id=(f->>'cost_id')::uuid)
    and (f->>'id' is null or x.id=id_filter)
    and (not (f?'ids') or x.id in (select jsonb_array_elements_text(f->'ids')::uuid))
    and (f->>'author' is null or x.created_by=(f->>'author')::uuid)
    and (f->>'mime' is null or x.mime=f->>'mime')
    and (f->>'visit_id' is null or x.visit_id=(f->>'visit_id')::uuid)
    and (f->>'kind' is null or x.kind=f->>'kind')
    and (f->>'from' is null or x.created_at>=(f->>'from')::timestamptz)
    and (f->>'to' is null or x.created_at<(f->>'to')::timestamptz)
    and (f->>'sector' is null or coalesce(l.sector,req.sector,w.sector)=f->>'sector')
    and (f->>'q' is null or concat_ws(' ',x.caption,coalesce(p.nome_exibicao,'Solicitante'),x.kind,x.mime,l.label,l.code,
      req.protocol,w.title,w.place,ms.title,vendor.name,pat.code,sku.code,cat.label,term.code,ctx.edition) ilike '%'||(f->>'q')||'%')
 ), page as (select * from permitted order by created_at desc,id limit least(60,coalesce((f->>'limit')::int,24)) offset coalesce((f->>'offset')::int,0))
 select jsonb_build_object('total',(select count(*) from permitted),
  'photos',(select count(*) from permitted where mime like 'image/%' and not restricted),'rows',coalesce(jsonb_agg((to_jsonb(page)-'blob_id')||jsonb_build_object(
  'thumbnail',case when f->>'previews'='true' and (not page.restricted or f->>'summary' is distinct from 'true') then
   (select encode(b.thumbnail,'base64') from infra.blobs b where b.context_id=c and b.id=page.blob_id) end,
  'next_id',(select v.id from infra.files v where v.context_id=c and v.previous_id=page.id and infra.file_allowed(c,v,r)),
  'comment_count',case when f->>'summary'='true' then
   (select count(*) from infra.file_comments fc where fc.context_id=c and fc.file_id=page.id) end,
  'comments',case when (f->>'summary') is distinct from 'true' then
   (select jsonb_agg(jsonb_build_object('body',fc.body,'at',fc.at,'author',coalesce(m.nome_exibicao,'Equipe')) order by fc.at,fc.id)
    from infra.file_comments fc join infra.contexts org on org.id=fc.context_id
    left join public.org_members m on m.org_id=org.org_id and m.user_id=fc.author
    where fc.context_id=c and fc.file_id=page.id) end) order by created_at desc,id),'[]')) from page);
end $$;
--> statement-breakpoint
create or replace function public.infra_command(p_context uuid,p_action text,p_key uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c uuid:=p_context;a text:=p_action;d jsonb:=p_data;r text[];task text:=infra.task(a);who_key text:=auth.uid()::text;receipt jsonb;
begin
 r:=infra.authorize(c);
 if not coalesce(task=any(r) or
   (a='milestone' and infra.owns_work(c,(d->>'id')::uuid) and exists(
      select from infra.works w where w.context_id=c and w.id=(d->>'id')::uuid and w.method='checklist')) or (a='provider' and 'safety'=any(r)) or (a='discipline' and 'safety'=any(r)) or (a='requisition' and 'coord'=any(r)) or (task='map' and r && array['coord','technical','central']),false)
   or (a='brief' and not r && array['coord','cost'])
   or (a in ('arrive','start','finish') and not r && array['central','field']) then
  raise exception using errcode='42501',message='Sua função não permite esta ação.';
 end if;
 if a in ('file','file_commit','file_comment','draft') then perform infra.file_rights(c,a,d,r); end if;
 -- Recheck secondary rights even before returning a previously saved receipt.
 if a='asset' then perform infra.authorize(c,'adjust'); end if;
 if a='order_choice' or (a in ('count','asset') and d->>'value' is not null) then perform infra.authorize(c,'cost'); end if;
 if a in ('transfer','allocate','next_work') and d->>'destination' is not null then
  perform infra.authorize((d->>'destination')::uuid,task);
 end if;
 receipt:=infra.start_command(c,who_key,a,p_key,d);
 if receipt is not null then
  perform infra.retry_rights(c,a,p_key,d,r,receipt);
  return receipt;
 end if;
 perform set_config('infra.operation_key',p_key::text,true);
 case
 when a='brief' then receipt:=infra.brief_command(c,d,r);
 when a in ('grant','edition','settings') then receipt:=infra.configure(c,a,d);
 when a in ('location','team','shift','availability') then receipt:=infra.schedule(c,a,d);
 when a='open' then receipt:=infra.open_request(c,d);
 when a in ('reconcile','queue','claim','ready','resume','arrive','start','finish','priority','unassign','cancel','refuse','reopen','rectify','merge')
  then receipt:=infra.advance(c,a,d);
 when a in ('recover','revoke','verify_contact','manual','failed','retry') then receipt:=infra.communicate(c,a,d);
 when a in ('work','milestone','progress','work_state','next_work','convert','paint','discipline','cost_center') then receipt:=infra.work_command(c,a,d);
 when a in ('supplier','quote','order','order_choice','expense','budget','allocate','commitment','reverse_cost') then receipt:=infra.cost_command(c,a,d);
 when task in ('stock','adjust') then receipt:=infra.stock_command(c,a,d);
 when task='technical' then receipt:=infra.network_command(c,a,d);
 when task in ('safety','office','issue','templates') then receipt:=infra.document_command(c,a,d);
 when task='map' then receipt:=infra.geometry_command(c,a,d);
 when a in ('file','file_commit','file_comment','draft') then receipt:=infra.file_command(c,a,d);
 when a in ('import','reverse_import') then receipt:=infra.import_command(c,a,d);
 else raise exception 'Comando não disponível.';
 end case;
 return infra.finish_command(c,who_key,a,p_key,receipt,case when a='grant' then (d->>'task')||' '||(d->>'active')||' · '||(d->>'reason') else d->>'reason' end);
end $$;
--> statement-breakpoint
-- Fail the migration if a client could bypass the audited gateway.
do $$
declare actor text;
begin
 foreach actor in array array['anon','authenticated','service_role'] loop
  if has_function_privilege(actor,'infra.owns_work(uuid,uuid)'::regprocedure,'EXECUTE')
     or has_sequence_privilege(actor,'infra.milestones_sequence_no_seq','USAGE,SELECT,UPDATE') then
    raise exception 'Acesso direto às etapas para %.',actor;
  end if;
 end loop;
 if has_function_privilege('anon','public.infra_command(uuid,text,uuid,jsonb)'::regprocedure,'EXECUTE')
    or not has_function_privilege('authenticated','public.infra_command(uuid,text,uuid,jsonb)'::regprocedure,'EXECUTE') then
  raise exception 'Permissão divergente no registro de obras.';
 end if;
end $$;

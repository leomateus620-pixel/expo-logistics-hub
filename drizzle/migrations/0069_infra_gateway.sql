-- The only public RPC entry points. Arguments never select a table or SQL text.
create function public.infra_context(p_org uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'edition',x.edition,'project_id',x.project_id,
  'opens_on',x.opens_on,'closes_on',x.closes_on,'intake',x.intake,'rights',infra.rights(x.id,auth.uid()))
  order by x.intake desc,x.edition desc),'[]'::jsonb)
 from infra.contexts x where x.org_id=p_org and x.enabled and infra.session_ok() and 'view'=any(infra.rights(x.id,auth.uid()))
$$;

create function infra.task(a text) returns text language sql immutable set search_path='' as $$
 select case
 when a='grant' then 'grant'
 when a in ('edition','settings','priority','reopen','merge','team','shift','availability','work','milestone','progress','work_state','next_work','convert','paint','order_choice','discipline','cost_center') then 'coord'
 when a in ('open','location','reconcile','queue','claim','unassign','ready','resume','cancel','refuse','rectify','manual','failed','retry','recover','revoke','verify_contact') then 'central'
 when a in ('brief','arrive','start','finish','file','file_commit','file_comment','draft') then 'view'
 when a in ('supplier','quote','order','expense','budget','allocate','commitment','reverse_cost','import','reverse_import') then 'cost'
 when a in ('depot','item','asset','move','reserve','release','receive','count','loan','issue_loan','return_loan','collect','requisition','transfer','reverse_move','condition','return_purchase','cancel_loan','loan_note') then 'stock'
 when a in ('approve_count','write_off') then 'adjust'
 when a in ('point','invite_load','load_event','review_load','check_load','entry','assign_meter','remove_meter','reading','node','mount','test','license','edge','interference','notice','survey') then 'technical'
 when a in ('matrix','publish_matrix','submission','review','inspection','close_inspection','invite_submission') then 'safety'
 when a in ('letter','letter_state','letter_number','provider') then 'office'
 when a='issue_letter' then 'issue'
 when a in ('template','approve_template') then 'templates'
 when a in ('feature','archive_feature','reassociate') then 'map'
 end
$$;
-- A receipt confirms an existing effect. It remains available only to a
-- caller still entitled to that effect. Read the persisted layer, assignment
-- or queue exception rather than trusting a payload or the latest visit.
create function infra.retry_rights(c uuid,a text,k uuid,d jsonb,r text[],receipt jsonb) returns void
language plpgsql stable set search_path='' as $$
declare stored_layer text;assigned uuid;overridden boolean;inv infra.invites;
begin
 if a in ('feature','archive_feature','reassociate') then
  select layer into strict stored_layer from infra.map_features where context_id=c and id=(receipt->>'id')::uuid;
  perform infra.authorize(c,case when stored_layer in ('power','water','hydrants','alerts') then 'technical'
    when stored_layer in ('works','resources') then 'coord' else 'central' end);
  if d->>'accuracy'='survey' or (a='reassociate' and (d->>'manual_review')::boolean) then
   perform infra.authorize(c,'technical');
  end if;
 elsif a='entry' and (d->>'requires_meter')::boolean is false and exists(
   select from infra.service_points p join infra.contexts x on x.id=p.context_id
    where p.context_id=c and p.id=(d->>'point_id')::uuid and p.external and x.external_metering) then
  perform infra.authorize(c,'coord');
 elsif a in ('recover','verify_contact','invite_load','invite_submission') and receipt->>'revoked' is distinct from 'true' then
  select * into inv from infra.invites where context_id=c and id=(receipt->>'id')::uuid;
  perform infra.require(found and inv.revoked_at is null and inv.expires_at>now(),
    'Convite indisponível. Confira o responsável e o prazo.');
  if inv.purpose='load' then perform infra.valid_load(inv); end if;
  if inv.purpose='submission' then perform infra.valid_submission(inv,'exchange'); end if;
  if inv.purpose='track' then
   perform infra.require(exists(select from infra.contacts where context_id=c and id=inv.contact_id and main),
    'Confira o responsável atual.');
  end if;
 elsif a in ('claim','arrive','start','finish') then
  select v.shift_id,e.priority_override into assigned,overridden from infra.request_events e
   join infra.visits v on v.context_id=c and v.id=e.visit_id and v.request_id=e.request_id
   where e.context_id=c and e.request_id=(d->>'id')::uuid and e.actor=auth.uid()
    and e.action=a and e.operation_key=k;
  perform infra.require(found and ('central'=any(r) or infra.mine(c,assigned)),
   'Atendimento fora da sua escala. Confirme a situação com a central.');
  if overridden then perform infra.authorize(c,'coord');end if;
 end if;
end $$;
create function public.infra_command(p_context uuid,p_action text,p_key uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c uuid:=p_context;a text:=p_action;d jsonb:=p_data;r text[];task text:=infra.task(a);who_key text:=auth.uid()::text;receipt jsonb;
begin
 r:=infra.authorize(c);
 if not coalesce(task=any(r) or (a='provider' and 'safety'=any(r)) or (a='discipline' and 'safety'=any(r)) or (a='requisition' and 'coord'=any(r)) or (task='map' and r && array['coord','technical','central']),false)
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

create function infra.communicate(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare i uuid:=(d->>'id')::uuid; msg infra.outbox; k infra.contacts; link uuid; ticket uuid;
begin
 if a='revoke' then
  update infra.invites set revoked_at=coalesce(revoked_at,now()) where context_id=c and id=i and purpose in ('track','receipt');
  perform infra.require(found,'Vínculo não encontrado.');
 elsif a in ('recover','verify_contact') then
  select request_id into strict ticket from infra.contacts where context_id=c and id=i;
  perform pg_advisory_xact_lock(hashtextextended('infra/contact/'||c::text||ticket::text,0));
  -- Follow the same invitation-before-contact order as a public confirmation.
  perform 1 from infra.invites v join infra.contacts ct on ct.context_id=c and ct.id=v.contact_id
   where v.context_id=c and ct.request_id=ticket and v.revoked_at is null order by v.id for update of v;
  select * into strict k from infra.contacts where context_id=c and id=i for update;
  if k.request_id<>ticket or (d?'request_id' and k.request_id is distinct from (d->>'request_id')::uuid)
    or (d?'expected_contact' and not exists(select from infra.contacts ct where ct.context_id=c and ct.request_id=ticket
      and ct.main and ct.id=(d->>'expected_contact')::uuid)) then
   raise exception using errcode='PT409',message='A central alterou o pedido. Confira o responsável antes de continuar.';
  end if;
  perform infra.required(d,'reason',500);
  perform infra.require((d->>'verified')::boolean and (k.main or a='verify_contact'),'Confirme o canal e o vínculo do responsável.');
  update infra.invites set revoked_at=now() where context_id=c and contact_id=i and revoked_at is null;
  if not k.main then
   update infra.contacts set main=false where context_id=c and request_id=k.request_id and main;
   update infra.contacts set main=true where context_id=c and id=k.id;
   update infra.invites set revoked_at=now() where context_id=c and revoked_at is null
    and contact_id in (select id from infra.contacts where context_id=c and request_id=k.request_id);
  end if;
  link:=infra.invite(c,'track',decode(d->>'fingerprint','hex'),i,null,null);
  return jsonb_build_object('id',link);
 else
  select * into strict msg from infra.outbox where context_id=c and id=i for update;
  perform infra.require((a='retry' and msg.state='failed' and msg.attempts<5) or (a in ('manual','failed') and msg.state='prepared'),'Confira o estado deste retorno.');
  select e.request_id into strict ticket from infra.request_events e where e.context_id=c and e.id=msg.event_id;
  perform 1 from infra.requests t where t.context_id=c and t.id=ticket for share;
  perform 1 from infra.contacts ct where ct.context_id=c and ct.id=msg.contact_id and ct.main and ct.request_id=ticket for share;
  perform infra.require(found,'Confira o responsável atual.');
  perform infra.require(msg.event_id=infra.current_reply(c,ticket),'A orientação foi substituída. Confira o retorno mais recente.');
  if a='manual' then perform infra.require((d->>'confirmed')::boolean,'Confirme o compartilhamento manual com o contato conferido.'); end if;
  if a='failed' then perform infra.required(d,'reason',500); end if;
  update infra.outbox set state=case when a='retry' then 'prepared' else a end,
   attempts=attempts+case when a='retry' then 1 else 0 end,updated_at=now() where context_id=c and id=i;
  insert into infra.deliveries(context_id,message_id,state,evidence) values(c,i,a,d->>'reason');
 end if;
 return jsonb_build_object('id',i);
end $$;
create function infra.throttle(identity_hash bytea,cap int) returns void language plpgsql set search_path='' as $$
declare bucket timestamptz:=date_trunc('hour',now());n int;
begin
 insert into infra.rate_limits as current_hits(fingerprint,period,hits) values(identity_hash,bucket,1)
 on conflict(period,fingerprint) do update set hits=current_hits.hits+1 returning hits into n;
 if n>cap then raise exception using errcode='PT429', message='Limite temporário. Aguarde antes de tentar novamente.'; end if;
 delete from infra.rate_limits where period<bucket-interval '2 hours';
end $$;
-- A previously enabled intake must not survive archival or transfer of the
-- underlying park. Private sessions also depend on this scope, independently
-- of whether intake for new requests is currently open.
create function infra.live_context(c uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from infra.contexts x join public.map_projects p on p.id=x.project_id and p.org_id=x.org_id
   where x.id=c and x.enabled and not p.is_archived)
$$;
create function public.infra_public(p_action text,p_secret text,p_key uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a text:=p_action;d jsonb:=p_data;c uuid;h bytea:=infra.digest(p_secret);who_key text:='public/'||encode(h,'hex');
 inv infra.invites; r infra.requests; receipt jsonb; answer text; session_key bytea;
 addr text:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip',
  split_part(nullif(current_setting('request.headers',true),'')::jsonb->>'x-forwarded-for',',',1),'local');
begin
 perform infra.require(length(d::text)<=case when a='public_file' then 5650000 else 2000000 end and jsonb_typeof(d)='object','Dados inválidos.');
 if a='info' then
  return coalesce((select jsonb_build_object('open',true,'edition',edition,'emergency',emergency)
   from infra.contexts where enabled and intake and infra.live_context(id)),jsonb_build_object('open',false));
 end if;
 perform infra.require(p_secret ~ '^[a-f0-9]{64}$','Acesso privado indisponível.');
 if a='open' then
  select id into c from infra.contexts where enabled and intake and infra.live_context(id);
  perform infra.require(found,'A entrada de pedidos está fechada.');
  receipt:=infra.start_command(c,who_key,a,p_key,d);
  if receipt is not null then
   perform 1 from infra.invites i where i.context_id=c and i.id=(receipt->>'id')::uuid and i.fingerprint=h
    and i.purpose in ('track','receipt') and i.revoked_at is null and i.expires_at>now() for share;
   perform infra.require(found,'Acesso privado indisponível.');
   return receipt;
  end if;
  perform infra.throttle(infra.digest('origin/'||addr),120);
  perform infra.throttle(infra.digest('contact/'||regexp_replace(d->>'phone','[^0-9]','','g')),12);
  receipt:=infra.open_request(c,d,h);
  return infra.finish_command(c,who_key,a,p_key,receipt);
 end if;
 if a='exchange' then
  select * into inv from infra.invites where fingerprint=h for share;
 else
  select i.* into inv from infra.link_sessions s join infra.invites i on i.context_id=s.context_id and i.id=s.invite_id
   where s.fingerprint=h and s.expires_at>now() for share of i;
 end if;
 c:=inv.context_id;
 perform infra.require(inv.revoked_at is null and inv.expires_at>now() and infra.live_context(c),'Acesso privado indisponível.');
 if inv.purpose='load' then perform infra.valid_load(inv); end if;
 if inv.purpose='submission' then perform infra.valid_submission(inv,a); end if;
 if a='exchange' then
  perform infra.throttle(infra.digest('exchange/'||addr),500);
  session_key:=decode(d->>'fingerprint','hex');
  perform infra.require(octet_length(session_key)=32,'Acesso privado indisponível.');
  insert into infra.link_sessions(context_id,invite_id,fingerprint,expires_at) values(c,inv.id,session_key,least(inv.expires_at,now()+interval '20 minutes'))
   on conflict do nothing;
  perform infra.require(exists(select from infra.link_sessions where fingerprint=session_key and context_id=c and invite_id=inv.id and expires_at>now()),
    'Acesso privado indisponível.');
  return jsonb_build_object('purpose',inv.purpose);
 end if;
 if a='status' and inv.purpose='receipt' then
  return jsonb_build_object('receipt','REF-'||upper(left(inv.contact_id::text,8)),'state','review');
 end if;
 if inv.purpose='track' then
  -- A merged caller receives only the original receipt and a verification
  -- instruction. Their old invitation never gives access to the target.
  select t.* into r from infra.contacts k join infra.requests t on t.context_id=k.context_id
   and t.id=case when k.main then k.request_id else k.origin_request_id end
   where k.id=inv.contact_id and k.context_id=c and
    (k.main or (a='status' and t.state='merged' and t.merged_into=k.request_id));
  perform infra.require(found,'Acesso privado indisponível.');
  if a='status' then
   select reply into answer from infra.request_events where context_id=c and request_id=r.id and id=infra.current_reply(c,r.id)
    and (r.state<>'merged' or action='merge');
   if r.state='assigned' then answer:='Uma equipe foi designada para o atendimento.';
   elsif r.state='working' then answer:='A equipe registrou a chegada ao local.';end if;
   return jsonb_build_object('receipt',r.protocol,'service',r.service,'location',r.location_hint,'state',r.state,
    'version',r.version,'reply',answer,'updated_at',r.updated_at);
  end if;
 end if;
 if a='load_form' and inv.purpose='load' then return infra.load_form(inv); end if;
 if a='load_receipt' and inv.purpose='load' then return infra.load_receipt(inv); end if;
 if a='submission_form' and inv.purpose='submission' then return infra.submission_form(inv); end if;
 -- Scope retries across short sessions for the same invitation.
 who_key:='invite/'||inv.id;
 receipt:=infra.start_command(c,who_key,a,p_key,d);
 if receipt is not null then return receipt; end if;
 perform infra.throttle(infra.digest('action/'||inv.id),35);
 if a='ready' and inv.purpose='track' then
  perform infra.require((d->>'confirmed')::boolean,'Confirme o acesso livre.');
  receipt:=infra.advance(c,'ready',jsonb_build_object('id',r.id,'version',d->'version'),inv.contact_id)-'id';
 elsif a='load_draft' and inv.purpose='load' then receipt:=infra.save_load_draft(inv,d);
 elsif a='submit_load' and inv.purpose='load' then receipt:=infra.submit_load(inv,d);
 elsif a in ('public_file','confirm_file') then receipt:=infra.external_file(inv,a,d);
 elsif a='submit_document' and inv.purpose='submission' then receipt:=infra.submit_document(inv,d);
 else raise exception 'Acesso privado indisponível.'; end if;
 return infra.finish_command(c,who_key,a,p_key,receipt);
end $$;

revoke all on function public.infra_context(uuid),public.infra_command(uuid,text,uuid,jsonb),public.infra_public(text,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.infra_context(uuid),public.infra_command(uuid,text,uuid,jsonb) to authenticated;
grant execute on function public.infra_public(text,text,uuid,jsonb) to anon;
select infra.seal();

create function public.infra_read(p_context uuid,p_view text,p_filter jsonb default '{}') returns jsonb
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
 when a in ('settings','people','teams','requests','request','message','locations','sectors') then result:=infra.service_read(c,a,f,r);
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
revoke all on function public.infra_read(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.infra_read(uuid,text,jsonb) to authenticated;
select infra.seal();

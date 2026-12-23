-- Vault permissions are applied identically to metadata, originals and thumbnails.
alter table infra.files add column node_id uuid,
 add column entry_id uuid,
 add column declaration_id uuid,
 add column notice_id uuid,
 add column test_id uuid,
 add column license_id uuid,
 add column point_id uuid,
 add column reading_id uuid,
 add column assignment_id uuid,
 add column letter_id uuid,
 add column section_id uuid,
 add column import_id uuid,add column quote_id uuid,add column cost_id uuid,
 add foreign key(context_id,quote_id) references infra.quotes,add foreign key(context_id,cost_id) references infra.cost_entries;
create unique index infra_evidence_version on infra.files(context_id,previous_id) where previous_id is not null;
create index infra_evidence_resource on infra.files(context_id,work_id,created_at desc);
create index infra_evidence_type on infra.files(context_id,kind,created_at desc);
create index infra_evidence_supplier on infra.files(context_id,supplier_id) where supplier_id is not null;
create table infra.drafts(
 context_id uuid not null references infra.contexts,author uuid not null default auth.uid(),form_key text not null,
 fields jsonb not null,granted_tasks text[] not null,updated_at timestamptz not null default now(),primary key(context_id,author,form_key),
 check(length(form_key)<=150 and jsonb_typeof(fields)='object' and length(fields::text)<=130000)
);
create function infra.file_allowed(c uuid,item infra.files,r text[]) returns boolean language sql stable set search_path='' as $$
 select item.context_id=c and item.confirmed_at is not null and case
 when item.restricted or item.kind='safety' then item.restricted and item.kind='safety' and 'safety'=any(r)
 when item.kind in ('cost','quote','order','receipt','history') then 'cost'=any(r)
 when item.kind in ('load','network','reading','notice','hydraulic','meter') then 'technical'=any(r)
 when item.kind='letter' then 'office'=any(r) or 'issue'=any(r)
 when item.kind in ('loan','stock') then r && array['stock','audit']
 when item.kind='work' then r && array['central','coord','technical','audit'] or
   ('cost'=any(r) and item.mime like 'image/%' and item.work_id is not null
    and item.request_id is null and item.supplier_id is null)
 when item.kind in ('visit','photo','public') then r && array['central','audit','technical'] or
   ('field'=any(r) and item.request_id is not null and item.work_id is null and item.supplier_id is null and
    exists(select from infra.visits v where v.context_id=c and v.request_id=item.request_id
       and v.finished_at is null and infra.mine(c,v.shift_id)))
 else false end
$$;
-- Check the class before staging bytes or replaying an earlier receipt.
-- A read-only membership or audit role never permits writes on its own.
create function infra.file_rights(c uuid,a text,d jsonb,r text[]) returns void
language plpgsql stable set search_path='' as $$
declare k text; item infra.files; allowed boolean;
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
  allowed:=case
    when k='safety' then 'safety'=any(r)
    when k='letter' then 'office'=any(r)
    when k in ('loan','stock') then 'stock'=any(r)
    when k in ('order','receipt','cost','history','quote') then 'cost'=any(r)
    when k in ('load','network','reading','notice','hydraulic','meter') then 'technical'=any(r)
    when k in ('visit','public','photo') then r && array['central','technical','field']
    when k='work' then r && array['coord','central','technical']
    else false end;
 end if;
 if allowed is not true then
  raise exception using errcode='42501',message='Seu perfil não permite alterar este tipo de registro.';
 end if;
end $$;

-- Parent references narrow the allowed origin. They must never expand access
-- to a sensitive category or attach a proof to a different resource.
create function infra.check_file_links(c uuid,k text,d jsonb) returns void
language plpgsql stable set search_path='' as $$
declare w uuid:=(d->>'work_id')::uuid; req uuid:=(d->>'request_id')::uuid; supplier uuid:=(d->>'supplier_id')::uuid;
 addr uuid:=(d->>'location_id')::uuid; item uuid:=(d->>'item_id')::uuid; asset uuid:=(d->>'asset_id')::uuid;
 node uuid:=(d->>'node_id')::uuid; entry uuid:=(d->>'entry_id')::uuid; point uuid:=(d->>'point_id')::uuid;
begin
 perform infra.require(case k
  when 'letter' then d->>'letter_id' is not null and num_nonnulls(req,w,addr,supplier)=0
  when 'work' then w is not null
  when 'loan' then d->>'loan_id' is not null and exists(select from infra.loans l
    where l.context_id=c and l.id=(d->>'loan_id')::uuid and (w is null or w=l.work_id)
      and (req is null or req=l.request_id) and (addr is null or addr=l.location_id))
  when 'visit' then d->>'previous_id' is not null and req is not null
  when 'public' then d->>'previous_id' is not null and req is not null
  when 'history' then d->>'import_id' is not null
  when 'safety' then w is not null
  else true end,'Confira o vínculo da evidência com seu registro de origem.');
 if req is not null and addr is not null then
  perform infra.require(exists(select from infra.requests where context_id=c and id=req and location_id=addr),
    'O local não corresponde ao atendimento.');
 end if;
 if d->>'section_id' is not null then
  perform infra.require(exists(select from infra.paint_sections where context_id=c and id=(d->>'section_id')::uuid and work_id=w),
    'O trecho não pertence à obra.');
 end if;
 if d->>'quote_id' is not null then
  perform infra.require(exists(select from infra.quotes where context_id=c and id=(d->>'quote_id')::uuid and
   (w is null or work_id=w) and (supplier is null or supplier_id=supplier)),'Confira a obra e a empresa da proposta.');
 end if;
 if d->>'order_id' is not null or d->>'receipt_id' is not null then
  perform infra.require(exists(select from infra.orders o where o.context_id=c
    and (d->>'order_id' is null or o.id=(d->>'order_id')::uuid)
    and (d->>'receipt_id' is null or exists(select from infra.receipts p join infra.order_items oi
       on oi.context_id=c and oi.id=p.order_item_id where p.context_id=c and p.id=(d->>'receipt_id')::uuid and oi.order_id=o.id))
    and (w is null or o.work_id=w) and (req is null or o.request_id=req) and (supplier is null or o.supplier_id=supplier)),
   'Confira o vínculo da entrega com o pedido.');
 end if;
 if item is not null and asset is not null then
  perform infra.require(exists(select from infra.assets where context_id=c and id=asset and item_id=item),'O patrimônio não pertence à variante.');
 end if;
 if d->>'movement_id' is not null then
  perform infra.require(exists(select from infra.stock_movements where context_id=c and id=(d->>'movement_id')::uuid
    and (asset is null or asset_id=asset) and (item is null or item_id=item)
    and (w is null or work_id=w) and (req is null or request_id=req)),'Confira a origem do movimento.');
 end if;
 if node is not null then
  perform infra.require((d->>'test_id' is null or exists(select from infra.hydraulic_tests
     where context_id=c and id=(d->>'test_id')::uuid and node_id=node))
    and (d->>'license_id' is null or exists(select from infra.licenses
     where context_id=c and id=(d->>'license_id')::uuid and node_id=node))
    and (d->>'reading_id' is null or exists(select from infra.park_readings
     where context_id=c and id=(d->>'reading_id')::uuid and node_id=node)),
    'Confira o ativo de origem da rede.');
 end if;
 if point is not null then
  perform infra.require((d->>'declaration_id' is null or exists(select from infra.load_declarations
      where context_id=c and id=(d->>'declaration_id')::uuid and point_id=point))
    and (entry is null or exists(select from infra.power_entries where context_id=c and id=entry and point_id=point))
    and (addr is null or exists(select from infra.service_points where context_id=c and id=point and location_id=addr)),
    'Confira o local e o ponto de atendimento.');
 end if;
 if d->>'assignment_id' is not null then
  perform infra.require(exists(select from infra.meter_assignments m join infra.power_entries e on e.context_id=c and e.id=m.entry_id
    where m.context_id=c and m.id=(d->>'assignment_id')::uuid and (entry is null or entry=m.entry_id)
     and (asset is null or m.asset_id=asset) and (point is null or point=e.point_id)),
    'Confira o medidor e a entrada.');
 end if;
end $$;

create function infra.file_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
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
    'section_id',prior.section_id,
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
  update infra.files set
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
create function infra.file_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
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
    l.label location_name,req.protocol,w.title work_name,vendor.name supplier_name,
    pat.code asset_code,sku.code item_code,cat.label item_name,term.code loan_code,
    x.node_id,x.entry_id,x.declaration_id,x.notice_id,x.test_id,x.license_id,x.point_id,x.reading_id,x.assignment_id,x.letter_id,x.section_id,x.import_id,
    x.asset_id,x.item_id,x.movement_id,x.loan_id,x.receipt_id,x.order_id,x.quote_id,x.cost_id,
    coalesce(p.nome_exibicao,'Solicitante') author,x.restricted
  from infra.files x join infra.contexts ctx on ctx.id=c left join public.org_members p on p.org_id=ctx.org_id and p.user_id=x.created_by
   left join infra.requests req on req.context_id=c and req.id=x.request_id
   left join infra.works w on w.context_id=c and w.id=x.work_id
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
      req.protocol,w.title,w.place,vendor.name,pat.code,sku.code,cat.label,term.code,ctx.edition) ilike '%'||(f->>'q')||'%')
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
-- A published rule determines a documentary effect for a specific work.
-- It never asserts technical clearance or creates institutional accounts.
create table infra.provider_refs(
 context_id uuid not null, id uuid default gen_random_uuid(),supplier_id uuid not null,
 source text not null,external_id text,source_version text,verified boolean not null default false,version integer not null default 1 check(version>0),author uuid not null default auth.uid(),
 at timestamptz not null default now(),primary key(context_id,id),unique(context_id,supplier_id),
 foreign key(context_id,supplier_id) references infra.suppliers
);
create table infra.requirement_sets(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),title text not null,
 version int not null,discipline_id uuid not null,published_by uuid,published_at timestamptz,retired_at timestamptz,publication_reason text,
 valid_from date not null,valid_until date,author uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,discipline_id) references infra.disciplines,
 unique(context_id,discipline_id,version),check(valid_until>=valid_from)
);
create table infra.requirements(
 context_id uuid not null,id uuid default gen_random_uuid(),set_id uuid not null,label text not null,mandatory boolean not null,
 effect text not null check(effect in ('inform','block')),lead_days int not null check(lead_days>=0),reviewer uuid not null,
 supplier_id uuid,work_id uuid,sector text,person_ref text,
 primary key(context_id,id),foreign key(context_id,set_id) references infra.requirement_sets,
 foreign key(context_id,supplier_id) references infra.suppliers,foreign key(context_id,work_id) references infra.works,
 check(effect<>'block' or mandatory)
);
create table infra.document_requests(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,supplier_id uuid not null,requirement_id uuid not null,
 invite_id uuid not null,effective_on date not null,author uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,invite_id),foreign key(context_id,work_id,supplier_id) references infra.work_suppliers,
 foreign key(context_id,requirement_id) references infra.requirements,foreign key(context_id,invite_id) references infra.invites
);
create table infra.submissions(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,supplier_id uuid not null,requirement_id uuid not null,
 submitted_by text not null,valid_from date not null,valid_until date not null,file_id uuid not null,invite_id uuid,
 previous_id uuid,version int not null,author uuid default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,invite_id),unique(context_id,file_id),unique(context_id,work_id,supplier_id,requirement_id,version),check(valid_until>=valid_from),
 foreign key(context_id,work_id,supplier_id) references infra.work_suppliers,foreign key(context_id,requirement_id) references infra.requirements,
 foreign key(context_id,file_id) references infra.files,foreign key(context_id,invite_id) references infra.invites,foreign key(context_id,previous_id) references infra.submissions
);
create table infra.reviews(
 context_id uuid not null,id uuid default gen_random_uuid(),submission_id uuid not null,state text not null check(state in ('approved','correction','rejected')),
 opinion text not null,author uuid not null default auth.uid(),at timestamptz not null default now(),
 primary key(context_id,id),unique(context_id,submission_id),foreign key(context_id,submission_id) references infra.submissions
);
create table infra.inspections(
 context_id uuid not null,id uuid default gen_random_uuid(),work_id uuid not null,request_id uuid,file_id uuid,finding text not null,action text not null,
 owner_id uuid not null references public.commission_people,due date not null,closed_by uuid,closed_at timestamptz,result text,
 author uuid not null default auth.uid(),at timestamptz not null default now(),primary key(context_id,id),
 foreign key(context_id,work_id) references infra.works,foreign key(context_id,request_id) references infra.requests,foreign key(context_id,file_id) references infra.files
);
create function infra.requirement_status(c uuid,w uuid,on_day date)
returns table(requirement_id uuid,supplier_id uuid,work_id uuid,submission_id uuid,status text,blocking boolean,warning boolean)
language sql stable set search_path='' as $$
 select k.id,p.supplier_id,t.id,d.id,flag.status,k.effect='block' and flag.status<>'approved',
  coalesce(flag.status='approved' and (d.valid_until<t.due or d.valid_until<=on_day+k.lead_days),false)
 from infra.works t
 -- Only the last effective version governs a discipline. Expiration cannot revive a superseded rule.
 join (select distinct on (discipline_id) discipline_id,id,valid_until,retired_at
       from infra.requirement_sets where context_id=c and published_at is not null and valid_from<=on_day
       order by discipline_id,version desc) b
   on b.discipline_id=t.discipline_id and b.retired_at is null and (b.valid_until is null or b.valid_until>=on_day)
 join infra.requirements k on k.context_id=c and k.set_id=b.id and (k.sector is null or k.sector=t.sector) and (k.work_id is null or k.work_id=t.id)
 left join infra.work_suppliers p on p.context_id=c and p.work_id=t.id
 left join lateral(select s.* from infra.submissions s where s.context_id=c and s.requirement_id=k.id and s.work_id=t.id and s.supplier_id=p.supplier_id order by s.version desc limit 1)d on true
 left join infra.reviews r on r.context_id=c and r.submission_id=d.id
 cross join lateral(select case when p.supplier_id is null then 'no_provider' when d.id is null then 'missing'
   when d.valid_until<on_day then 'expired' when d.valid_from>on_day then 'future' else coalesce(r.state,'review') end status) flag
 where t.context_id=c and (w is null or t.id=w) and (k.supplier_id is null or k.supplier_id=p.supplier_id)
$$;
create function infra.mobilization(c uuid,w uuid,on_day date) returns text language sql stable set search_path='' as $$
 select case when count(*)=0 then 'undefined' when bool_or(blocking) then 'blocked'
  when bool_or(status='no_provider') then 'no_provider' when bool_or(status<>'approved') then 'pending' when bool_or(warning) then 'expiring' else 'reviewed' end
 from infra.requirement_status(c,w,on_day)
$$;
create function infra.can_mobilize(c uuid,w uuid,on_day date) returns boolean language sql stable set search_path='' as $$
 select not exists(select from infra.requirement_status(c,w,on_day) where blocking)
$$;


create index infra_requirement_set_effective on infra.requirement_sets(context_id,discipline_id,version desc)
 where published_at is not null;
create index infra_requirement_lines on infra.requirements(context_id,set_id,work_id,supplier_id);
create index infra_safety_invite_scope on infra.document_requests(context_id,work_id,supplier_id,requirement_id,at);
create index infra_inspection_due on infra.inspections(context_id,due,work_id) where closed_at is null;
create unique index infra_provider_origin on infra.provider_refs(context_id,lower(source),external_id)
 where external_id is not null;
create table infra.provider_history(
 context_id uuid not null,provider_id uuid not null,version integer not null,
 source text not null,external_id text,source_version text,verified boolean not null,
 author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,provider_id,version),foreign key(context_id,provider_id) references infra.provider_refs
);
alter table infra.templates add column approval_reason text;

-- Templates have one immutable text per version. Approval never claims an
-- external signature, imports a policy or supplies an institutional number.
create function infra.template_command(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 item infra.templates; k text:=d->>'kind'; v int; contents text; next_id uuid:=(d->>'id')::uuid;
begin
 perform infra.authorize(c,'templates');
 if a='approve_template' then
  select kind into k from infra.templates where context_id=c and id=next_id;
 end if;
 perform infra.require(k in ('load','letter','loan','risk','preventive'),'Confira a categoria do modelo.');
 perform pg_advisory_xact_lock(hashtextextended('infra/template/'||c||'/'||k,0));
 if a='template' then
  contents:=infra.required(d,'body',24000);
  if k='letter' then
   perform infra.require(regexp_replace(contents,
     '[{][{][[:space:]]*(orgao|setor|assunto|local|prazo|solicitacao|cidade|data|numero|destinatario|texto|signatario)[[:space:]]*[}][}]','','g')
     !~ '[{][{]|[}][}]','Revise as variáveis do modelo de ofício.');
  end if;
  select coalesce(max(version),0)+1 into v from infra.templates where context_id=c and kind=k;
  insert into infra.templates(context_id,kind,title,body,version)
   values(c,k,infra.required(d,'title'),contents,v) returning * into item;
 elsif a='approve_template' then
  select * into item from infra.templates where context_id=c and id=next_id for update;
  perform infra.version(item.version,d);
  perform infra.require((d->>'confirmed')::boolean and item.approved_at is null and
    not exists(select from infra.templates where context_id=c and kind=k and version>item.version and approved_at is not null),
    'Confira a revisão vigente e confirme a homologação.');
  update infra.templates set approved_at=clock_timestamp(),approved_by=auth.uid(),approval_reason=infra.required(d,'reason',600)
   where context_id=c and id=next_id returning * into item;
 else raise exception 'Ação de modelo indisponível.'; end if;
 return jsonb_build_object('id',item.id,'version',item.version,'approved_at',item.approved_at);
end $$;

create function infra.provider_command(c uuid,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 ref infra.provider_refs; i uuid:=(d->>'id')::uuid; sid uuid:=(d->>'supplier_id')::uuid;
 origin text:=infra.required(d,'source'); xid text:=nullif(btrim(d->>'external_id'),'');
 rev text:=nullif(btrim(d->>'source_version'),''); checked boolean:=coalesce((d->>'verified')::boolean,false);
begin
 perform infra.require(infra.authorize(c) && array['safety','office'],'Inclusão de prestador restrita.');
 perform infra.require(exists(select from infra.suppliers where context_id=c and id=sid)
   and coalesce(length(xid),0)<=200 and coalesce(length(rev),0)<=100,'Confira a empresa e a referência externa.');
 if i is null then
  insert into infra.provider_refs(context_id,supplier_id,source,external_id,source_version,verified)
   values(c,sid,origin,xid,rev,checked) returning * into ref;
 else
  select * into ref from infra.provider_refs where context_id=c and id=i and supplier_id=sid for update;
  perform infra.version(ref.version,d);
  update infra.provider_refs set source=origin,external_id=xid,source_version=rev,verified=checked,
   version=version+1,author=auth.uid(),at=clock_timestamp() where context_id=c and id=i returning * into ref;
 end if;
 insert into infra.provider_history(context_id,provider_id,version,source,external_id,source_version,verified)
  values(c,ref.id,ref.version,ref.source,ref.external_id,ref.source_version,ref.verified);
 return jsonb_build_object('id',ref.id,'version',ref.version);
exception when unique_violation then
 raise exception using errcode='PT409',message='Prestador já vinculado. Confira a empresa e atualize a referência existente.';
end $$;

create function infra.reviewer_list(c uuid) returns table(id uuid,label text)
language sql stable set search_path='' as $$
 select g.actor,m.nome_exibicao from infra.grants g join infra.contexts x on x.id=c
  join public.org_members m on m.org_id=x.org_id and m.user_id=g.actor and m.is_active
 where g.context_id=c and g.task='safety' and g.active and 'safety'=any(infra.rights(c,g.actor))
$$;

create function infra.matrix_command(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 item infra.requirement_sets; line jsonb; i uuid:=(d->>'id')::uuid; disc uuid:=(d->>'discipline_id')::uuid;
 ver int; w uuid; sid uuid; zone text; reviewer_id uuid; eligible uuid[]; ref text; mandatory boolean;
begin
 perform infra.authorize(c,'safety');
 if a='publish_matrix' then
  select discipline_id into disc from infra.requirement_sets where context_id=c and id=i;
 end if;
 perform 1 from infra.disciplines where context_id=c and id=disc for no key update;
 perform infra.require(found,'Escolha uma disciplina desta edição.');
 select array_agg(id) into eligible from infra.reviewer_list(c);
 if a='matrix' then
  perform infra.require(jsonb_typeof(d->'lines')='array' and jsonb_array_length(d->'lines') between 1 and 200,
   'Inclua ao menos um requisito e indique a pessoa encarregada da revisão.');
  perform infra.require(isfinite((d->>'valid_from')::date) and (d->>'valid_until' is null or
   (isfinite((d->>'valid_until')::date) and (d->>'valid_until')::date>=(d->>'valid_from')::date)),
   'Confira o período de vigência da matriz.');
  select coalesce(max(version),0)+1 into ver from infra.requirement_sets where context_id=c and discipline_id=disc;
  insert into infra.requirement_sets(context_id,title,version,discipline_id,valid_from,valid_until)
   values(c,infra.required(d,'title'),ver,disc,(d->>'valid_from')::date,(d->>'valid_until')::date)
   returning * into item;
  for line in select value from jsonb_array_elements(d->'lines') loop
   w:=(line->>'work_id')::uuid; sid:=(line->>'supplier_id')::uuid; zone:=nullif(btrim(line->>'sector'),'');
   reviewer_id:=(line->>'reviewer')::uuid; ref:=nullif(btrim(line->>'person_ref'),'');
   mandatory:=(line->>'mandatory')::boolean;
   perform infra.require(reviewer_id=any(eligible),'Selecione um revisor habilitado nesta edição.');
   perform infra.require((w is null or exists(select from infra.works where context_id=c and id=w and discipline_id=disc
       and (zone is null or sector=zone))) and (sid is null or exists(select from infra.suppliers where context_id=c and id=sid))
     and coalesce(length(ref),0)<=200 and coalesce(length(zone),0)<=200,
     'Confira a frente, a empresa, o setor e a disciplina da exigência.');
   perform infra.require(mandatory is not null and (line->>'effect'='inform' or (mandatory and line->>'effect'='block'))
     and (line->>'lead_days')::int between 0 and 36500,'Defina a antecedência e o efeito da pendência. Bloqueio exige item obrigatório.');
   insert into infra.requirements(context_id,set_id,label,mandatory,effect,lead_days,reviewer,supplier_id,work_id,sector,person_ref)
    values(c,item.id,infra.required(line,'label'),mandatory,line->>'effect',(line->>'lead_days')::int,reviewer_id,sid,w,zone,ref);
  end loop;
 elsif a='publish_matrix' then
  select * into item from infra.requirement_sets where context_id=c and id=i for update;
  perform infra.version(item.version,d);
  perform infra.require((d->>'confirmed')::boolean and item.published_at is null and
    not exists(select from infra.requirement_sets where context_id=c and discipline_id=disc and version>item.version
       and published_at is not null),'Confira a versão e confirme a publicação da matriz.');
  perform infra.require(eligible is not null and not exists(select from infra.requirements
   where context_id=c and set_id=i and not reviewer=any(eligible)),'Revise o acesso dos responsáveis antes de publicar.');
  -- Use the same work rows and deterministic order as service start checks.
  perform 1 from infra.works where context_id=c and discipline_id=disc order by id for no key update;
  update infra.requirement_sets set published_at=clock_timestamp(),published_by=auth.uid(),publication_reason=infra.required(d,'reason',600)
    where context_id=c and id=i returning * into item;
 else raise exception 'Ação de matriz indisponível.'; end if;
 return jsonb_build_object('id',item.id,'version',item.version,'published_at',item.published_at);
end $$;


-- Public links are scoped to one requirement, supplier and work. A new matrix
-- cannot revive a link issued under a previous version.
create function infra.safety_scope(c uuid,w uuid,sid uuid,k uuid,on_day date) returns boolean
language sql stable set search_path='' as $$
 select exists(select from infra.requirement_status(c,w,on_day) s join infra.works t
  on t.context_id=c and t.id=w and t.state not in ('done','cancelled')
  where s.work_id=w and s.supplier_id=sid and s.requirement_id=k)
$$;

create function infra.valid_submission(inv infra.invites,a text) returns void
language plpgsql stable set search_path='' as $$
declare req infra.document_requests;
begin
 select * into req from infra.document_requests where context_id=inv.context_id and invite_id=inv.id;
 perform infra.require(found and inv.purpose='submission' and inv.revoked_at is null and inv.expires_at>now()
   and infra.safety_scope(inv.context_id,req.work_id,req.supplier_id,req.requirement_id,greatest(req.effective_on,infra.today())),
  'Acesso privado indisponível.');
 -- The idempotent submit retry still has to reach the command ledger.
 if a='public_file' then
  perform infra.require(not exists(select from infra.submissions where context_id=inv.context_id and invite_id=inv.id),
    'Documento já recebido.');
 end if;
end $$;

create function infra.submission_form(inv infra.invites) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('edition',x.edition,'supplier',sp.name,'work',w.title,'requirement',k.label,
   'submitted',exists(select from infra.submissions where context_id=inv.context_id and invite_id=inv.id))
 from infra.document_requests req join infra.contexts x on x.id=req.context_id
 join infra.suppliers sp on sp.context_id=req.context_id and sp.id=req.supplier_id
 join infra.works w on w.context_id=req.context_id and w.id=req.work_id
 join infra.requirements k on k.context_id=req.context_id and k.id=req.requirement_id
 where req.context_id=inv.context_id and req.invite_id=inv.id
$$;

create function infra.lock_safety_scope(c uuid,w uuid,sid uuid,k uuid,target date default null) returns date
language plpgsql set search_path='' as $$
declare start_date date; at_date date:=greatest(target,infra.today());
begin
 select planned_start into start_date from infra.works where context_id=c and id=w for no key update;
 if target is null and start_date>at_date and not infra.safety_scope(c,w,sid,k,at_date) then
  at_date:=start_date;
 end if;
 perform infra.require(infra.safety_scope(c,w,sid,k,at_date),'Confira a matriz vigente, a frente e o prestador vinculado.');
 return at_date;
end $$;

create function infra.cancel_pending_submission(c uuid,w uuid,sid uuid,k uuid) returns void
language plpgsql set search_path='' as $$
declare pending uuid;
begin
 -- The public gateway obtains a SHARE lock on an invite before claiming a
 -- work. NOWAIT here avoids a lock inversion with a simultaneous submission.
 for pending in
  select i.id from infra.document_requests req join infra.invites i on i.context_id=c and i.id=req.invite_id
   where req.context_id=c and req.work_id=w and req.supplier_id=sid and req.requirement_id=k
     and i.revoked_at is null and i.expires_at>now()
     and not exists(select from infra.submissions where context_id=c and invite_id=i.id)
   order by i.id for update of i nowait
 loop
  update infra.invites set revoked_at=clock_timestamp() where context_id=c and id=pending;
 end loop;
exception when lock_not_available then
 raise exception using errcode='PT409',message='Há um envio em andamento. Atualize a pendência antes de substituir o convite.';
end $$;

create function infra.invite_submission(c uuid,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare w uuid:=(d->>'work_id')::uuid;sid uuid:=(d->>'supplier_id')::uuid;k uuid:=(d->>'requirement_id')::uuid;
 link uuid; expiry timestamptz; at_date date;
begin
 perform infra.authorize(c,'safety');
 perform infra.require((d->>'confirmed')::boolean,'Confira a empresa e a exigência antes de confirmar.');
 if (d->>'revoke')::boolean then
  link:=(d->>'id')::uuid;
  perform infra.required(d,'reason',600);
  update infra.invites set revoked_at=clock_timestamp()
   where context_id=c and id=link and purpose='submission' and revoked_at is null;
  perform infra.require(found,'Convite indisponível.');
  return jsonb_build_object('id',link,'revoked',true);
 end if;
 at_date:=infra.lock_safety_scope(c,w,sid,k,(d->>'date')::date);
 perform infra.cancel_pending_submission(c,w,sid,k);
 link:=infra.invite(c,'submission',decode(infra.required(d,'fingerprint',64),'hex'),null,null,null);
 insert into infra.document_requests(context_id,work_id,supplier_id,requirement_id,invite_id,effective_on)
  values(c,w,sid,k,link,at_date);
 select expires_at into expiry from infra.invites where context_id=c and id=link;
 return jsonb_build_object('id',link,'expires_at',expiry);
end $$;

-- Confirm the file in the same transaction that establishes its binding.
-- A confirmed record is reusable only for the very same authorized origin.
create function infra.bind_safety_file(c uuid,fid uuid,w uuid,sid uuid,t uuid,link uuid) returns void
language plpgsql set search_path='' as $$
declare item infra.files;
begin
 select * into item from infra.files where context_id=c and id=fid and kind='safety' and restricted for update;
 perform infra.require(found and item.invite_id is not distinct from link and (sid is not null or item.mime like 'image/%'),
   'Anexo restrito indisponível para esta origem.');
 if item.confirmed_at is null then
  perform infra.require(item.created_at>now()-interval '24 hours' and (link is not null or item.created_by=auth.uid()),
    'Envie o arquivo novamente.');
  update infra.files set confirmed_at=clock_timestamp(),work_id=w,supplier_id=sid,request_id=t
   where context_id=c and id=fid;
 else
  perform infra.require(link is null and item.work_id=w and item.supplier_id is not distinct from sid
    and item.request_id is not distinct from t,'O documento já pertence a outro registro.');
 end if;
end $$;

create function infra.record_submission(c uuid,d jsonb,link uuid default null) returns jsonb
language plpgsql set search_path='' as $$
declare
 w uuid; sid uuid; k uuid; at_date date; fid uuid:=(d->>'file_id')::uuid; submitter text:=infra.required(d,'submitted_by');
 valid_start date:=(d->>'valid_from')::date; valid_end date:=(d->>'valid_until')::date;
 prior infra.submissions; item infra.submissions;
begin
 perform infra.require(isfinite(valid_start) and isfinite(valid_end) and valid_end>=valid_start,
  'Informe o início e o fim da validade do documento.');
 if link is null then
  perform infra.authorize(c,'safety');
  w:=(d->>'work_id')::uuid; sid:=(d->>'supplier_id')::uuid; k:=(d->>'requirement_id')::uuid;
  at_date:=(d->>'date')::date;
 else
  perform infra.require((d->>'confirmed')::boolean,'Confira o documento e a data de validade.');
  select work_id,supplier_id,requirement_id,effective_on into w,sid,k,at_date
   from infra.document_requests where context_id=c and invite_id=link;
 end if;
 perform infra.lock_safety_scope(c,w,sid,k,at_date);
 if link is null then
  perform infra.cancel_pending_submission(c,w,sid,k);
 else
  perform infra.require(not exists(select from infra.submissions where context_id=c and invite_id=link),
   'Documento já recebido.');
 end if;
 perform infra.bind_safety_file(c,fid,w,sid,null,link);
 perform infra.require(not exists(select from infra.submissions where context_id=c and file_id=fid),
   'Esta versão já está em conferência.');
 select * into prior from infra.submissions where context_id=c and work_id=w and supplier_id=sid and requirement_id=k
   order by version desc limit 1;
 insert into infra.submissions(context_id,work_id,supplier_id,requirement_id,submitted_by,valid_from,valid_until,
    file_id,invite_id,previous_id,version,author)
  values(c,w,sid,k,submitter,valid_start,valid_end,fid,link,prior.id,coalesce(prior.version,0)+1,
   case when link is null then auth.uid() end) returning * into item;
 return jsonb_build_object('id',item.id,'version',item.version,'receipt','DOC-'||upper(left(item.id::text,8)));
end $$;
create function infra.submit_document(inv infra.invites,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
begin
 perform infra.valid_submission(inv,'submit_document');
 return infra.record_submission(inv.context_id,d,inv.id);
end $$;

create function infra.review_document(c uuid,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare item infra.submissions; decision text:=d->>'state'; author_id uuid; note text:=infra.required(d,'opinion',3000);
begin
 perform infra.authorize(c,'safety');
 select * into item from infra.submissions where context_id=c and id=(d->>'id')::uuid;
 perform infra.version(item.version,d);
 select reviewer into author_id from infra.requirements where context_id=c and id=item.requirement_id;
 if author_id is distinct from auth.uid() then
  raise exception using errcode='42501',message='O parecer cabe à pessoa indicada na matriz.';
 end if;
 perform infra.lock_safety_scope(c,item.work_id,item.supplier_id,item.requirement_id,(d->>'date')::date);
 if exists(select from infra.submissions where context_id=c and work_id=item.work_id and supplier_id=item.supplier_id
    and requirement_id=item.requirement_id and version>item.version)
   or exists(select from infra.reviews where context_id=c and submission_id=item.id) then
  raise exception using errcode='PT409',message='Documento substituído ou já revisado. Confira a versão atual.';
 end if;
 perform infra.require((d->>'confirmed')::boolean and decision in ('approved','correction','rejected')
   and (decision<>'approved' or item.valid_until>=infra.today()),'Confira o parecer e a validade antes de aprovar.');
 insert into infra.reviews(context_id,submission_id,state,opinion) values(c,item.id,decision,note);
 return jsonb_build_object('id',item.id,'version',item.version,'state',decision);
end $$;

create function infra.inspection_command(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare item infra.inspections; fid uuid:=(d->>'file_id')::uuid; w uuid:=(d->>'work_id')::uuid;
 owner_ref uuid:=(d->>'owner_id')::uuid; ticket uuid:=(d->>'request_id')::uuid;
begin
 perform infra.authorize(c,'safety');
 if a='inspection' then
  perform infra.require(infra.person(c,owner_ref) and isfinite((d->>'due')::date),'Selecione o responsável e a data de conferência.');
  if fid is not null then perform infra.bind_safety_file(c,fid,w,null,ticket,null); end if;
  insert into infra.inspections(context_id,work_id,request_id,file_id,finding,action,owner_id,due)
   values(c,w,ticket,fid,infra.required(d,'finding',2000),infra.required(d,'action',2000),owner_ref,(d->>'due')::date)
   returning * into item;
 elsif a='close_inspection' then
  perform infra.require((d->>'confirmed')::boolean,'Confirme a verificação da providência.');
  update infra.inspections set result=infra.required(d,'result',2000),closed_at=clock_timestamp(),closed_by=auth.uid()
    where context_id=c and id=(d->>'id')::uuid and closed_at is null returning * into item;
  if not found then raise exception using errcode='PT409',message='Confira a inspeção e a última revisão.';end if;
 else raise exception 'Operação de inspeção indisponível.';end if;
 return jsonb_build_object('id',item.id,'closed_at',item.closed_at);
end $$;


-- The workflow lock version changes on every transition. A content revision
-- changes only when an author saves a new draft or rectification. Numbers
-- belong to the confirmed organization and series, including across editions.
alter table infra.contexts add constraint infra_ctx_org unique(id,org_id);
create table infra.letters(
 context_id uuid not null,id uuid default gen_random_uuid(),org_id uuid not null,
 revision integer not null default 1 check(revision>0),version integer not null default 1 check(version>=revision),
 number text,numbering_scope text,
 state text not null default 'draft' check(state in
   ('draft','review','numbering','signature','signed','issued','sent','answered','closed','cancelled')),
 signed_file_id uuid,issued_at timestamptz,created_at timestamptz not null default clock_timestamp(),
 created_by uuid not null default auth.uid(),updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid not null default auth.uid(),
 primary key(context_id,id),foreign key(context_id,org_id) references infra.contexts(id,org_id),
 check((number is null)=(numbering_scope is null)),
 check(number is null or (number !~ '[[:cntrl:]]' and length(btrim(number)) between 1 and 100)),
 check(state in ('draft','review','numbering','cancelled') or number is not null),
 check(state not in ('signed','issued','sent','answered','closed') or signed_file_id is not null),
 check(state not in ('issued','sent','answered','closed') or issued_at is not null)
);
create unique index infra_official_number on infra.letters(org_id,upper(btrim(numbering_scope)),
 regexp_replace(upper(number),'[[:space:]]+','','g')) where number is not null;
create index infra_letter_state on infra.letters(context_id,state,updated_at desc);
alter table infra.files add foreign key(context_id,letter_id) references infra.letters,
 add constraint infra_letter_attachment unique(context_id,letter_id,id),
 add check(letter_id is null or kind='letter');
alter table infra.letters add foreign key(context_id,id,signed_file_id)
 references infra.files(context_id,letter_id,id);

create table infra.letter_versions(
 context_id uuid not null,letter_id uuid not null,revision integer not null,
 agency text not null,department text,recipient text not null,city text not null,date date not null,
 subject text not null,request text not null,place text not null,deadline date,body text not null,signatory text not null,
 template_id uuid,work_id uuid,request_id uuid,location_id uuid,reason text,
 author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,letter_id,revision),
 foreign key(context_id,letter_id) references infra.letters,foreign key(context_id,template_id) references infra.templates,
 foreign key(context_id,work_id) references infra.works,foreign key(context_id,request_id) references infra.requests,
 foreign key(context_id,location_id) references infra.locations,
 check(isfinite(date) and isfinite(deadline) and deadline>=date),check(revision=1 or reason is not null)
);
alter table infra.letters add foreign key(context_id,id,revision) references infra.letter_versions
 deferrable initially deferred;
create index infra_letter_deadline on infra.letter_versions(context_id,deadline) where deadline is not null;
create index infra_letter_origin on infra.letter_versions(context_id,work_id,request_id);
create table infra.letter_attachments(
 context_id uuid not null,letter_id uuid not null,revision integer not null,file_id uuid not null,position int not null,
 primary key(context_id,letter_id,revision,file_id),unique(context_id,letter_id,revision,position),
 foreign key(context_id,letter_id,revision) references infra.letter_versions,
 foreign key(context_id,letter_id,file_id) references infra.files(context_id,letter_id,id)
);
create table infra.letter_events(
 context_id uuid not null,letter_id uuid not null,revision integer not null,version integer not null,
 state text not null,number text,reason text,protocol text,manual boolean not null default false,file_id uuid,
 author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,letter_id,version),
 foreign key(context_id,letter_id,revision) references infra.letter_versions,
 foreign key(context_id,letter_id,file_id) references infra.files(context_id,letter_id,id)
);
create unique index infra_signed_once on infra.letter_events(context_id,file_id) where state='signed';
create table infra.letter_issues(
 context_id uuid not null,letter_id uuid not null,revision integer not null,
 number text not null,numbering_scope text not null,template_id uuid not null,file_id uuid not null,
 checksum bytea not null check(octet_length(checksum)=32),issued_at timestamptz not null,author uuid not null default auth.uid(),
 primary key(context_id,letter_id,revision),foreign key(context_id,letter_id,revision) references infra.letter_versions,
 foreign key(context_id,template_id) references infra.templates,
 foreign key(context_id,letter_id,file_id) references infra.files(context_id,letter_id,id)
);

create function infra.letter_attachments(c uuid,i uuid,rev int,files jsonb) returns void
language plpgsql set search_path='' as $$
declare part record; item infra.files;
begin
 if files is null and rev>1 then
  insert into infra.letter_attachments(context_id,letter_id,revision,file_id,position)
   select c,i,rev,file_id,position from infra.letter_attachments where context_id=c and letter_id=i and revision=rev-1;
  return;
 end if;
 files:=coalesce(files,'[]');
 perform infra.require(jsonb_typeof(files)='array' and jsonb_array_length(files)<=50,'Confira a lista de anexos.');
 for part in select value::uuid as fid,ordinality from jsonb_array_elements_text(files) with ordinality order by value loop
  select * into item from infra.files where context_id=c and id=part.fid and kind='letter' and not restricted
    and invite_id is null for update;
  perform infra.require(found and ((item.confirmed_at is not null and item.letter_id=i)
    or (item.confirmed_at is null and item.created_by=auth.uid() and item.created_at>now()-interval '24 hours')),
   'O anexo precisa pertencer a esta minuta.');
  if item.confirmed_at is null then
   update infra.files set confirmed_at=clock_timestamp(),letter_id=i where context_id=c and id=item.id;
  end if;
  insert into infra.letter_attachments(context_id,letter_id,revision,file_id,position)
   values(c,i,rev,item.id,part.ordinality);
 end loop;
end $$;

create function infra.letter_command(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 i uuid:=(d->>'id')::uuid; current_letter infra.letters; content infra.letter_versions;
 state_to text:=d->>'state'; why text:=nullif(btrim(d->>'reason'),''); ref text:=nullif(btrim(d->>'protocol'),'');
 manual_log boolean:=coalesce((d->>'manual')::boolean,false); fid uuid:=(d->>'file_id')::uuid;
 model uuid:=(d->>'template_id')::uuid; official text; scope text; signed infra.files; desired_version int;
begin
 perform infra.authorize(c,case when a='issue_letter' then 'issue' else 'office' end);
 perform infra.require(coalesce(length(why),0)<=3000 and coalesce(length(ref),0)<=300,'Resuma o registro e confira a referência.');
 if a='letter' and i is null then
  insert into infra.letters(context_id,org_id) select c,x.org_id from infra.contexts x where x.id=c returning * into current_letter;
  i:=current_letter.id;
 else
  select * into current_letter from infra.letters where context_id=c and id=i for update;
  perform infra.version(current_letter.version,d);
  select * into strict content from infra.letter_versions where context_id=c and letter_id=i and revision=current_letter.revision;
 end if;
 if a='letter' then
  if content.letter_id is not null then
   perform infra.require(why is not null and current_letter.state<>'cancelled','Registre o motivo da revisão de um ofício vigente.');
   update infra.letters set revision=revision+1,version=version+1,state='draft',signed_file_id=null,issued_at=null,
    updated_at=clock_timestamp(),updated_by=auth.uid() where context_id=c and id=i returning * into current_letter;
  end if;
  perform infra.require(model is null or exists(select from infra.templates where context_id=c and id=model
    and kind='letter' and approved_at is not null),'Escolha um modelo de ofício homologado ou mantenha a minuta sem modelo.');
  perform infra.require(isfinite((d->>'date')::date) and (d->>'deadline' is null or
     (isfinite((d->>'deadline')::date) and (d->>'deadline')::date>=(d->>'date')::date)),'Confira a data e o prazo do ofício.');
  insert into infra.letter_versions(context_id,letter_id,revision,agency,department,recipient,city,date,subject,request,place,
   deadline,body,signatory,template_id,work_id,request_id,location_id,reason)
  values(c,i,current_letter.revision,infra.required(d,'agency'),nullif(btrim(d->>'department'),''),
    infra.required(d,'recipient'),infra.required(d,'city'),(d->>'date')::date,infra.required(d,'subject',500),
    infra.required(d,'request',5000),infra.required(d,'place',300),(d->>'deadline')::date,infra.required(d,'body',40000),
    infra.required(d,'signatory'),model,(d->>'work_id')::uuid,(d->>'request_id')::uuid,(d->>'location_id')::uuid,why);
  perform infra.letter_attachments(c,i,current_letter.revision,d->'attachments');
  fid:=null; ref:=null; manual_log:=false;
 else
  perform infra.require((d->>'confirmed')::boolean,'Revise a operação antes de confirmar.');
  if a='letter_number' then
   perform infra.require(current_letter.state='numbering','A minuta ainda não está em numeração.');
   official:=infra.required(d,'number',100);
   select numbering_scope into scope from infra.contexts where id=c for no key update;
   perform infra.require(length(btrim(scope))>0,'Confirme o escopo da numeração institucional nas configurações.');
   perform infra.require(current_letter.number is null or (current_letter.number=official and current_letter.numbering_scope=scope),
     'A retificação preserva o número e a série originais.');
   begin
    update infra.letters set number=official,numbering_scope=scope where context_id=c and id=i;
   exception when unique_violation then
    raise exception using errcode='PT409',message='Número já reservado nesta série. Confira a indicação institucional.';
   end;
   state_to:='signature'; fid:=null; ref:=null; manual_log:=false;
  elsif a='letter_state' then
   perform infra.require(case state_to
    when 'review' then current_letter.state='draft'
    when 'numbering' then current_letter.state='review'
    when 'signature' then current_letter.state='review' and current_letter.number is not null
    when 'signed' then current_letter.state='signature'
    when 'sent' then current_letter.state='issued'
    when 'answered' then current_letter.state='sent'
    when 'closed' then current_letter.state='answered' or (current_letter.state='sent' and why is not null)
    when 'cancelled' then current_letter.state not in ('closed','cancelled') and why is not null
    else false end,'Confira a fase atual e registre a justificativa necessária.');
   if fid is not null then
    select * into signed from infra.files where context_id=c and id=fid and letter_id=i and kind='letter'
      and confirmed_at is not null and not restricted;
    perform infra.require(found,'Confira o arquivo vinculado ao ofício.');
   end if;
   if state_to='signed' then
    perform infra.require(signed.mime='application/pdf' and signed.created_at>=content.at
       and not exists(select from infra.letter_events where context_id=c and file_id=fid and state='signed')
       and not exists(select from infra.letter_attachments where context_id=c and letter_id=i and file_id=fid),
     'Anexe o PDF assinado e recebido para esta revisão do ofício.');
    perform infra.require(content.template_id is not null,'Sem modelo homologado, o documento permanece como minuta.');
    update infra.letters set signed_file_id=fid where context_id=c and id=i;
   elsif state_to='sent' then
    perform infra.require(ref is not null or fid is not null or (manual_log and why is not null),
      'Anexe o comprovante, informe o protocolo ou identifique o registro manual do envio.');
   elsif state_to='answered' then
    perform infra.require(num_nonnulls(ref,fid,why)>0,'Identifique a resposta recebida ou anexe o retorno oficial.');
   end if;
   if state_to not in ('sent','answered') then ref:=null;manual_log:=false;end if;
  elsif a='issue_letter' then
   perform infra.require(current_letter.state='signed' and current_letter.number is not null and current_letter.signed_file_id is not null,
     'A emissão exige número institucional, modelo homologado e PDF assinado.');
   perform pg_advisory_xact_lock(hashtextextended('infra/template/'||c||'/letter',0));
   select id into model from infra.templates where context_id=c and kind='letter' and approved_at is not null
     order by version desc limit 1;
   perform infra.require(model=content.template_id,'Revise a minuta com o modelo homologado vigente.');
   select numbering_scope into scope from infra.contexts where id=c for no key update;
   perform infra.require(scope=current_letter.numbering_scope,'Confira a série institucional antes de emitir.');
   fid:=current_letter.signed_file_id; ref:=null; manual_log:=false;
   insert into infra.letter_issues(context_id,letter_id,revision,number,numbering_scope,template_id,file_id,checksum,issued_at)
    select c,i,current_letter.revision,current_letter.number,scope,model,fid,b.checksum,clock_timestamp()
     from infra.files f join infra.blobs b on b.context_id=c and b.id=f.blob_id where f.context_id=c and f.id=fid
      and f.letter_id=i and f.kind='letter' and not f.restricted and f.confirmed_at is not null and f.mime='application/pdf'
    returning issued_at into current_letter.issued_at;
   perform infra.require(found,'A via assinada não pôde ser conferida.');
   state_to:='issued';
  else raise exception 'Ação de ofício indisponível.';end if;
  update infra.letters set state=state_to,version=version+1,issued_at=current_letter.issued_at,
    updated_at=clock_timestamp(),updated_by=auth.uid() where context_id=c and id=i returning * into current_letter;
 end if;
 insert into infra.letter_events(context_id,letter_id,revision,version,state,number,reason,protocol,manual,file_id)
  values(c,i,current_letter.revision,current_letter.version,current_letter.state,current_letter.number,why,ref,manual_log,fid);
 return jsonb_build_object('id',i,'version',current_letter.version,'revision',current_letter.revision,
   'number',current_letter.number,'state',current_letter.state);
end $$;


create function infra.letter_version_data(c uuid,i uuid,v int) returns jsonb
language sql stable set search_path='' as $$
 select (to_jsonb(b)-'context_id')||jsonb_build_object('id',i,'version',v,'number',e.number,'state',e.state,'updated_at',e.at,
    'overdue',coalesce(b.deadline<infra.today() and e.state not in ('answered','closed','cancelled'),false),
    'template',case when tpl.id is not null then to_jsonb(tpl)-'context_id'-'approval_reason' end,
    'signed_file_id',(select file_id from infra.letter_events where context_id=c and letter_id=i and revision=v and state='signed'),
    'issued_at',issued.issued_at,'checksum',encode(issued.checksum,'hex'),
    'attachments',coalesce((select jsonb_agg(jsonb_build_object('id',fi.id,'caption',fi.caption,'mime',fi.mime)
        order by f.position) from infra.letter_attachments f join infra.files fi on fi.context_id=c and fi.id=f.file_id
       where f.context_id=c and f.letter_id=i and f.revision=v and fi.kind='letter' and not fi.restricted
         and fi.confirmed_at is not null),'[]'))
 from infra.letter_versions b
  left join infra.templates tpl on tpl.context_id=c and tpl.id=b.template_id
  left join infra.letter_issues issued on issued.context_id=c and issued.letter_id=i and issued.revision=v
  left join lateral(select number,state,at from infra.letter_events where context_id=c and letter_id=i and revision=v
     order by version desc limit 1)e on true
 where b.context_id=c and b.letter_id=i and b.revision=v
$$;

create function infra.letter_read(c uuid,a text,f jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare i uuid:=(f->>'id')::uuid; current_letter infra.letters;
begin
 if a='letter' then
  select * into current_letter from infra.letters where context_id=c and id=i;
  perform infra.require(found,'Ofício indisponível nesta edição.');
  return infra.letter_version_data(c,i,current_letter.revision)||(to_jsonb(current_letter)-'org_id'-'context_id')
   ||jsonb_build_object('history',(
    select jsonb_agg(jsonb_build_object('state',e.state,'version',e.version,'revision',e.revision,'number',e.number,
      'at',e.at,'author',p.nome_exibicao,'reason',e.reason,'protocol',e.protocol,'manual',e.manual,'file_id',e.file_id)
      order by e.version desc)
    from infra.letter_events e left join public.org_members p on p.org_id=current_letter.org_id and p.user_id=e.author
    where e.context_id=c and e.letter_id=i),
   'versions',(select jsonb_agg(infra.letter_version_data(c,i,b.revision) order by b.revision desc)
    from infra.letter_versions b where b.context_id=c and b.letter_id=i));
 end if;
 return (with base as materialized (
    select h.id,h.version,h.revision,h.number,h.state,h.updated_at,h.signed_file_id,h.issued_at,
      b.agency,b.department,b.recipient,b.city,b.date,b.subject,b.request,b.place,b.deadline,b.body,b.signatory,b.template_id,
      b.work_id,b.request_id,b.location_id,coalesce(loc.sector,w.sector,r.sector) as sector,
      coalesce(b.deadline<infra.today() and h.state not in ('answered','closed','cancelled'),false) overdue
    from infra.letters h join infra.letter_versions b on b.context_id=c and b.letter_id=h.id and b.revision=h.revision
    left join infra.locations loc on loc.context_id=c and loc.id=b.location_id
    left join infra.works w on w.context_id=c and w.id=b.work_id
    left join infra.requests r on r.context_id=c and r.id=b.request_id
    where h.context_id=c and (i is null or h.id=i)
     and (f->>'work_id' is null or b.work_id=(f->>'work_id')::uuid)
     and (f->>'request_id' is null or b.request_id=(f->>'request_id')::uuid)
     and (f->>'location_id' is null or b.location_id=(f->>'location_id')::uuid)
     and (f->>'sector' is null or coalesce(loc.sector,w.sector,r.sector)=f->>'sector')
     and (f->>'from' is null or b.date::timestamp at time zone 'America/Sao_Paulo'>=(f->>'from')::timestamptz)
     and (f->>'to' is null or b.date::timestamp at time zone 'America/Sao_Paulo'<(f->>'to')::timestamptz)
     and (f->>'q' is null or concat_ws(' ',h.number,b.subject,b.agency,b.department,b.recipient,b.place,b.city,b.request)
        ilike '%'||(f->>'q')||'%')
   ), chosen as (
    select * from base where case coalesce(f->>'state','all')
     when 'all' then true when 'overdue' then overdue else state=f->>'state' end
   ), page as (
    select * from chosen order by overdue desc,updated_at desc,id
     limit least(100,coalesce((f->>'limit')::int,30)) offset coalesce((f->>'offset')::int,0)
   )
   select jsonb_build_object('total',(select count(*) from chosen),
     'rows',coalesce((select jsonb_agg(page order by overdue desc,updated_at desc,id) from page),'[]'),
     'numbering_scope',(select numbering_scope from infra.contexts where id=c),
     'counts',(select jsonb_build_object('draft',count(*) filter(where state='draft'),
       'review',count(*) filter(where state='review'),'numbering',count(*) filter(where state='numbering'),
       'signature',count(*) filter(where state='signature'),'signed',count(*) filter(where state='signed'),
       'issued',count(*) filter(where state='issued'),'sent',count(*) filter(where state='sent'),
       'answered',count(*) filter(where state='answered'),'closed',count(*) filter(where state='closed'),
       'cancelled',count(*) filter(where state='cancelled'),'overdue',count(*) filter(where overdue),'all',count(*)) from base)));
end $$;

-- A field lead gets only mobilization() through the work projection. Detailed
-- requirements, reviews and findings never leave this safety-only query.
create function infra.safety_read(c uuid,f jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare filter_work uuid:=(f->>'work_id')::uuid; filter_supplier uuid:=(f->>'supplier_id')::uuid;
 on_day date:=coalesce((f->>'date')::date,infra.today());
begin
 perform infra.require(isfinite(on_day),'Selecione o dia da conferência.');
 return (with effective as materialized (
   select * from infra.requirement_status(c,filter_work,on_day)
  ), pairs as (
    select w.id work_id,w.title work,w.place,w.sector,w.due,w.discipline_id,di.label discipline,w.state work_state,
      p.supplier_id,v.name supplier,
      case when count(e.requirement_id)=0 then 'undefined'
       when bool_or(e.blocking) then 'blocked' when p.supplier_id is null then 'no_provider'
       when bool_or(e.status<>'approved') then 'pending'
       when bool_or(e.warning) then 'expiring' else 'reviewed' end status,
      coalesce(bool_or(e.blocking),false) blocking,coalesce(bool_or(e.warning),false) warning
    from infra.works w join infra.disciplines di on di.context_id=c and di.id=w.discipline_id
     left join infra.work_suppliers p on p.context_id=c and p.work_id=w.id
     left join infra.suppliers v on v.context_id=c and v.id=p.supplier_id
     left join effective e on e.work_id=w.id and e.supplier_id is not distinct from p.supplier_id
    where w.context_id=c and (filter_work is null or w.id=filter_work)
     and (filter_supplier is null or p.supplier_id=filter_supplier)
     and (f->>'sector' is null or w.sector=f->>'sector')
     and (f->>'discipline_id' is null or w.discipline_id=(f->>'discipline_id')::uuid)
     and (f->>'q' is null or concat_ws(' ',w.title,w.sector,w.place,v.name) ilike '%'||(f->>'q')||'%')
    group by w.context_id,w.id,di.label,p.supplier_id,v.name
  ), chosen as (
    select * from pairs where coalesce(f->>'state','all')='all' or status=f->>'state'
  ), page as (
    select * from chosen order by blocking desc,warning desc,due,work_id,supplier_id
      limit least(100,coalesce((f->>'limit')::int,30)) offset coalesce((f->>'offset')::int,0)
  ), lines as (
    select e.*,k.label,k.mandatory,k.effect,k.lead_days,k.reviewer,k.person_ref,k.set_id,
     pending.invite_id,pending.expires_at,
     coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'version',s.version,'file_id',s.file_id,
       'valid_from',s.valid_from,'valid_until',s.valid_until,'submitted_by',s.submitted_by,'at',s.at,
       'previous_id',s.previous_id,'state',rv.state,'opinion',rv.opinion,'reviewer_name',person.nome_exibicao,
       'reviewed_at',rv.at) order by s.version desc)
       from infra.submissions s join infra.contexts ctx on ctx.id=c
        left join infra.reviews rv on rv.context_id=c and rv.submission_id=s.id
        left join public.org_members person on person.org_id=ctx.org_id and person.user_id=rv.author
       where s.context_id=c and s.work_id=e.work_id and s.supplier_id=e.supplier_id and s.requirement_id=e.requirement_id),'[]') submissions
    from page p join effective e on p.work_id=e.work_id and p.supplier_id is not distinct from e.supplier_id
    join infra.requirements k on k.context_id=c and k.id=e.requirement_id
    left join lateral(
     select d.invite_id,inv.expires_at from infra.document_requests d
      join infra.invites inv on inv.context_id=c and inv.id=d.invite_id and inv.expires_at>now() and inv.revoked_at is null
      where d.context_id=c and d.work_id=e.work_id and d.supplier_id=e.supplier_id and d.requirement_id=e.requirement_id
       and not exists(select from infra.submissions where context_id=c and invite_id=inv.id)
      order by d.at desc limit 1
    ) pending on true
  ), sets as (
    select b.*,coalesce((select jsonb_agg((to_jsonb(k)-'context_id')||
      jsonb_build_object('supplier',su.name,'work',wk.title) order by k.label,k.id)
      from infra.requirements k
       left join infra.suppliers su on su.context_id=c and su.id=k.supplier_id
       left join infra.works wk on wk.context_id=c and wk.id=k.work_id
      where k.context_id=c and k.set_id=b.id),'[]') lines
    from infra.requirement_sets b
    where b.context_id=c and (f->>'discipline_id' is null or b.discipline_id=(f->>'discipline_id')::uuid)
    order by b.at desc,b.id limit 100 offset greatest(coalesce((f->>'sets_offset')::int,0),0)
  ), findings as (
    select x.*,w.title work,person.display_name owner
     from infra.inspections x join infra.works w on w.context_id=c and w.id=x.work_id
      join public.commission_people person on person.id=x.owner_id
     where x.context_id=c and (filter_work is null or x.work_id=filter_work)
      and (filter_supplier is null or exists(select from infra.work_suppliers where context_id=c and work_id=x.work_id
        and supplier_id=filter_supplier))
      and (f->>'sector' is null or w.sector=f->>'sector')
     order by x.closed_at nulls first,x.due,x.id limit 100 offset greatest(coalesce((f->>'inspections_offset')::int,0),0)
  )
  select jsonb_build_object('total',(select count(*) from chosen),'date',on_day,
    'rows',coalesce((select jsonb_agg(to_jsonb(p)||jsonb_build_object('requirements',
        coalesce((select jsonb_agg(to_jsonb(k)||jsonb_build_object('id',k.requirement_id)
           order by k.blocking desc,k.label,k.requirement_id)
          from lines k where k.work_id=p.work_id and k.supplier_id is not distinct from p.supplier_id),'[]'))
       order by p.blocking desc,p.warning desc,p.due,p.work_id,p.supplier_id) from page p),'[]'),
    'sets',coalesce((select jsonb_agg(to_jsonb(sets)-'context_id' order by at desc,id) from sets),'[]'),
    'reviewers',coalesce((select jsonb_agg(r order by label,id) from infra.reviewer_list(c) r),'[]'),
    'inspections',coalesce((select jsonb_agg(to_jsonb(findings)-'context_id' order by closed_at nulls first,due,id) from findings),'[]')));
end $$;

create function infra.document_command(c uuid,a text,d jsonb) returns jsonb
language plpgsql set search_path='' as $$
begin
 case
 when a in ('template','approve_template') then return infra.template_command(c,a,d);
 when a in ('letter','letter_state','letter_number','issue_letter') then return infra.letter_command(c,a,d);
 when a in ('matrix','publish_matrix') then return infra.matrix_command(c,a,d);
 when a='provider' then return infra.provider_command(c,d);
 when a='invite_submission' then return infra.invite_submission(c,d);
 when a='submission' then return infra.record_submission(c,d);
 when a='review' then return infra.review_document(c,d);
 when a in ('inspection','close_inspection') then return infra.inspection_command(c,a,d);
 else raise exception 'Operação documental indisponível.';end case;
end $$;

create function infra.document_read(c uuid,a text,f jsonb,r text[]) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 if a='safety' then
  perform infra.authorize(c,'safety');
  return infra.safety_read(c,f);
 elsif a='templates' then
  return (select coalesce(jsonb_agg((to_jsonb(t)-'context_id')-
     (case when 'templates'=any(r) then array[]::text[] else array['approval_reason','created_by'] end)
       order by kind,version desc),'[]') from infra.templates t
    where t.context_id=c and (f->>'kind' is null or t.kind=f->>'kind')
      and ('templates'=any(r) or (t.approved_at is not null and case t.kind
        when 'letter' then r && array['office','issue'] when 'loan' then r && array['stock','audit']
        when 'load' then 'technical'=any(r) when 'preventive' then 'technical'=any(r)
        when 'risk' then r && array['central','safety'] else false end)));
 elsif a='providers' then
  perform infra.require(r && array['safety','office'],'Consulta de prestadores restrita.');
  return (with list as (
    select p.*,s.name supplier from infra.provider_refs p join infra.suppliers s on s.context_id=c and s.id=p.supplier_id
    where p.context_id=c and (f->>'supplier_id' is null or p.supplier_id=(f->>'supplier_id')::uuid)
      and (f->>'verified' is null or p.verified=(f->>'verified')::boolean)
      and (f->>'q' is null or concat_ws(' ',s.name,p.source,p.external_id) ilike '%'||(f->>'q')||'%')
   ),page as (
    select * from list order by supplier,id limit least(100,coalesce((f->>'limit')::int,30))
      offset coalesce((f->>'offset')::int,0)
   ) select jsonb_build_object('total',(select count(*) from list),'rows',
      coalesce(jsonb_agg(to_jsonb(page)-'context_id' order by supplier,id),'[]')) from page);
 elsif a in ('letter','letters') then
  perform infra.require(r && array['issue','office'],'Consulta de ofícios restrita.');
  return infra.letter_read(c,a,f);
 end if;
 raise exception 'Consulta documental indisponível.';
end $$;
select infra.seal();

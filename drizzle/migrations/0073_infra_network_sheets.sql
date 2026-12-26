create function infra.a3_reviews(c uuid)
returns table(code text, hydrant text, reviewed boolean, mount jsonb) language sql stable set search_path='' as $$
  -- The commission identifies these thirteen specific dual-use sites. The
  -- hydraulic asset and the electrical asset retain separate source IDs.
  with declared(code,hydrant) as (values
    ('transformer-ref-002','hydrant-01'),('transformer-ref-003','hydrant-03'),('transformer-ref-004','hydrant-02'),
    ('transformer-ref-005','hydrant-04'),('transformer-ref-006','hydrant-05'),('transformer-ref-007','hydrant-06'),
    ('transformer-ref-013','hydrant-07'),('transformer-ref-014','hydrant-08'),('transformer-ref-015','hydrant-09'),
    ('transformer-ref-016','hydrant-10'),('transformer-ref-017','hydrant-11'),('transformer-ref-019','hydrant-12'),
    ('transformer-ref-020','hydrant-13')
  ), links as materialized (
    select obj->>'code' code,obj->'mount' mount from jsonb_array_elements(infra.scene_links(c)) obj
    where obj->'mount' is not null and not (obj->>'stale')::boolean
  )
  select p.code,d.hydrant,coalesce(l.mount->>'mode' in ('pole','ground','facade','reception'),false), l.mount
  from infra.plan(c) p left join declared d using(code) left join links l using(code)
  where p.drawing='A3' and p.kind='transformer'
$$;
--> statement-breakpoint
create function infra.source_catalog(c uuid,f jsonb) returns jsonb language sql stable set search_path='' as $$
  with reviews as materialized (select * from infra.a3_reviews(c)), items as materialized (
    select p.code id,p.code,case when r.hydrant is not null then 'Transformador · '||right(p.code,3)
        when r.reviewed=false then 'Símbolo de caixa d’água · '||right(p.code,3)
        when r.reviewed then 'Transformador conferido · '||right(p.code,3) else p.label end label,
      p.kind,p.network,p.source_version,case when r.code is null then p.original_mode end original_mode,
      p.x,p.z,p.end_x,p.end_z,p.diameter_mm,p.source_node,p.target_node,p.drawing,p.cad_layer,p.lot_ref,
      case when r.reviewed then r.mount->>'pole' end display_support, t.id registered,
      (r.reviewed is false and r.hydrant is null) historical, r.hydrant co_located_hydrant, r.reviewed mount_reviewed
    from infra.plan(c) p left join reviews r using(code) left join infra.network_nodes t
      on t.context_id=c and t.source_id=p.code and t.source_version=p.source_version
    where (f->>'network' is null or p.network=f->>'network') and (f->>'kind' is null or p.kind=f->>'kind')
      and (f->>'source_id' is null or p.code=f->>'source_id')
      and (f->>'source_id' is not null or (r.reviewed is false and r.hydrant is null)=(f->'historical' is not distinct from 'true'::jsonb))
      and (f->>'drawing' is null or p.drawing=f->>'drawing')
      and case f->>'state' when 'registered' then t.id is not null when 'pending' then t.id is null and p.kind<>'pipe' else true end
  ), matches as materialized (
    select * from items i where strpos(translate(lower(concat_ws(' ',i.code,i.label,i.original_mode,i.lot_ref,i.display_support,i.drawing,i.cad_layer,i.source_node,i.target_node,i.diameter_mm,case i.kind when 'reservoir' then 'reservatório' when 'pipe' then 'trecho' end)),
      'áàãâéêíóôõúç','aaaaeeiooouc'),translate(lower(coalesce(f->>'q','')),'áàãâéêíóôõúç','aaaaeeiooouc'))>0
  )
  select jsonb_build_object('total',(select count(*) from matches),'rows',coalesce(jsonb_agg(v order by (v.drawing='A2'),(v.kind in ('transformer','hydrant')) desc,v.code),'[]'::jsonb))
  from (select * from matches order by (drawing='A2'),(kind in ('transformer','hydrant')) desc,code limit least(coalesce((f->>'limit')::int,40),100)
    offset coalesce((f->>'offset')::int,0)) v
$$;
--> statement-breakpoint
revoke all on function infra.a3_reviews(uuid),infra.source_catalog(uuid,jsonb) from public,anon,authenticated,service_role;
--> statement-breakpoint
-- Physical outlines come from the same active project as the atlas, in park XZ.
-- Keep the full 3D scene and all operational and commercial records off the sheet.
create function infra.network_sheet(c uuid, f jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  drawing text := coalesce(f->>'drawing','A0');
  network text := f->>'network';
  sheet jsonb;
  reviews jsonb := '{}'::jsonb;
  historical boolean := f->'historical' is not distinct from 'true'::jsonb;
begin
  perform infra.require(network in ('water','power') and drawing in ('A0','A2')
    and (network='water' or drawing='A0') and (network='power' or not historical),'Confira a rede e a planta.');
  sheet := infra.atlas(c,drawing);
  if network='power' then
    select coalesce(jsonb_object_agg(r.code,jsonb_build_object('reviewed',r.reviewed,'historical',not r.reviewed and r.hydrant is null,'hydrant',r.hydrant,'mount',r.mount)),'{}'::jsonb)
    into reviews from infra.a3_reviews(c) r;
    if f->>'source_id' is not null then
      historical := coalesce(reviews->(f->>'source_id')->>'historical'='true',false);
    end if;
  end if;
  return jsonb_build_object(
    'reference',sheet->'reference','historical',historical,
    'points',coalesce((select jsonb_agg(case when historical then (p-'support')||jsonb_build_object(
        'historical',true,'label','Símbolo de caixa d’água · '||right(p->>'code',3))
        when reviews->(p->>'code')->>'hydrant' is not null then
          (p-'support')||jsonb_build_object('label','Transformador · '||right(p->>'code',3),'co_located_hydrant',reviews->(p->>'code')->>'hydrant')
        when reviews->(p->>'code')->>'reviewed'='true' then
          (p-'support')||jsonb_build_object('label','Transformador conferido · '||right(p->>'code',3))
        else p-'support' end order by n)
      from jsonb_array_elements(sheet->'points') with ordinality as pts(p,n)
      where (p->>'network'='power')=(network='power') and (network='water' or
        coalesce(reviews->(p->>'code')->>'historical'='true',false)=historical)),'[]'::jsonb),
    'routes',case when network='water' then sheet->'routes' else '[]'::jsonb end,
    'mounts',coalesce((select jsonb_agg(jsonb_build_object('code',code,'mount',r->'mount') order by code)
      from jsonb_each(reviews) as rs(code,r) where r->>'reviewed'='true' and not historical),'[]'::jsonb),
    -- One active parcel ring for the referenced two-pole photographic assembly.
    -- Its envelope check uses the same module as the 3D scene.
    'photo_parcel',case when network='power' and not historical then (
      select g.geometry->'coordinates'->0 from infra.contexts x
      join public.map_projects m on m.id=x.project_id and m.org_id=x.org_id and not m.is_archived
      join public.map_entities e on e.project_id=m.id and not e.is_archived and e.public_identifier='Q-R-34'
      join public.map_entity_geometries g on g.entity_id=e.id and g.project_id=m.id and g.is_current
      where x.id=c and m.coordinate_system='LOCAL_NORMALIZED' and m.reference_revision=sheet->>'reference') end,
    'frame',coalesce((select jsonb_agg(jsonb_build_object('type',e.classification,'rings',g.geometry->'coordinates')
      order by case e.classification when 'ROAD' then 2 when 'PEDESTRIAN_PATH' then 2 when 'QUADRA' then 0 else 1 end,e.id)
      from infra.contexts x
      join public.map_projects m on m.id=x.project_id and m.org_id=x.org_id and not m.is_archived
      join public.map_entities e on e.project_id=m.id and not e.is_archived
      join public.map_entity_geometries g on g.entity_id=e.id and g.project_id=m.id and g.is_current
      where x.id=c and m.coordinate_system='LOCAL_NORMALIZED' and m.reference_revision=sheet->>'reference'
        and e.classification in ('QUADRA','ROAD','PEDESTRIAN_PATH','PAVILION','BUILDING','RESTAURANT','GATE')
        and jsonb_typeof(g.geometry->'coordinates')='array'),'[]'::jsonb));
end $$;
--> statement-breakpoint
revoke all on function infra.network_sheet(uuid,jsonb) from public,anon,authenticated,service_role;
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
 when a='networks' and f->>'source'='plan' then
   perform infra.require(exists(select from infra.plan(c)), 'Planta de redes indisponível para a revisão atual.');
   result:=infra.source_catalog(c,f);
 when a='network_sheet' then result:=infra.network_sheet(c,f);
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
 -- A technical record and its source drawer use the same scope and provenance.
 if a='networks' and f->>'id' is not null and result#>>'{source,drawing}'='A3' and result#>>'{source,kind}'='transformer' then
   result:=jsonb_set(result,'{source}',infra.source_catalog(c,jsonb_build_object('source_id',result#>>'{source,code}'))#>'{rows,0}');
 end if;
 -- Mount reviews are append-only. Dispatches and other service changes do
 -- not invalidate the much larger electrical and hydraulic drawings.
 if a='revision' then
   return jsonb_build_object('server_at',statement_timestamp(),'revision',rev,'data',result,
     'mount_revision',(select count(*) from infra.mounts m where m.context_id=c));
 end if;
 return jsonb_build_object('server_at',statement_timestamp(),'revision',rev,'data',result);
end $$;

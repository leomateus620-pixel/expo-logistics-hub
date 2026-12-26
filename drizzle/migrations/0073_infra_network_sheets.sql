-- Physical outlines come from the same active project as the atlas, in park XZ.
-- Keep the full 3D scene and all operational and commercial records off the sheet.
create function infra.network_sheet(c uuid, f jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  drawing text := coalesce(f->>'drawing','A0');
  network text := f->>'network';
  sheet jsonb;
begin
  perform infra.require(network in ('water','power') and drawing in ('A0','A2')
    and (network='water' or drawing='A0'),'Confira a rede e a planta.');
  sheet := infra.atlas(c,drawing);
  return jsonb_build_object(
    'reference',sheet->'reference',
    'points',coalesce((select jsonb_agg(p order by n) from jsonb_array_elements(sheet->'points')
      with ordinality as pts(p,n) where (p->>'network'='power')=(network='power')),'[]'::jsonb),
    'routes',case when network='water' then sheet->'routes' else '[]'::jsonb end,
    'mounts',case when network='power' then coalesce((select jsonb_agg(jsonb_build_object(
        'code',v->'code','mount',v->'mount') order by v->>'code') from jsonb_array_elements(infra.scene_links(c)) v
        where v->'mount' is not null and not (v->>'stale')::boolean),'[]'::jsonb) else '[]'::jsonb end,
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
 return jsonb_build_object('server_at',statement_timestamp(),'revision',rev,'data',result);
end $$;

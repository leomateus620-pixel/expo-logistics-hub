-- Native XZ coordinates. No assumption of a geographic SRID or metric distance.
-- GiST uses the built-in PostgreSQL box class, also on hosts without PostGIS.
-- A section can only refer to the same work and edition as its geometry.
alter table infra.paint_sections add unique(context_id,work_id,id);
create table infra.map_features(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),label text not null,sector text not null,
 layer text not null check(layer in ('works','requests','power','water','hydrants','resources','alerts','food','teams')),
 request_id uuid,location_id uuid,work_id uuid,section_id uuid,node_id uuid,asset_id uuid,
 foreign key(context_id,work_id,section_id) references infra.paint_sections(context_id,work_id,id),
 check(section_id is null or work_id is not null),check(work_id is null or layer='works'),
 check(request_id is null or layer in ('requests','alerts','teams')),
 version int not null default 1,archived_at timestamptz,created_by uuid not null default auth.uid(),created_at timestamptz not null default now(),
 primary key(context_id,id),foreign key(context_id,work_id) references infra.works,foreign key(context_id,request_id) references infra.requests,
 foreign key(context_id,location_id) references infra.locations,
 check(num_nonnulls(request_id,work_id,node_id,asset_id)<=1)
);
create index infra_map_work on infra.map_features(context_id,work_id) where archived_at is null;
create index infra_map_ticket on infra.map_features(context_id,request_id) where archived_at is null;
create index infra_map_layer on infra.map_features(context_id,layer,sector);
create table infra.geometry_versions(
 context_id uuid not null,feature_id uuid not null,version int not null,shape text not null check(shape in ('point','line','area')),
 bounds box not null, base_revision text not null,calibration int,source text not null,accuracy text not null check(accuracy in ('visual','field','survey')),
 entity_id uuid,lot_id uuid,geometry_version int,interior_id uuid,floor_label text,transform numeric(18,9)[] not null,
 disposition text not null check(disposition in ('planned','done','deferred','removed','reused')),
 reason text,author uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,feature_id,version),foreign key(context_id,feature_id) references infra.map_features
);
create index infra_shape_box on infra.geometry_versions using gist(bounds);
create table infra.map_vertices(
 context_id uuid not null,feature_id uuid not null,version int not null,ordinal int not null,
 x numeric(14,7) not null,z numeric(14,7) not null,
 primary key(context_id,feature_id,version,ordinal),foreign key(context_id,feature_id,version) references infra.geometry_versions
);
create function infra.base_revision(c uuid) returns text language sql stable set search_path='' as $$
 select concat_ws('/',p.reference_revision,p.active_version,
    coalesce((select concat(k.version,':',k.status) from public.map_calibrations k where k.project_id=p.id order by created_at desc limit 1),'none'),
    (select md5(string_agg(concat(e.id,g.id,g.version,coalesce(l.id::text,'')),',' order by e.id,l.id))
      from public.map_entities e left join public.map_entity_geometries g on g.entity_id=e.id and g.project_id=e.project_id and g.is_current
      left join public.commercial_lots l on l.entity_id=e.id and l.project_id=e.project_id and l.archived_at is null
      where e.project_id=p.id and not e.is_archived))
 from infra.contexts x join public.map_projects p on p.id=x.project_id and p.org_id=x.org_id
 where x.id=c and p.coordinate_system='LOCAL_NORMALIZED' and not p.is_archived
$$;
-- Explicit allow-list of architectural and cartographic fields, including
-- interior cuts and the projected footprint of each pavilion module.
create function infra.physical_metadata(m jsonb) returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(m) where key=any(array[
 'areaCode','block','cluster','nameConfirmed','canonicalRoadIdentifier','suppressTerritorialLabel','commercialBlock','documentedWidthMeters','entityType','explicitNotRoad','explicitNotWater',
 'gastronomyMarkerPosition','geometryBoundsSource','geometryKind','geometryRevision','group','hydroIdentifiers',
 'instance','internalCorridors','internalOfficialPlan','internalPlanRuns','internalSupportSpaces','internalWallAccesses',
 'isSeparator','labelAnchor','labelPriority','labelSourcePoint','layoutRevision','legendCode','lotNumber','mapUnitsPerMeter',
 'metricReference','modularAreaM2','moduleCount','moduleNumber','moduleType','normalizedFootprint',
 'normalizedFootprintPolygon','normalizedLabelAnchor','officialAreaSqm','orientation','parentPublicIdentifier',
 'pavilionModuleKey','pavilionNumber','pavilionPublicIdentifier','planCoordinateTransform','projectionAlignment','projectionFit',
 'projectionFrame','referenceYear','relatedGateIdentifier','relatedStreets','renderMode','renderParts','segmentCode',
 'segmentId','segmentName','sequenceOrientation','sortOrder','sourceCoordinateFrame','sourcePdfPolygon','sourceRevision',
 'structureModel','surfaceRevision','tankCount','technicalCalibrationVersion','technicalIdentifier','totalAreaM2',
 'type','usage','areaM2','areaAssignment','cartographicAreaOnly','officialMeasurements','sourceReference',
 'reconstructionRevision','architecturalOrigin','architecturalFront','overlaysLotsWithoutRemovingThem','hostLot',
 'reconstructionAnchors','ruralReconstructionRevision','arenaReconstructionRevision','cartographicConfidence','aliases'])
$$;

create function infra.park_context(c uuid) returns jsonb language plpgsql stable set search_path='' as $$
declare p public.map_projects;base text:=infra.base_revision(c);
begin
 select mp.* into strict p from infra.contexts x join public.map_projects mp on mp.id=x.project_id and mp.org_id=x.org_id where x.id=c and not mp.is_archived;
 perform infra.require(base is not null,'A planta exige nova conferência do sistema de coordenadas.');
 return jsonb_build_object('project',p.id,'width',p.reference_width,'height',p.reference_height,'revision',base,'reference',p.reference_revision,'version',p.active_version,
 'calibration',(select jsonb_build_object('id',k.id,'projectId',p.id,'status',k.status,'version',k.version,'mapUnitsPerMeter',k.map_units_per_meter,
   'pointA',k.point_a,'pointB',k.point_b,'knownDistanceMeters',k.known_distance_meters,'imageOffsetX',k.image_offset_x,'imageOffsetY',k.image_offset_y,
   'imageScaleX',k.image_scale_x,'imageScaleY',k.image_scale_y,'imageRotationDegrees',k.image_rotation_degrees,
   'referenceImagePath',null,'opacity',0,'isLocked',true) from public.map_calibrations k where k.project_id=p.id order by k.created_at desc limit 1),
 'entities',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'projectId',p.id,'layerId',e.layer_id,'parentEntityId',e.parent_entity_id,'publicIdentifier',e.public_identifier,
    'name',e.name,'description',null,'classification',e.classification,'verificationStatus',e.verification_status,'isArchived',false,
    'segmentId',ms.slug,'segmentSource',case when ms.slug is not null then 'database' end,'isSellable',e.classification='SELLABLE_LOT' and e.is_sellable,'metadata',infra.physical_metadata(e.metadata),
    'geometry',jsonb_build_object('id',g.id,'type','Polygon','coordinates',coalesce(g.geometry->'coordinates','[]'),
     'elevation',coalesce(g.elevation,0),'extrusionHeight',coalesce(g.extrusion_height,0),'rotation',coalesce(g.rotation,0),
     'geometryVersion',coalesce(g.version,0),'calibrationVersion',g.calibration_version)
   ) order by e.id),'[]') from public.map_entities e
   left join public.map_entity_geometries g on g.project_id=p.id and g.entity_id=e.id and g.is_current
   left join public.map_segments ms on ms.project_id=p.id and ms.id=e.segment_id and ms.is_active
   where e.project_id=p.id and not e.is_archived and (g.id is not null or e.classification='FOOD_POINT')),
 'lots',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'entityId',l.entity_id,'publicIdentifier',l.public_identifier,'block',l.block,
   'lotNumber',l.lot_number,'displayName',l.display_name,'officialAreaSqm',l.official_area_sqm,'frontageMeters',l.frontage_meters,
   'isCovered',l.is_covered,'depthMeters',l.depth_meters,'commercialUnit',l.commercial_unit) order by l.id),'[]')
   from public.commercial_lots l join public.map_entities e on e.id=l.entity_id and e.project_id=p.id and not e.is_archived
   where l.project_id=p.id and l.archived_at is null));
end $$;

create function infra.valid_path(kind text,points jsonb) returns box language plpgsql immutable set search_path='' as $$
declare n int:=jsonb_array_length(points);acc box;pt jsonb;coords point[]:='{}';v point;edge1 lseg;edge2 lseg;
 i int;j int;last_edge int;area numeric:=0;
begin
 perform infra.require(n<=300 and case kind when 'point' then n=1 when 'line' then n>=2 when 'area' then n>=3 else false end,'Revise os vértices do traçado.');
 for pt in select value from jsonb_array_elements(points) loop
  perform infra.require(jsonb_array_length(pt)=2 and jsonb_typeof(pt->0)='number' and jsonb_typeof(pt->1)='number'
   and abs((pt->>0)::numeric)<=500 and abs((pt->>1)::numeric)<=500,'Use coordenadas do plano local XZ.');
  v:=point(round((pt->>0)::numeric,7),round((pt->>1)::numeric,7));
  perform infra.require(not(v ~= any(coords)),'Há vértices repetidos. A área fecha automaticamente.');
  coords:=array_append(coords,v);
  acc:=case when acc is null then box(v,v) else box(point(least((acc[1])[0],v[0]),least((acc[1])[1],v[1])),point(greatest((acc[0])[0],v[0]),greatest((acc[0])[1],v[1]))) end;
 end loop;
 if kind='area' then
  coords:=array_append(coords,coords[1]);
  last_edge:=n;
  for i in 1..last_edge loop
   area:=area+(coords[i])[0]*(coords[i+1])[1]-(coords[i])[1]*(coords[i+1])[0];
   edge1:=lseg(coords[i],coords[i+1]);
   for j in i+2..last_edge loop
    if i=1 and j=n then continue; end if;
    edge2:=lseg(coords[j],coords[j+1]);
    perform infra.require(not(edge1 ?# edge2 or coords[j] <@ edge1 or coords[i] <@ edge2),'O contorno cruza a si mesmo.');
   end loop;
  end loop;
  perform infra.require(abs(area)>0.0000001,'O contorno não forma uma área.');
 end if;
 return acc;
end $$;

create function infra.geometry_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare old infra.map_features;prev infra.geometry_versions;fid uuid:=(d->>'id')::uuid;
 x infra.contexts;base text:=infra.base_revision(c);geom_ver int;cal int;
 ent uuid:=(d->>'entity_id')::uuid;lot uuid:=(d->>'lot_id')::uuid;inside uuid:=(d->>'interior_id')::uuid;
 bounds box;v int;path jsonb:=d->'path';kind text:=d->>'shape';layer_key text:=d->>'layer';why text:=d->>'reason';trans numeric[];
begin
 select * into strict x from infra.contexts where id=c;
 if fid is not null then
  select * into strict old from infra.map_features where context_id=c and id=fid and archived_at is null for update;
  perform infra.version(old.version,d);
  select * into strict prev from infra.geometry_versions where context_id=c and feature_id=fid and version=old.version;
  layer_key:=old.layer;
  why:=infra.required(d,'reason',500);
 end if;
 if layer_key in ('power','water','hydrants','alerts') then perform infra.authorize(c,'technical');
 elsif layer_key in ('works','resources') then perform infra.authorize(c,'coord');
 else perform infra.authorize(c,'central');end if;
 if a='archive_feature' then
  update infra.map_features set archived_at=now() where context_id=c and id=fid and archived_at is null;
  perform infra.require(found,'Marcação indisponível.');
  return jsonb_build_object('id',fid,'state','archived');
 end if;
 if d->>'base_revision' is distinct from base or base is null or
   (prev.base_revision is not null and prev.base_revision<>base and a<>'reassociate') then
  raise exception using errcode='PT409',message='A referência mudou. Confira a planta e reassocie a marcação.';
 end if;
 if a='reassociate' then
  perform infra.require((d->>'confirmed')::boolean and old.id is not null,'Confira o vínculo e as posições na nova revisão.');
  if prev.lot_id is not null and prev.lot_id is distinct from lot then
   perform infra.require(exists(select from public.map_lot_lineage where source_lot_id=prev.lot_id and target_lot_id=lot)
    or ((d->>'manual_review')::boolean and 'technical'=any(infra.authorize(c))),'Reassociação fora da linhagem requer revisão técnica.');
  end if;
 elsif prev.feature_id is not null then
  ent:=prev.entity_id;lot:=prev.lot_id;inside:=prev.interior_id;
 end if;
 if lot is not null then
  select entity_id into strict ent from public.commercial_lots where id=lot and project_id=x.project_id and archived_at is null;
 end if;
 if ent is not null then
  select g.version into geom_ver from public.map_entities e left join public.map_entity_geometries g
   on g.entity_id=e.id and g.project_id=e.project_id and g.is_current where e.id=ent and e.project_id=x.project_id and not e.is_archived;
  perform infra.require(found,'A entidade de referência não está ativa neste parque.');
 end if;
 if inside is not null then
  perform infra.require(exists(select from public.map_entities where project_id=x.project_id and id=inside and not is_archived),'Confira a estrutura de origem.');
 end if;
 if d->>'accuracy'='survey' then
  perform infra.authorize(c,'technical');
  perform infra.require((d->>'confirmed')::boolean,'Confirme o levantamento e sua transformação.');
 end if;
 select k.version into cal from public.map_calibrations k where k.project_id=x.project_id order by created_at desc limit 1;
 bounds:=infra.valid_path(kind,path);
 perform infra.require(bounds <@ box(point(-xw,-xh),point(xw,xh)),'Confira os limites da planta.') from
 (select coalesce(reference_width,120) xw,coalesce(reference_height,100) xh from public.map_projects where id=x.project_id) sizes;
 if d->'transform' is not null then
  trans:=array(select value::numeric from jsonb_array_elements_text(d->'transform'));
  perform infra.require(array_length(trans,1)=6 and abs(trans[1]*trans[4]-trans[2]*trans[3])>0.000000001,'Transformação inválida.');
 else trans:=array[1,0,0,1,0,0];end if;
 if fid is null then
  insert into infra.map_features(context_id,label,sector,layer,request_id,location_id,work_id,section_id,node_id,asset_id)
  values(c,infra.required(d,'label'),infra.required(d,'sector'),layer_key,(d->>'request_id')::uuid,(d->>'location_id')::uuid,
   (d->>'work_id')::uuid,(d->>'section_id')::uuid,(d->>'node_id')::uuid,(d->>'asset_id')::uuid) returning id,version into fid,v;
 else
  update infra.map_features set version=version+1,label=coalesce(nullif(btrim(d->>'label'),''),label),sector=coalesce(nullif(btrim(d->>'sector'),''),sector)
   where context_id=c and id=fid returning version into v;
 end if;
 insert into infra.geometry_versions(context_id,feature_id,version,shape,bounds,base_revision,calibration,source,accuracy,entity_id,lot_id,
  geometry_version,interior_id,floor_label,transform,disposition,reason)
 values(c,fid,v,kind,bounds,base,cal,infra.required(d,'source'),d->>'accuracy',ent,lot,geom_ver,inside,d->>'floor_label',trans,
  coalesce(d->>'disposition','planned'),why);
 insert into infra.map_vertices(context_id,feature_id,version,ordinal,x,z)
 select c,fid,v,ordinality,(value->>0)::numeric,(value->>1)::numeric from jsonb_array_elements(path) with ordinality;
 return jsonb_build_object('id',fid,'version',v);
end $$;

create function infra.feature_path(g infra.geometry_versions) returns jsonb language sql stable set search_path='' as $$
 select jsonb_agg(jsonb_build_array(p.x,p.z) order by p.ordinal) from infra.map_vertices p
 where p.context_id=g.context_id and p.feature_id=g.feature_id and p.version=g.version
$$;
create function infra.markings(c uuid,f jsonb,r text[]) returns jsonb language sql stable set search_path='' as $$
 with rev as materialized (select infra.base_revision(c) value),allowed as materialized
  (select q.id from infra.request_list(c,'{}',r) q where infra.field_only(r))
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',m.id,'label',m.label,'sector',m.sector,'layer',m.layer,'version',g.version,'shape',g.shape,'path',infra.feature_path(g),
   'work_id',m.work_id,'section_id',m.section_id,'request_id',m.request_id,'node_id',m.node_id,'asset_id',m.asset_id,'location_id',m.location_id,
   'entity_id',g.entity_id,'lot_id',g.lot_id,'interior_id',g.interior_id,'floor_label',g.floor_label,'source',g.source,
   'accuracy',g.accuracy,'outdated',g.base_revision is distinct from rev.value,'disposition',g.disposition,'at',g.at)
   order by g.at desc),'[]')
 from infra.map_features m join infra.geometry_versions g on g.context_id=c and g.feature_id=m.id and g.version=m.version cross join rev
 where m.context_id=c and m.archived_at is null
 and (m.request_id is null or not infra.field_only(r) or m.request_id in (select id from allowed))
 and ((m.work_id is not null and m.work_id in (
    select t.id from infra.work_list(c,(f-'state'-'id')||jsonb_build_object('state',f->>'work_state')) t))
  or (m.work_id is null and (f->>'sector' is null or f->>'sector'=m.sector)
    and (f->>'from' is null or g.at>=(f->>'from')::timestamptz)
    and (f->>'to' is null or g.at<(f->>'to')::timestamptz)))
$$;
-- The geometry projection is immutable per park revision. Server-side
-- authorisation precedes it; the overlay's revision owns subsequent edits.
create function infra.atlas(c uuid,reference text) returns jsonb language sql stable set search_path='' as $$
 with sheet as materialized (
  select p.* from infra.plan(c) p
  where case reference when 'A2' then p.drawing='A2'
    when 'A0' then p.drawing in ('A0','A3') else false end
 ), lines as (
  select s.code,jsonb_build_array(jsonb_build_array(p.x,p.z))||
      jsonb_agg(jsonb_build_array(s.end_x,s.end_z) order by s.ordinal) path
  from sheet p join infra.plan_segments s using(project_id,base_reference,code)
  group by s.code,p.x,p.z
 )
 select jsonb_build_object('reference',max(p.base_reference),'points',coalesce(
  jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'code',p.code,'kind',p.kind,'network',p.network,'label',p.label,'lot',p.lot_ref,'drawing',p.drawing,
   'support',p.display_support,'xz',jsonb_build_array(p.x,p.z),
   'uv',case when p.network='power' then jsonb_build_array(p.plan_u,p.plan_v) end))
    order by p.code) filter(where p.kind<>'pipe'),'[]'),'routes',coalesce(
  jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'code',p.code,'network',p.network,'label',p.label,'mm',p.diameter_mm,'drawing',p.drawing,
   'path',coalesce(l.path,jsonb_build_array(jsonb_build_array(p.x,p.z),jsonb_build_array(p.end_x,p.end_z)))))
    order by p.code) filter(where p.kind='pipe'),'[]'))
 from sheet p left join lines l on l.code=p.code
$$;
create function infra.scene_links(c uuid) returns jsonb language sql stable set search_path='' as $$
 with revision as materialized (select infra.base_revision(c) ref),
 latest as (
  select distinct on (m.node_id) m.* from infra.mounts m where m.context_id=c
  order by m.node_id,m.version desc
 )
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
  'node',n.id,'code',n.source_id,'label',n.label,'sector',n.sector,
  'stale',m.id is not null and m.base_revision is distinct from revision.ref,
  'mount',case when m.base_revision=revision.ref then jsonb_build_object(
   'mode',m.mode,'pole',p.source_id,'height',m.height_m,'offset',m.offset_m,'rotation',m.orientation_deg,
   'position',case when m.field_x is not null then jsonb_build_array(m.field_x,m.field_z) end) end))
  order by n.source_id),'[]')
 from infra.network_nodes n cross join revision left join latest m on m.node_id=n.id
 left join infra.network_nodes p on p.context_id=c and p.id=m.pole_id
 where n.context_id=c and n.source_id is not null
$$;
create function infra.scene_items(c uuid,f jsonb,r text[]) returns jsonb language sql stable set search_path='' as $$
 with sites as materialized (select * from infra.food_sites(c)), places as materialized (
  select l.*,l.reference_version is distinct from p.reference_revision stale
  from infra.locations l join infra.contexts x on x.id=c join public.map_projects p on p.id=x.project_id
  where l.context_id=c and (f->>'sector' is null or l.sector=f->>'sector')
 ), marks as (
 select jsonb_build_object('id',g.id,'lot_id',g.id,'label',concat_ws(' · ',g.code,nullif(g.label,g.code)),
    'layer','food','sector',coalesce(l.sector,g.structure_name,g.physical_reference,''),'location_id',g.location_id,
    'path',case when g.position_xz is not null then jsonb_build_array(g.position_xz) end,
    'hint',case g.anchor when 'structure' then 'Âncora compartilhada da estrutura' when 'unlocated' then 'Localização a conferir' else 'Marcador individual' end) obj
  from sites g left join places l on l.id=g.location_id where f->>'sector' is null or l.id is not null or g.structure_name=f->>'sector'
 union all
 select jsonb_build_object('id',l.id,'location_id',l.id,'entity_id',l.entity_id,'lot_id',l.lot_id,
    'label',l.code||' · '||l.label,'layer','power','sector',l.sector,'outdated',l.stale)
  from places l where not exists(select from sites s where s.location_id=l.id)
   and exists(select from infra.service_points p where p.context_id=c and p.location_id=l.id)
 union all
 select jsonb_build_object('id',a.id,'asset_id',a.id,'location_id',l.id,'entity_id',l.entity_id,'lot_id',l.lot_id,
    'label',concat_ws(' · ',a.code,a.meter_type,a.serial),'layer','resources','sector',l.sector,'outdated',l.stale)
  from infra.assets a join places l on l.id=a.location_id where a.context_id=c and a.current_edition
   and r && array['stock','coord','technical','audit'] and not exists(
   select from infra.map_features m where m.context_id=c and m.asset_id=a.id and m.archived_at is null)
 )
 select coalesce(jsonb_agg(obj order by obj->>'id'),'[]') from marks
$$;

create function infra.park_read(c uuid,a text,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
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
   select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'work_id',w.id,'label',w.title,'sector',w.sector,
    'entity_id',w.entity_id,'location_id',w.location_id,'lot_id',l.lot_id,'state',w.state,'layer','works','progress',w.progress,
    'critical',w.critical,'place',w.place,'discipline',w.discipline,'due',w.due,'at',w.updated_at,'outdated',
    case when w.entity_id is null then false else e.id is null or (l.id is not null and l.reference_version is distinct from mp.reference_revision) end)
    order by w.critical desc,w.due,w.title,w.id),'[]')
   from infra.work_list(c,(f-'state'-'id')||jsonb_build_object('state',f->>'work_state')) w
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
select infra.seal();

alter table infra.map_features
 add foreign key(context_id,node_id) references infra.network_nodes,
 add foreign key(context_id,asset_id) references infra.assets;
alter table infra.network_edges add foreign key(context_id,feature_id,geometry_version) references infra.geometry_versions;
alter table infra.files add foreign key(context_id,node_id) references infra.network_nodes,
 add foreign key(context_id,entry_id) references infra.power_entries,
 add foreign key(context_id,declaration_id) references infra.load_declarations,
 add foreign key(context_id,test_id) references infra.hydraulic_tests,
 add foreign key(context_id,license_id) references infra.licenses,
 add foreign key(context_id,point_id) references infra.service_points,
 add foreign key(context_id,reading_id) references infra.park_readings,
 add foreign key(context_id,assignment_id) references infra.meter_assignments,
 add foreign key(context_id,section_id) references infra.paint_sections;

-- The broad phase uses indexed XZ boxes. Narrow-phase clipping works with
-- decimal coordinates, preserves voids and separates a tangency from a miss.
-- An issue notice only contains the portions inside the reviewed cadastral
-- polygon. The original entire line is never serialized into the document.
create function infra.xz_inside(rings jsonb,x numeric,z numeric) returns boolean language plpgsql immutable set search_path='' as $$
declare ring jsonb;p jsonb;q jsonb;ax numeric;az numeric;bx numeric;bz numeric;
 within_ring boolean;outer_ring boolean:=true;
begin
 for ring in select value from jsonb_array_elements(rings) loop
  p:=ring->-1;ax:=(p->>0)::numeric;az:=(p->>1)::numeric;within_ring:=false;
  for q in select value from jsonb_array_elements(ring) loop
   bx:=(q->>0)::numeric;bz:=(q->>1)::numeric;
   if (x-ax)*(bz-az)=(z-az)*(bx-ax) and x between least(ax,bx) and greatest(ax,bx) and z between least(az,bz) and greatest(az,bz)
    then return true; end if;
   if ((az>z)<>(bz>z)) and x<(bx-ax)*(z-az)/(bz-az)+ax then within_ring:=not within_ring;end if;
   ax:=bx;az:=bz;
  end loop;
  if within_ring<>outer_ring then return false;end if;
  outer_ring:=false;
 end loop;
 return not outer_ring;
end $$;

create function infra.xz_clip(rings jsonb,ax numeric,az numeric,bx numeric,bz numeric,margin numeric default null)
returns jsonb language plpgsql immutable set search_path='' as $$
declare ring jsonb;prev jsonb;p jsonb;cx numeric;cz numeric;dx numeric;dz numeric;
 vx numeric:=bx-ax;vz numeric:=bz-az;wx numeric;wz numeric;det numeric;u numeric;t numeric;l numeric;j numeric;
 cuts numeric[]:=array[0,1];edges jsonb:='[]';touched jsonb:='[]';nearby boolean:=false;
begin
 for ring in select value from jsonb_array_elements(rings) loop
  prev:=ring->-1;cx:=(prev->>0)::numeric;cz:=(prev->>1)::numeric;
  for p in select value from jsonb_array_elements(ring) loop
   dx:=(p->>0)::numeric;dz:=(p->>1)::numeric;wx:=dx-cx;wz:=dz-cz;
   det:=vx*wz-vz*wx;
   if det<>0 then
    t:=((cx-ax)*wz-(cz-az)*wx)/det;
    u:=((cx-ax)*vz-(cz-az)*vx)/det;
    if t between 0 and 1 and u between 0 and 1 then
     cuts:=array_append(cuts,t);
     touched:=touched||jsonb_build_array(jsonb_build_array(jsonb_build_array(ax+t*vx,az+t*vz)));
    end if;
   elsif (cx-ax)*vz=(cz-az)*vx and (vx<>0 or vz<>0) then
    t:=case when vx<>0 then (cx-ax)/vx else (cz-az)/vz end;
    u:=case when vx<>0 then (dx-ax)/vx else (dz-az)/vz end;
    if greatest(t,u)>=0 and least(t,u)<=1 then
     cuts:=array_append(cuts,least(1,greatest(t,u)));
     t:=greatest(0,least(t,u));
     cuts:=array_append(cuts,t);
     touched:=touched||jsonb_build_array(jsonb_build_array(jsonb_build_array(ax+t*vx,az+t*vz)));

    end if;
   end if;
   if margin>0 and not nearby then
    nearby:=case when vx=0 and vz=0 then (point(ax,az) <-> lseg(point(cx,cz),point(dx,dz)))<=margin
     else (lseg(point(ax,az),point(bx,bz)) <-> lseg(point(cx,cz),point(dx,dz)))<=margin end;
   end if;
   cx:=dx;cz:=dz;
  end loop;
 end loop;
 if vx=0 and vz=0 then
  if infra.xz_inside(rings,ax,az) then edges:=jsonb_build_array(jsonb_build_array(jsonb_build_array(ax,az))); end if;
 else
  for j in select distinct k from unnest(cuts) k order by k loop
   if l is not null and j>l and infra.xz_inside(rings,ax+((l+j)/2)*vx,az+((l+j)/2)*vz) then
    edges:=edges||jsonb_build_array(jsonb_build_array(jsonb_build_array(ax+l*vx,az+l*vz),jsonb_build_array(ax+j*vx,az+j*vz)));
   end if;
   l:=j;
  end loop;
 end if;
 if edges='[]' then edges:=touched;end if;
 return jsonb_build_object('boundary',touched<>'[]','relation',case when edges<>'[]' then 'crossing' when nearby then 'near' else 'clear' end,'parts',edges);
end $$;
-- Normalize rings for validation, rejecting untrusted or self-intersecting
-- shapes. Reversing the winding leaves the even/odd result unchanged.
create function infra.lot_shapes(geo jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare raw jsonb;poly jsonb;ring jsonb;other jsonb;v jsonb;prev jsonb;outlines jsonb:='[]';rings jsonb;
begin
 raw:=case coalesce(geo->>'type','Polygon') when 'MultiPolygon' then geo->'coordinates'
  when 'Polygon' then jsonb_build_array(geo->'coordinates') end;
 perform infra.require(jsonb_array_length(raw) between 1 and 30,'Geometria sem cobertura.');
 for poly in select value from jsonb_array_elements(raw) loop
  rings:='[]';
  perform infra.require(jsonb_array_length(poly) between 1 and 50,'Confira os anéis da planta.');
  for ring in select value from jsonb_array_elements(poly) loop
   if ring->0=ring->-1 then ring:=ring - (jsonb_array_length(ring)-1); end if;
   perform infra.valid_path('area',ring);
   if rings<>'[]' then
    prev:=ring->-1;
    perform infra.require(infra.xz_inside(rings,(prev->>0)::numeric,(prev->>1)::numeric),'Vazio fora da área.');
    for other in select value from jsonb_array_elements(rings) loop
     perform infra.require(not infra.xz_inside(jsonb_build_array(ring),(other->0->>0)::numeric,(other->0->>1)::numeric),
      'Vazios sobrepostos.');
     for v in select value from jsonb_array_elements(ring) loop
      perform infra.require(not (infra.xz_clip(jsonb_build_array(other),(prev->>0)::numeric,(prev->>1)::numeric,(v->>0)::numeric,
       (v->>1)::numeric)->>'boundary')::boolean,'Anéis sobrepostos.');
      prev:=v;
     end loop;
    end loop;
   end if;
   rings:=rings||jsonb_build_array(ring);
  end loop;
  outlines:=outlines||jsonb_build_array(rings);
 end loop;
 return outlines;
exception when data_exception or raise_exception then return null;
end $$;
select infra.seal();

create table infra.interferences(
 context_id uuid not null references infra.contexts,id uuid default gen_random_uuid(),lot_id uuid not null,lot_code text not null,
 signature bytea not null,reference text not null,geom_version int,occupancy_key text,operator_id uuid,survey_id uuid,margin_m numeric(9,3),
 result text not null check(result in ('crossing','near','unknown','clear')),snapshot jsonb not null,
 actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),unique(context_id,lot_id,signature),foreign key(context_id,survey_id) references infra.surveys,
 check((survey_id is null)=(margin_m is null)),check(margin_m>0 and margin_m<'Infinity')
);
create table infra.lot_notices(
 context_id uuid not null,id uuid default gen_random_uuid(),risk_id uuid not null,template_id uuid not null,
 recipient text not null,contact text not null,
 state text not null check(state in ('reviewed','manual','failed','received','acknowledged')),
 instruction text not null,reviewed_by uuid not null default auth.uid(),reviewed_at timestamptz not null default now(),version int not null default 1,
 primary key(context_id,id),unique(context_id,risk_id),foreign key(context_id,risk_id) references infra.interferences,
 foreign key(context_id,template_id) references infra.templates
);
create table infra.notice_events(
 context_id uuid not null,id uuid default gen_random_uuid(),notice_id uuid not null,
 action text not null,evidence text not null,actor uuid not null default auth.uid(),at timestamptz not null default clock_timestamp(),
 primary key(context_id,id),foreign key(context_id,notice_id) references infra.lot_notices
);
alter table infra.files add foreign key(context_id,notice_id) references infra.lot_notices;
create index infra_review_history on infra.notice_events(context_id,notice_id,at desc);
create index infra_risk_lot on infra.interferences(context_id,lot_id,at desc);
-- No distance is computed from glyph size, pixel width or a presentation
-- anchor. Only a reviewed, current survey can authorize a physical margin.
create function infra.risk_data(c uuid,lot uuid,survey uuid,margin_m numeric)
returns jsonb language plpgsql stable set search_path='' as $$
declare ref text:=infra.base_revision(c); candidate record; occ record; m numeric;h infra.surveys;
 shapes jsonb;poly jsonb;envelope box;v record;hit jsonb;hits jsonb:='[]';status text:='unknown';
 src boolean:=false; feature_signature text;version_token text; uncertain boolean:=false;
begin
 select l.id,l.project_id,l.public_identifier code,g.geometry,g.id gid,g.version,e.id entity,
  p.reference_revision base into candidate from infra.contexts x join public.map_projects p on p.id=x.project_id
  join public.commercial_lots l on l.project_id=p.id and l.id=lot and l.archived_at is null
  join public.map_entities e on e.id=l.entity_id and e.project_id=p.id and not e.is_archived
  left join public.map_entity_geometries g on g.project_id=p.id and g.entity_id=e.id and g.is_current
  where x.id=c;
 if not found then return null; end if;
 select * into occ from infra.occupancy(c,lot);
 if survey is not null then
  select * into h from infra.surveys s where s.context_id=c and s.id=survey and s.base_revision=ref;
  if h.id is not null and margin_m>0 and margin_m<'Infinity' then m:=h.units_per_meter*margin_m; end if;
 end if;
 select md5(coalesce(string_agg(concat(k.id,k.version),',' order by k.id),'')) into feature_signature
  from infra.map_features k where k.context_id=c and k.layer in ('water','hydrants') and k.archived_at is null;
 if candidate.geometry is not null then shapes:=infra.lot_shapes(candidate.geometry); end if;
 if shapes is not null then
  src:=exists(select from infra.plan(c) t where t.drawing='A0' and t.kind='pipe');
  for poly in select value from jsonb_array_elements(shapes) loop
   select box(point(min((k->>0)::numeric)-coalesce(m,0),min((k->>1)::numeric)-coalesce(m,0)),
    point(max((k->>0)::numeric)+coalesce(m,0),max((k->>1)::numeric)+coalesce(m,0)))
    into envelope from jsonb_array_elements(poly->0) k;
   for v in
    select z.code,z.network,z.kind,z.x ax,z.z az,coalesce(z.end_x,z.x) bx,coalesce(z.end_z,z.z) bz,
     z.diameter_mm,z.source_version revision,'visual' accuracy,null::jsonb area
    from infra.plan_elements z where z.project_id=candidate.project_id and z.base_reference=candidate.base
    and z.drawing='A0' and z.network in ('distribution','hydrant_supply') and z.kind not in ('connection','pipe')
    and box(point(z.x,z.z),point(coalesce(z.end_x,z.x),coalesce(z.end_z,z.z))) && envelope
    union all
    select z.code,z.network,z.kind,s.x,s.z,s.end_x,s.end_z,z.diameter_mm,z.source_version,'visual',null::jsonb
    from infra.plan_segments s join infra.plan_elements z using(project_id,base_reference,code)
    where s.project_id=candidate.project_id and s.base_reference=candidate.base and z.drawing='A0' and z.kind='pipe'
    and box(point(s.x,s.z),point(s.end_x,s.end_z)) && envelope
    union all
    select f.label,coalesce(ln.network,case f.layer when 'hydrants' then 'hydrant_supply' else 'distribution' end),
     k.shape,a.x,a.z,coalesce(b.x,a.x),coalesce(b.z,a.z),ln.diameter_mm,k.version::text,k.accuracy,
     case when k.shape='area' and a.ordinal=1 then infra.feature_path(k) end
    from infra.geometry_versions k join infra.map_features f on f.context_id=c and f.id=k.feature_id and f.archived_at is null and f.version=k.version
    join infra.map_vertices a on a.context_id=c and a.feature_id=k.feature_id and a.version=k.version
    left join infra.map_vertices b on b.context_id=c and b.feature_id=k.feature_id and b.version=k.version
     and b.ordinal=case when k.shape='area' and not exists(select from infra.map_vertices o where o.context_id=c
          and o.feature_id=k.feature_id and o.version=k.version and o.ordinal=a.ordinal+1) then 1 else a.ordinal+1 end
    left join infra.network_edges ln on ln.context_id=c and ln.feature_id=k.feature_id and ln.geometry_version=k.version
    where k.context_id=c and k.bounds && envelope and k.base_revision=ref and f.layer in ('water','hydrants')
     and (b.ordinal is not null or k.shape='point')
   loop
    hit:=infra.xz_clip(poly,v.ax,v.az,v.bx,v.bz,m);
    if v.area is not null and infra.xz_inside(jsonb_build_array(v.area),(poly->0->0->>0)::numeric,(poly->0->0->>1)::numeric) then
     hit:=jsonb_build_object('relation','crossing','parts','[]'::jsonb);
    end if;
    if hit->>'relation'='clear' then continue; end if;
    if v.accuracy='visual' then uncertain:=true;end if;
    hits:=hits||jsonb_build_array(hit||jsonb_build_object('source',v.code,'network',v.network,
      'revision',v.revision,'kind',v.kind,'accuracy',v.accuracy,'diameter_mm',v.diameter_mm));
    if status<>'crossing' then status:=hit->>'relation';end if;
   end loop;
  end loop;
  if status='unknown' and src and m is not null then status:='clear';end if;
 end if;
 select coalesce(jsonb_agg(j order by j::text),'[]') into hits from jsonb_array_elements(hits) j;
 version_token:=encode(infra.digest(concat_ws('|',ref,candidate.gid,candidate.geometry::text,candidate.version,occ.ref,occ.conflict,
  feature_signature,(select tpl.id from infra.templates tpl where tpl.context_id=c and tpl.kind='preventive' and tpl.approved_at is not null order by tpl.version desc limit 1),survey,margin_m::numeric(9,3),m::numeric(16,8),hits::text)),'hex');
 return jsonb_build_object('code',candidate.code,'entity_id',candidate.entity,'lot_id',lot,'geometry_version',candidate.version,
  'base_revision',ref,'geometry',shapes,'signature',version_token,'hits',hits,'result',status,'source_coverage',src,
  'uncertain',uncertain or m is null or not src or shapes is null,'calibrated',m is not null,
  'occupancy',occ.ref,'operator_id',occ.operator_id,'operator',occ.operator_name,'conflict',occ.conflict or occ.ref is null,
  'survey',h.source,'survey_revision',h.revision,'precision_m',h.precision_m,'margin_m',margin_m);
end $$;
create function infra.risk_command(c uuid,a text,d jsonb) returns jsonb language plpgsql set search_path='' as $$
declare lot uuid:=(d->>'lot_id')::uuid; s uuid:=(d->>'survey_id')::uuid;m numeric(9,3):=(d->>'margin_m')::numeric;
 payload jsonb; item infra.interferences; evt text:=d->>'state'; t infra.templates; n infra.lot_notices;
begin
 if a='interference' then
  payload:=infra.risk_data(c,lot,s,m);
  perform infra.require(payload is not null and (s is null and m is null or (payload->>'calibrated')::boolean),'Revise o lote, a escala e a margem técnica.');
  insert into infra.interferences(context_id,lot_id,lot_code,signature,reference,geom_version,occupancy_key,operator_id,survey_id,margin_m,result,snapshot)
   values(c,lot,payload->>'code',decode(payload->>'signature','hex'),payload->>'base_revision',
    (payload->>'geometry_version')::int,payload->>'occupancy',(payload->>'operator_id')::uuid,s,m,payload->>'result',
    payload-array['occupancy','operator_id','operator','signature'])
   on conflict(context_id,lot_id,signature) do nothing returning * into item;
  if not found then
   select * into strict item from infra.interferences where context_id=c and lot_id=lot and signature=decode(payload->>'signature','hex');
  end if;
  return jsonb_build_object('id',item.id,'state',item.result);
 end if;
 select * into item from infra.interferences where context_id=c and id=(d->>'risk_id')::uuid for update;
 perform infra.require(found,'Revisão indisponível.');
 select * into n from infra.lot_notices where context_id=c and risk_id=item.id for update;
 if evt in ('reviewed','manual') then
  payload:=infra.risk_data(c,item.lot_id,item.survey_id,item.margin_m);
  perform infra.require(not (payload->>'conflict')::boolean and item.signature=decode(payload->>'signature','hex')
   and item.result in ('near','crossing') and item.operator_id=(d->>'operator_id')::uuid and (d->>'confirmed')::boolean,
   'Conferir responsável, rede e planta. Revise o lote com os vínculos atuais.');
  select * into t from infra.templates where context_id=c and kind='preventive' and approved_at is not null order by version desc limit 1;
  perform infra.require(t.id is not null and t.id=(d->>'template_id')::uuid,'Confira a versão aprovada da orientação preventiva.');
 end if;
 if evt='reviewed' then
  perform infra.require(n.id is null,'O aviso já foi revisado.');
  insert into infra.lot_notices(context_id,risk_id,template_id,recipient,contact,state,instruction)
  values(c,item.id,t.id,infra.required(d,'recipient'),infra.required(d,'contact'),evt,t.body) returning * into n;
 else
  perform infra.require(n.id is not null and ((evt='manual' and n.state in ('reviewed','failed') and t.id=n.template_id)
   or (evt='failed' and n.state in ('reviewed','manual'))
   or (evt='received' and n.state='manual') or (evt='acknowledged' and n.state='received')),
   'A etapa ou o modelo mudou. Confira o histórico.');
  perform infra.version(n.version,d);
  update infra.lot_notices set state=evt,version=version+1 where context_id=c and id=n.id returning * into n;
 end if;
 insert into infra.notice_events(context_id,notice_id,action,evidence) values(c,n.id,evt,infra.required(d,'evidence',600));
 return jsonb_build_object('id',n.id,'version',n.version,'state',evt);
end $$;
select infra.seal();

create function infra.notices(c uuid,f jsonb,r text[]) returns jsonb language plpgsql stable set search_path='' as $$
declare item infra.interferences; n infra.lot_notices; payload jsonb; tmpl infra.templates;
 active boolean; i uuid:=(f->>'id')::uuid;rev text:=infra.base_revision(c);
begin
 perform infra.authorize(c,'technical');
 if i is null then
  return (with risks as materialized (select t.id,t.lot_code,t.result,t.at,t.lot_id,j.state,j.id notice_id,t.reference<>rev outdated
    from infra.interferences t left join infra.lot_notices j on j.context_id=c and j.risk_id=t.id
    where t.context_id=c and (f->>'lot_id' is null or t.lot_id=(f->>'lot_id')::uuid)
      and (f->>'q' is null or t.lot_code ilike '%'||(f->>'q')||'%'))
   select jsonb_build_object('rows',coalesce(jsonb_agg(h order by h.at desc),'[]'),'total',(select count(*) from risks),
    'base_revision',rev,'surveys',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label',s.source||' · '||s.revision,
      'precision_m',s.precision_m,'stale',s.base_revision<>rev) order by s.at desc),'[]') from infra.surveys s where s.context_id=c))
    from (select * from risks order by at desc limit least(coalesce((f->>'limit')::int,40),100) offset coalesce((f->>'offset')::int,0)) h);
 end if;
 select * into item from infra.interferences where context_id=c and id=i;
 perform infra.require(found,'Revisão indisponível.');
 select * into n from infra.lot_notices where context_id=c and risk_id=i;
 select * into tmpl from infra.templates where context_id=c and kind='preventive' and approved_at is not null order by version desc limit 1;
 payload:=infra.risk_data(c,item.lot_id,item.survey_id,item.margin_m);
 active:=coalesce(item.signature=decode(payload->>'signature','hex'),false)
   and (n.id is null or n.template_id is not distinct from tmpl.id);
 return (item.snapshot-'signature')||jsonb_build_object('id',i,'at',item.at,'outdated',not active,
   'operator',case when active then payload->'operator' end,'operator_id',case when active then payload->'operator_id' end,
   'template_id',tmpl.id,'version',tmpl.version,'body',tmpl.body,'notice',case when n.id is not null then
    (to_jsonb(n)-'context_id'-'recipient')||jsonb_build_object('recipient',case when active then n.recipient end) end,
   'events',(select coalesce(jsonb_agg(jsonb_build_object('at',e.at,'action',e.action,'evidence',e.evidence,'actor',e.actor)
     order by e.at desc),'[]') from infra.notice_events e where e.context_id=c and e.notice_id=n.id));
end $$;
select infra.seal();

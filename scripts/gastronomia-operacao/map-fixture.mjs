// Synthetic coordinates in the commercial renderer's x/z frame. No production rows are imported.
export async function mapFixture(db,{project,anchor}) {
  await db.exec(`
    ALTER TABLE map_entities ADD COLUMN is_sellable boolean DEFAULT false, ADD COLUMN verification_status text DEFAULT 'VERIFIED',
      ADD COLUMN layer_id uuid DEFAULT gen_random_uuid();
    CREATE TABLE map_calibrations(project_id uuid,reference_image_path text,image_offset_x numeric,image_offset_y numeric,
      image_scale_x numeric,image_scale_y numeric,image_rotation_degrees numeric,status text,version int);
    CREATE TABLE map_entity_geometries(project_id uuid,entity_id uuid,geometry jsonb,is_current boolean,
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),elevation numeric DEFAULT 0,extrusion_height numeric DEFAULT 0,
      rotation numeric DEFAULT 0,version integer DEFAULT 1,calibration_version integer DEFAULT 1);
  `);
  await db.query("insert into map_calibrations values($1,'/maps/fenasoja-oficial-2026-park.webp',0,0,1,1,0,'VALIDATED',1)",[project]);
  await db.query("insert into map_entity_geometries(project_id,entity_id,geometry,is_current,extrusion_height) values($1,$2,$3,true,4)",
    [project,anchor,JSON.stringify({type:'Polygon',coordinates:[[[12,0],[14,0],[14,2],[12,2],[12,0]]]})]);
  // Recognized architectural identifier on a synthetic footprint to exercise the real pavilion renderer offline.
  await db.query(`WITH p AS (
      INSERT INTO map_entities(id,project_id,public_identifier,name,classification,metadata,is_archived)
      VALUES(gen_random_uuid(),$1,'B7','Pavilhão de validação','PAVILION','{}',false) RETURNING id,project_id
    ) INSERT INTO map_entity_geometries(project_id,entity_id,geometry,is_current,extrusion_height)
    SELECT p.project_id,p.id,$2::jsonb,true,6 FROM p`,[project,JSON.stringify({type:'Polygon',coordinates:[[[1,0],[9,0],[9,7],[1,7],[1,0]]]})]);
}

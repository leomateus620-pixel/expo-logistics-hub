import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {catalogFixture} from './catalog-fixture.mjs';
import {mapFixture} from './map-fixture.mjs';
const {PGlite}=await import(process.argv[2] || '@electric-sql/pglite');
const db=new PGlite();
const ids=await catalogFixture(db);
const {org,actor,outsider,project,anchor}=ids;
const pavilion=randomUUID(), lot=randomUUID(), block=randomUUID(), hidden=randomUUID();
try {
 await mapFixture(db,ids);
 await db.exec(`
 CREATE PUBLICATION supabase_realtime;
 INSERT INTO map_entities(id,project_id,public_identifier,name,classification,metadata,is_archived)
 VALUES('${pavilion}','${project}','B1','Pavilhão sintético','PAVILION','{"buyer":"segredo","signedModelUrl":"privado","internalModule":"invisível"}',false),
 ('${lot}','${project}','Q-R-01','Nome privado de negócio','SELLABLE_LOT','{"block":"R","areaCode":"EXPORURAL","buyer":"segredo","price":14500,"operator":"Pessoa de teste","status":"SOLD"}',false),
 ('${block}','${project}','QUADRA-R','Quadra de validação','QUADRA','{"block":"R","renderMode":"outline"}',false),
 ('${hidden}','${project}','QA-INTERIOR','Pavilhão interno','PAVILION','{"pavilionPublicIdentifier":"B1"}',false);
 INSERT INTO map_entity_geometries(project_id,entity_id,is_current,geometry,extrusion_height)
 SELECT '${project}',id,true,'{"coordinates":[[[22,10],[32,10],[32,20],[22,20],[22,10]]]}'::jsonb,7
 FROM map_entities WHERE id IN('${pavilion}','${lot}','${block}','${hidden}');
 UPDATE map_entities SET is_sellable=true WHERE id='${lot}';`);
 for(const name of ['20261130100000_gastronomia_catalog','20261130151000_gastronomia_revisao_mapa','20261130152000_gastronomia_maquete','20261130153000_gastronomia_terreno']){
  await db.exec(await readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
 }
 const as=async user=>db.exec("RESET ROLE;SET ROLE authenticated;SET request.jwt.claim.sub='"+user+"';");
 const read=async()=> (await db.query('SELECT gastro_map_scene($1) result',[project])).rows[0].result.entities;
 const version=async()=> (await db.query('SELECT revision::int AS v FROM gastro_map_revisions WHERE project_id=$1',[project])).rows[0]?.v||0;
 await as(actor);
 const meshes=await read();
 assert.equal(meshes.length,5);assert.ok(meshes.some(e=>e.id===anchor));assert.ok(meshes.some(e=>e.publicIdentifier==='B7'));
 const structural=meshes.find(e=>e.id===pavilion);
 assert.equal(structural.geometry.extrusionHeight,7);assert.equal(structural.publicIdentifier,'B1');
 assert.deepEqual(structural.metadata,{});
 const ground = meshes.find(e=>e.publicIdentifier==='Q-R-01');
 assert.equal(ground.name,'Terreno Q-R-01');assert.equal(ground.isSellable,false);assert.equal(ground.segmentId,null);
 assert.deepEqual(ground.metadata,{block:'R',areaCode:'EXPORURAL'});assert.equal(ground.status,undefined);
 assert.equal(meshes.find(e=>e.id===block).classification,'QUADRA');assert.ok(!meshes.some(e=>e.id===hidden));
 assert.ok(!JSON.stringify(meshes).includes('14500') && !JSON.stringify(meshes).includes('Nome privado de negócio'));
 assert.equal(structural.isSellable,false);assert.equal(structural.segmentId,null);
 assert.equal(JSON.stringify(meshes).includes('segredo'),false);
 await assert.rejects(db.query('SELECT gastro_map_scene($1)',[randomUUID()]),e=>e.code==='42501');
 await as(outsider);await assert.rejects(read(),e=>e.code==='42501');
 await db.exec('RESET ROLE;SET ROLE anon;');await assert.rejects(read(),e=>e.code==='42501');
 await db.exec('RESET ROLE');const prev=await version();
 await db.exec(`BEGIN;UPDATE map_entity_geometries SET extrusion_height=11 WHERE entity_id='${pavilion}';
   UPDATE map_entities SET name='Pavilhão revisado' WHERE id='${pavilion}';COMMIT;`);
 assert.equal(await version(),prev+1);
 await db.exec("UPDATE map_entities SET metadata=metadata||'{\"buyer\":\"nova empresa\"}'::jsonb WHERE id='"+pavilion+"';");
 assert.equal(await version(),prev+1);
 await db.exec("UPDATE map_entity_geometries SET extrusion_height=12 WHERE entity_id='"+lot+"';");
 assert.equal(await version(),prev+2);
 await db.exec("UPDATE map_entities SET metadata=metadata||'{\"block\":\"S\"}'::jsonb WHERE id='"+lot+"';");
 assert.equal(await version(),prev+3);
 await as(actor);assert.equal((await read()).find(e=>e.id===pavilion).geometry.extrusionHeight,11);
 await db.exec('RESET ROLE');await db.query('UPDATE map_segments SET is_active=false WHERE project_id=$1',[project]);
 await as(actor);await assert.rejects(read(),e=>e.code==='42501');
 console.log('PASS · extrusão e atualização da maquete; 2 alterações físicas numa transação geram 1 revisão; solos e quadras com os dados privados e interiores excluídos; escopo, segmento inativo, conta externa e anon negados.');
} finally {await db.close();}

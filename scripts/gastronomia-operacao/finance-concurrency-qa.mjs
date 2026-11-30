// Two physical connections to a disposable native PostgreSQL. No project .env or remote URL is read.
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import postgres from 'postgres';
import {catalogFixture} from './catalog-fixture.mjs';
const bin=process.argv[2];assert.ok(bin&&path.isAbsolute(bin),'Informe a pasta bin do PostgreSQL local.');
const dir=await mkdtemp('/tmp/gastro-db-'),data=path.join(dir,'data'),port=55489;
function run(name,args){const r=spawnSync(path.join(bin,name),args,{encoding:'utf8',timeout:60000});assert.equal(r.status,0,r.stderr||r.error?.message);}
let db,started=false;
try{
 run('initdb',['-D',data,'-A','trust','-U','postgres','--encoding=UTF8','--locale=C']);
 run('pg_ctl',['-D',data,'-l',path.join(dir,'log'),'-o',`-c listen_addresses='' -p ${port} -k ${dir}`,'-w','start']);started=true;
 db=postgres({host:dir,port,user:'postgres',database:'postgres',max:4,onnotice:()=>{}});
 const {actor,project,org,person,unit,outsider,segment}=await catalogFixture({exec:s=>db.unsafe(s)});
 await db.unsafe(`ALTER TABLE commission_people ADD display_name text DEFAULT 'Pessoa QA';
  ALTER TABLE commissions ADD nome text DEFAULT 'Unidade QA', ADD unit_type text DEFAULT 'comissao', ADD display_order int DEFAULT 1;
  ALTER TABLE commission_responsibles ADD is_primary boolean DEFAULT true, ADD relationship_role text DEFAULT 'responsavel';
  ALTER TABLE org_members ADD COLUMN commission_id uuid;
  CREATE TABLE map_activity_logs(id uuid PRIMARY KEY, project_id uuid,lot_id uuid,actor_user_id uuid,created_at timestamptz,action text,after_state jsonb);`);
 const files=['20261130100000_gastronomia_catalog','20261130110000_gastronomia_fechamento','20261130120000_gastronomia_bebidas',
  '20261130140000_gastronomia_diario','20261130141000_gastronomia_historico','20261130142000_gastronomia_troca_medidor','20261130143000_gastronomia_cobertura','20261130144000_gastronomia_membership'];
 const migrator=await db.reserve();
 for(const file of files)await migrator.unsafe(await readFile(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
 await migrator.release();
 const day='2028-05-01';
 const as=(id,fn)=>db.begin(async tx=>{await tx.unsafe('SET LOCAL ROLE authenticated');await tx`SELECT set_config('request.jwt.claim.sub',${id},true)`;return fn(tx);});
 const move=(tx,body,key=randomUUID())=>tx`SELECT gastro_fin_save(${project},${key},${tx.json({day,...body})}) id`;
 await as(actor,tx=>tx`SELECT gastro_set_calendar(${project},'2028-05-01','2028-05-12',1)`);
 const issueBody={kind:'issue',commission_id:unit,person_id:person,items:[{category:'refeicao',quantity:10}]};
 const issue=(await as(actor,tx=>move(tx,issueBody)))[0].id;
 const firstReturn={kind:'return',source_id:issue,responsible:'Pessoa QA',items:[{category:'refeicao',quantity:7}]};
 let announce;const inserted=new Promise(resolve=>{announce=resolve;});
 const first=as(actor,async tx=>{const result=await move(tx,firstReturn);announce();await tx`SELECT pg_sleep(0.25)`;return result;});
 await inserted;
 const concurrent=await Promise.allSettled([first,as(actor,tx=>move(tx,firstReturn))]);
 assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1);
 assert.match(concurrent.find(r=>r.status==='rejected').reason.message,/Saldo insuficiente/);
 const key=randomUUID();
 const replay=await Promise.all([as(actor,tx=>move(tx,issueBody,key)),as(actor,tx=>move(tx,issueBody,key))]);
 assert.equal(replay[0][0].id,replay[1][0].id);
 await as(actor,tx=>tx`select gastro_beverage_save(${project},${randomUUID()},'destination',${tx.json({name:'Destino QA',park_reference:'Parque QA',responsible:'Pessoa QA'})})`);
 const read=async(id)=>as(id,async tx=>({
  visible:(await tx`SELECT count(*)::int n FROM gastro_projects`)[0].n,
  journal:(await tx`SELECT count(*)::int n FROM gastro_fin_journal`)[0].n,
  beverage:(await tx`SELECT count(*)::int n FROM gastro_beverage_operations`)[0].n,
  segment:(await tx`SELECT map_can_access_segment(${segment}) ok`)[0].ok,
 }));
 assert.deepEqual(await read(actor),{visible:1,journal:3,beverage:1,segment:true});
 const denied={visible:0,journal:0,beverage:0,segment:false};
 assert.deepEqual(await read(outsider),denied);
 await db`UPDATE commission_responsibles SET active=false WHERE person_id=${person}`;
 assert.deepEqual(await read(actor),denied);
 for(const probe of [
  tx=>tx`SELECT gastro_assert_project(${project})`,tx=>tx`SELECT gastro_catalog(${project},${day}::date)`,
  tx=>tx`SELECT gastro_finance_page(${project},${day},${day})`,tx=>tx`SELECT gastro_beverage_catalog(${project})`,
  tx=>move(tx,issueBody),tx=>tx`SELECT gastro_beverage_save(${project},${randomUUID()},'product',${tx.json({name:'Negado',category:'agua'})})`,
  tx=>tx`SELECT gastro_save_catalog(${project},${randomUUID()},'fornecedor',${tx.json({})})`,
 ])await assert.rejects(as(actor,probe),e=>e.code==='42501');
 await db`UPDATE org_members SET commission_id=${unit} WHERE org_id=${org} AND user_id=${actor}`;
 assert.equal((await read(actor)).visible,1);
 await db`UPDATE org_members SET commission_id=NULL WHERE org_id=${org} AND user_id=${actor}`;
 assert.deepEqual(await read(actor),denied);
 await db.unsafe('GRANT INSERT ON org_members TO authenticated');
 await assert.rejects(as(outsider,tx=>tx`INSERT INTO org_members(org_id,user_id,is_active,role,commission_id)
  VALUES(${org},${outsider},true,'leitura',${unit})`),e=>e.code==='42501');
 await db`INSERT INTO user_capabilities VALUES(${org},${actor},'gastronomia_access')`;
 assert.deepEqual(await read(actor),{visible:1,journal:3,beverage:1,segment:true});
 const driver=new URL('./native-qa-driver.mjs',import.meta.url).href;
 for(const [database,file] of [['finance_qa','finance-operations-qa.mjs'],['beverage_qa','beverage-operation-qa.mjs']]){
  await db.unsafe('CREATE DATABASE '+database);
  const script=new URL('../gastronomy/'+file,import.meta.url);
  const result=spawnSync(process.execPath,[decodeURIComponent(script.pathname),driver],{encoding:'utf8',timeout:60000,
   env:{...process.env,GASTRO_NATIVE_QA_SOCKET:dir,GASTRO_NATIVE_QA_DB:database,PGLITE_QA_MODULE:driver}});
  assert.equal(result.status,0,result.stderr||result.error?.message);
  console.log('PostgreSQL nativo · '+result.stdout.trim());
 }
 console.log('PASS · PostgreSQL nativo · concorrência de duas devoluções, idempotência em duas conexões, integrante ativo, administrador de outra organização negado, revogação nas linhas e em sete RPCs, concessão independente preservada.');
}finally{
 if(db)await db.end({timeout:5});if(started)run('pg_ctl',['-D',data,'-m','fast','-w','stop']);await rm(dir,{recursive:true,force:true});
}

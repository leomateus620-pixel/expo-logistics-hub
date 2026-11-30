// Run with an isolated PGlite distribution. No network or application credentials.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const { PGlite } = await import(process.argv[2] || '@electric-sql/pglite');
const db = new PGlite();
const [org, project, actor, stranger, lot, vendor, unit, person] = Array.from({ length: 8 }, randomUUID);
const day='2028-05-01';
await db.exec(`
CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth; CREATE SCHEMA gastro_private; CREATE TABLE gastro_operator_links(project_id uuid,lot_id uuid,supplier_id uuid,starts_on date,ends_on date);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE TABLE gastro_projects(project_id uuid PRIMARY KEY, org_id uuid, edition integer, starts_on date, ends_on date);
CREATE TABLE commercial_lots(id uuid PRIMARY KEY);
CREATE TABLE commercial_exhibitors(id uuid PRIMARY KEY);
CREATE TABLE commissions(id uuid PRIMARY KEY, org_id uuid, is_active boolean, is_official boolean, nome text, unit_type text, display_order integer);
CREATE TABLE commission_people(id uuid PRIMARY KEY,org_id uuid,display_name text);
CREATE TABLE commission_responsibles(person_id uuid,commission_id uuid,org_id uuid,active boolean,is_primary boolean,relationship_role text);
CREATE TABLE profiles(user_id uuid PRIMARY KEY,full_name text);
INSERT INTO gastro_projects VALUES('${project}','${org}',2028,'${day}','2028-05-12');
INSERT INTO profiles VALUES('${actor}','Operador sintético');
INSERT INTO commercial_lots VALUES('${lot}'); INSERT INTO commercial_exhibitors VALUES('${vendor}');
INSERT INTO commissions VALUES('${unit}','${org}',true,true,'Comissão de teste','comissao',1);
INSERT INTO commission_people VALUES('${person}','${org}','Pessoa de teste');
INSERT INTO commission_responsibles VALUES('${person}','${unit}','${org}',true,true,'principal');
CREATE FUNCTION gastro_accessible_projects() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$
 SELECT project_id FROM public.gastro_projects WHERE auth.uid()='${actor}'$$;
CREATE FUNCTION gastro_assert_project(uuid) RETURNS uuid LANGUAGE plpgsql STABLE AS $$BEGIN
 IF NOT EXISTS(SELECT FROM public.gastro_accessible_projects() x WHERE x=$1) THEN RAISE insufficient_privilege; END IF; RETURN '${org}'; END$$;
CREATE FUNCTION gastro_point_operator(uuid,uuid,date) RETURNS TABLE(operator_id uuid,operator_name text,point_name text,structure_name text)
 LANGUAGE sql STABLE AS $$SELECT '${vendor}'::uuid,'Fornecedor QA','Ponto QA','Estrutura QA' WHERE $1='${project}' AND $2='${lot}'$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
`);
for (const file of ['20261130110000_gastronomia_fechamento','20261130140000_gastronomia_diario','20261130142000_gastronomia_troca_medidor','20261130143000_gastronomia_cobertura']) await db.exec(await fs.readFile(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub='${actor}';`);
const save=async(body,key=randomUUID())=>(await db.query('SELECT gastro_fin_save($1,$2,$3) id',[project,key,JSON.stringify({day,...body})])).rows[0].id;
const report=async()=>(await db.query('SELECT gastro_finance_report($1,$2,$2) as r',[project,day])).rows[0].r;
const page=async(from=day,to=day,after=0,cut=null,limit=2)=>(await db.query('SELECT gastro_finance_page($1,$2,$3,$4,$5,$6) as r',[project,from,to,after,cut,limit])).rows[0].r;
const item=(quantity, category='refeicao', extra={})=>({category,quantity,...extra});
try {
 await save({kind:'tariff',category:'refeicao',fair_rate:10.55,participant_rate:2});
 await save({kind:'tariff',category:'energia',fair_rate:1.4});
 const issueBody={kind:'issue',commission_id:unit,person_id:person,items:[item(10,'refeicao',{nominal:{[person]:10}})]};
 const key=randomUUID();const issue=await save(issueBody,key);
 assert.equal(await save(issueBody,key),issue);
 await assert.rejects(save({...issueBody,items:[item(11)]},key),/chave/);
 await save({kind:'return',source_id:issue,responsible:'Pessoa QA',items:[item(2)]});
 const receipt=await save({kind:'receipt',lot_id:lot,responsible:'Portador QA',items:[item(8)]});
 await assert.rejects(save({kind:'allocate',source_id:receipt,items:[item(9,'refeicao',{issue_id:issue})]}),/Saldo insuficiente/);
 await save({kind:'allocate',source_id:receipt,items:[item(8,'refeicao',{issue_id:issue})]});
 await assert.rejects(save({kind:'return',source_id:issue,responsible:'Pessoa QA',items:[item(1)]}),/Saldo insuficiente/);
 await assert.rejects(save({kind:'review',lot_id:lot,expected_version:0}),/Aguardando apuração/);
 const energy={starts_on:day,ends_on:day,mode:'measured',initial_kwh:4343.6,final_kwh:7298.6,initial_reader:'QA I',final_reader:'QA F',verification:'approved'};
 await assert.rejects(save({kind:'energy',lot_id:lot,energy:{...energy,final_kwh:1}}));
 const reading=await save({kind:'energy',lot_id:lot,energy});
 await assert.rejects(save({kind:'energy',lot_id:lot,energy}),/Já existe leitura/);
 const result=(await report()).points[0];
 assert.equal(result.credit,8440); assert.equal(result.charged,413700);assert.equal(result.balance,-405260);
 await save({kind:'review',lot_id:lot,expected_version:0});
 await save({kind:'close',lot_id:lot,operator_id:vendor,expected_version:1});
 await assert.rejects(save({kind:'receipt',lot_id:lot,responsible:'Outro QA',items:[item(2)]}),/Reabra/);
 await assert.rejects(save({kind:'reopen',lot_id:lot,expected_version:1,note:'Conferir isenção'}),/Outra pessoa/);
 await save({kind:'reopen',lot_id:lot,expected_version:2,note:'Conferir isenção'});
 await save({kind:'energy',lot_id:lot,source_id:reading,energy:{...energy,mode:'exempt',kwh:2955},note:'Isenção aprovada QA'});
 const revised=(await report()).points[0]; assert.equal(revised.balance,8440); assert.equal(revised.charged,0); assert.equal(revised.energy_ready,true);
 const original=(await db.query("SELECT statement FROM gastro_fin_statements WHERE state='close'")).rows[0].statement;
 assert.equal(original.balance,-405260);assert.equal(original.events.filter(e=>e.kind==='receipt').length,1);
 // Later tariffs cannot change the earlier receipt. Subsequent days can be pending independently.
 const tomorrow='2028-05-02',later='2028-05-03';
 await save({kind:'tariff',day:tomorrow,category:'refeicao',fair_rate:12});
 await save({kind:'receipt',lot_id:lot,day:tomorrow,responsible:'Pessoa QA',items:[item(2)]});
 let summary=(await page(day,tomorrow)).header.points[0];
 assert.deepEqual([summary.credit,summary.charged,summary.balance,summary.approved_balance],[10840,0,10840,8440]);
 assert.deepEqual(summary.pending_days,[tomorrow]);assert.equal(summary.energy_partial,true);
 await save({kind:'receipt',lot_id:lot,day:later,responsible:'Pessoa QA',items:[item(1)]});
 await save({kind:'energy',day:later,lot_id:lot,energy:{starts_on:tomorrow,ends_on:later,mode:'informed',kwh:100,verification:'approved'}});
 summary=(await page(day,later)).header.points[0];
 assert.deepEqual([summary.credit,summary.charged,summary.balance,summary.approved_balance],[12040,14000,-1960,-1960]);
 assert.equal(summary.energy_ready,true);assert.deepEqual((await page(day,later)).header.totals,{payable:0,receivable:1960});
 const firstCovered=(await page(tomorrow,tomorrow)).header.points[0];
 assert.equal(firstCovered.energy_ready,true);
 assert.deepEqual([firstCovered.credit,firstCovered.charged,firstCovered.balance],[2400,0,2400]);
 assert.equal(firstCovered.coverage.length,1);
 assert.deepEqual([firstCovered.coverage[0].accounted_on,firstCovered.coverage[0].charged_cents],[later,14000]);
 const lastCovered=(await page(later,later)).header.points[0], both=(await page(tomorrow,later)).header.points[0];
 assert.deepEqual([lastCovered.credit,lastCovered.charged,lastCovered.balance],[1200,14000,-12800]);
 assert.equal(both.charged,14000);assert.equal(both.balance,firstCovered.balance+lastCovered.balance);
 await save({kind:'review',lot_id:lot,day:tomorrow,expected_version:0});
 await save({kind:'close',lot_id:lot,day:tomorrow,expected_version:1});
 const frozen=(await db.query("SELECT statement FROM gastro_fin_statements WHERE day=$1 AND state='close'",[tomorrow])).rows[0].statement;
 assert.equal(frozen.charged,0);assert.equal(frozen.balance,2400);assert.equal(frozen.coverage[0].id,firstCovered.coverage[0].id);
 assert.equal(frozen.coverage[0].actor_id,actor);
 const staged=await page(day,later),ids=new Set(staged.events.map(x=>x.id));
 const newly=await save({kind:'forecast',commission_id:unit,items:[item(3)]});
 const reversed=await save({kind:'reverse',source_id:staged.events.find(x=>x.kind==='forecast')?.id??newly,note:'QA estorno'});
 let cursor=staged;
 while(cursor.more){cursor=await page(day,later,cursor.next,staged.cut);for(const e of cursor.events){assert.ok(!ids.has(e.id));ids.add(e.id);}}
 assert.ok(!ids.has(newly)&&!ids.has(reversed));assert.ok(ids.size>10);
 const exchangeKey=randomUUID(), exchangeDay='2028-05-04';
 const exchange=async(outEnd=1020)=>(await db.query('SELECT gastro_fin_exchange_meter($1,$2,$3) AS id',[project,exchangeKey,
  JSON.stringify({kind:'energy',day:exchangeDay,lot_id:lot,energy:{starts_on:exchangeDay,ends_on:exchangeDay,mode:'exchange',verification:'approved',
  initial_reader:'QA inicial',final_reader:'QA final',exchange:{exchanged_on:exchangeDay,exchanged_by:'QA troca',outgoing_meter:'A',incoming_meter:'B',
  outgoing_initial:1000,outgoing_final:outEnd,incoming_initial:0,incoming_final:5.5}}})])).rows[0].id;
 await assert.rejects(exchange(990));const exchangeId=await exchange();assert.equal(await exchange(),exchangeId);await assert.rejects(exchange(1021),/chave/);
 const swap=(await page(exchangeDay,exchangeDay,0,null,10)).events.find(e=>e.id===exchangeId);
 assert.equal(swap.energy.mode,'exchange');assert.equal(swap.energy.kwh,25.5);assert.equal(swap.energy.charged_cents,3570);
 await assert.rejects(db.exec("DELETE FROM gastro_fin_events"),/permission denied/);
 await db.exec(`SET request.jwt.claim.sub='${stranger}'`);
 assert.equal((await db.query("SELECT * FROM gastro_fin_events")).rows.length,0);
 await assert.rejects(report(),/insufficient_privilege|insufficient privilege|permission denied/);
 await assert.rejects(save(issueBody),/insufficient_privilege|insufficient privilege|permission denied/);
 console.log('PASS · RLS/autor, idempotência, entrega 10/devolução 2, origem tardia, tarifa histórica, isenção, leitura multidiária contabilizada uma vez, saldo parcial, diário paginado em corte estável e versões preservadas.');
} finally { await db.close(); }

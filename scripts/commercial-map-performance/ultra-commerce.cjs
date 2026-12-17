// Loopback fixtures only. Do not exercise real orders or mutate a live lot.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { setup,enter,pose } = require('./ultra-views.cjs');
const { dismiss,rings,project,ready } = require('./ultra-functional.cjs');

// Coordinates in 20261124190000_commercial_gastronomy_site_points.sql.
const foodPoints = [
  ['Pipo/Maçã/Crepes/Alg',-9],
  ['Lanches/Bebidas',-5.1],
  ['Sorvete',-1.25],
];
const id = i => '11111111-1111-4000-8000-0000000000'+i;
function demo(t) {
  const park=t.map_entities.find(e=>e.public_identifier==='J');
  const sample=t.commercial_lots.find(l=>l.public_identifier==='Q-D-01');
  const price=t.commercial_lot_pricing_2028.find(p=>p.lot_id===sample.id);
  t.map_segments.push({id:id(10),slug:'gastronomia'});
  // Only these three synthetic IDs have an explicit server decision in this
  // fixture. As on the real map, an AVAILABLE status alone is insufficient.
  t.commercial_sale_eligibility = [];
  for(const [i,[label,z]] of foodPoints.entries()) {
    const code='GAST-J-0'+(i+1);
    const point={...park,id:id(20+i),segment_id:id(10),parent_entity_id:park.id,
      name:'Parque de Diversões · '+label, public_identifier:code,description:null,
      classification:'FOOD_POINT',is_sellable:true,metadata:{gastronomyMarkerPosition:[-39.2,.11,z]}};
    t.map_entities.push(point);
    const lot={...sample,id:id(30+i),entity_id:point.id,display_name:point.name,
      description:null,public_identifier:code,commercial_unit:'FOOD_POINT',
      block:null,lot_number:null,unit_quantity:1,food_type:label,display_order:i+1,official_area_sqm:null};
    t.commercial_lots.push(lot);
    t.commercial_sale_eligibility.push({ lot_id:lot.id, is_sellable:true, ineligible_reason:null, status_origin:'fixture' });
    t.commercial_lot_pricing_2028.push({...price,lot_id:lot.id,entity_id:point.id,public_identifier:code,official_area_sqm:null});
    assert(!t.map_entity_geometries.some(g=>g.entity_id===point.id));
  }
  const ceded=t.commercial_lots.find(l=>l.public_identifier==='Q-D-04');
  ceded.cession_id=id(99);
  ceded.cession={id:id(99),beneficiary:'Demonstração',purpose:'Uso institucional',marker:'CEDED'};
}

// Toggle the draft checkbox only. Do not add to a cart or submit a sale.
async function verifyFoodSelection(panel, chosen, touch) {
  const check = chosen.locator('..').getByRole('checkbox');
  const selected = panel.locator('input:checked');
  const add = panel.getByRole('button',{name:'Adicionar à venda',exact:true});
  assert.equal(await selected.count(),0);
  assert(await add.isDisabled());
  assert(await check.isEnabled());
  const toggle = () => touch ? check.tap() : check.click();
  await toggle();
  assert(await check.isChecked());
  assert.equal(await selected.count(),1);
  assert(await add.isEnabled());
  const subtotal = await panel.locator('footer strong').innerText();
  assert(/[1-9]/.test(subtotal));
  await toggle();
  assert.equal(await selected.count(),0);
  assert(await add.isDisabled());
  return subtotal;
}

async function food(page,tables,out,touch,beforeTap,sales=false) {
  const target = sales ? path.join(out,'sales') : out;
  fs.mkdirSync(target,{recursive:true});
  await pose(page,['E',[-27,7,-5.1],[-39.2,0,-5.1]]);
  await page.waitForFunction(()=>window.reviewRoot().scene.getObjectByName('gastronomy-structure-markers')
    ?.userData.visibleIds?.length===3,null,{timeout:7500});
  const results=[];
  const panel=page.locator('.gastronomy-panel:visible');
  for(const [i,[label,z]] of foodPoints.entries()) {
    const entity=tables.map_entities.find(e=>e.id===id(20+i));
    const lot=tables.commercial_lots.find(l=>l.entity_id===entity.id);
    const info=await page.evaluate(id=>{
      const {scene,camera,gl}=window.reviewRoot();
      const group=scene.getObjectByName('gastronomy-structure-markers');
      const ids=group.userData.visibleIds;
      const mesh=group.getObjectByName('gastronomy-emblem-face');
      const transform=mesh.matrix.clone();
      mesh.getMatrixAt(ids.indexOf(id),transform);
      const p=camera.position.clone().setFromMatrixPosition(transform).applyMatrix4(mesh.matrixWorld).project(camera);
      const r=gl.domElement.getBoundingClientRect();
      const x=r.x+(1+p.x)*r.width/2,y=r.y+(1-p.y)*r.height/2;
      return {ids:[...ids],x,y,hit:document.elementFromPoint(x,y)?.tagName};
    },entity.id);
    assert(info.ids.includes(entity.id));
    assert.equal(info.hit,'CANVAS');
    if(i===0)await page.screenshot({path:path.join(target,'E-pontos.png')});
    if(beforeTap)await beforeTap(i);
    if(touch)await page.touchscreen.tap(info.x,info.y);
    else await page.mouse.click(info.x,info.y);
    await panel.waitFor({timeout:5000});
    const chosen=panel.locator('button[aria-controls="food-point-'+lot.id+'"]');
    await chosen.waitFor({state:'attached'});
    assert.equal(await chosen.getAttribute('aria-expanded'),'true');
    assert.equal(await panel.locator('.gastronomy-panel__point-button[aria-expanded=true]').count(),1);
    assert((await chosen.textContent()).includes(label));
    if (!sales) assert.equal(await panel.getByRole('checkbox').count(),0);
    const subtotal = sales ? await verifyFoodSelection(panel,chosen,touch) : undefined;
    results.push({point:entity.public_identifier,label,subtotal,position:entity.metadata.gastronomyMarkerPosition,
      parent:tables.map_entities.find(e=>e.id===entity.parent_entity_id).public_identifier,click:[info.x,info.y]});
    assert.equal(entity.metadata.gastronomyMarkerPosition[2],z);
    await page.screenshot({path:path.join(target,'E-'+entity.public_identifier+'.png')});
    await dismiss(page);
    await panel.waitFor({state:'hidden',timeout:3000});
    await page.waitForTimeout(380);
  }
  return results;
}

async function statuses(page,tables,out,cases,suffix='') {
  const plan=rings(tables);
  const result=[];
  await pose(page,['I',[7.85,14,14.1],[7.85,.1,13.76]]);
  await page.screenshot({path:path.join(out,'I-status'+suffix+'.png')});
  for(const [n,status] of cases) {
    const code='Q-D-'+n;
    const record=tables.commercial_lots.find(l=>l.public_identifier===code);
    const {pixels:[[x,y]]}=(await project(page,plan)).find(l=>l.code===code);
    await page.mouse.click(x,y);
    const panel=page.locator('.commercial-map-details-panel:visible');
    const pill=panel.locator('.commercial-map-status-pill').first();
    await pill.waitFor({timeout:4200});
    const heading=await panel.locator('h2').first().innerText();
    const actual=await pill.innerText();
    const info=await panel.locator('.commercial-map-selection-summary').innerText();
    assert.match(await panel.innerText(),new RegExp('Lote 0?'+Number(n)+' .*Quadra D','i'));
    assert.match(actual,status);
    if(record.cession)assert((await panel.innerText()).includes(record.cession.beneficiary));
    result.push({code,heading,status:actual,info,point:[x,y],id:record.id,entity:record.entity_id});
    await page.screenshot({path:path.join(out,'I-'+code+suffix+'.png')});
    await dismiss(page);
    await panel.waitFor({state:'hidden',timeout:3000});
    await page.waitForTimeout(280);
  }
  return result;
}

async function run() {
  const [port,inventory,out,profile='ultra']=process.argv.slice(2);
  const touch=process.env.TOUCH==='1';
  fs.mkdirSync(out,{recursive:true});
  const {page,close,tables,fixture,errors}=await setup(port,inventory,
    {prepareTables:demo,reducedMotion:'reduce',hasTouch:touch,rain:false});
  page.setDefaultTimeout(8000);
  const result={profile,touch,errors};
  try {
    if(profile==='ultra')await enter(page);
    await ready(page);
    const original=JSON.stringify(tables);
    if(!process.env.NO_FOOD) {
      result.food=await food(page,tables,out,touch);
      console.log('food',result.food.map(p=>p.label).join(', '));
      if (process.env.MAP_REVIEW_SALES === '1') {
        const sales = page.getByRole('button',{name:'Vendas',exact:true});
        for (const on of [true, false]) {
          if (touch) await sales.tap(); else await sales.click();
          assert.equal(await sales.getAttribute('aria-pressed'),String(on));
          await ready(page);
          if (on) result.explicitSelection = await food(page,tables,out,touch,null,true);
        }
        assert.equal(JSON.stringify(tables),original);
        assert.deepEqual(result.explicitSelection.map(p=>p.point),result.food.map(p=>p.point));
      }
    }
    if(!touch) {
      result.statuses=await statuses(page,tables,out,[
        ['01',/Disponível/i],['02',/Vendido/i],['04',/cedid/i],['10',/aberto|andamento/i],['11',/Bloqueado/i],
      ]);
      console.log('statuses',result.statuses.map(p=>p.status));
      assert.equal(JSON.stringify(tables),original);
      // Same demo identity and geometry on the next read, different status.
      const row=tables.commercial_lots.find(l=>l.public_identifier==='Q-D-01');
      const prior=row.status;
      row.status='SALE_OPEN';
      tables.commercial_map_revision+='-demo-reopen';
      await page.reload({waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.reviewRoot()?.gl.domElement.dataset.commercialMapHydration==='complete'
        && !document.querySelector('[data-map-boot]'),null,{timeout:90000});
      await ready(page);
      if(profile==='ultra')await enter(page);
      result.changed=(await statuses(page,tables,out,[['01',/aberto|andamento/i]],'-revisao'))[0];
      assert.equal(result.changed.id,result.statuses[0].id);
      assert.equal(result.changed.entity,result.statuses[0].entity);
      row.status=prior;
    }
    result.historyReads=fixture.mocked.filter(r=>r.path.endsWith('/rpc/get_lot_contract_history')).length;
    assert.deepEqual(fixture.mutations,[]);
    assert.deepEqual(errors,[]);
  } catch(error) {
    result.failure=String(error);
    await page.screenshot({path:path.join(out,'failure.png')});
    console.error(await page.evaluate(()=>({
      labels:window.reviewRoot()?.scene.getObjectByName('gastronomy-structure-markers')?.userData,
      card:document.querySelector('.commercial-map-details-panel')?.innerText.slice(0,250),
    })));
    throw error;
  } finally {
    fs.writeFileSync(path.join(out,'commerce.json'),JSON.stringify(result,null,2));
    await close();
  }
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={demo,food};

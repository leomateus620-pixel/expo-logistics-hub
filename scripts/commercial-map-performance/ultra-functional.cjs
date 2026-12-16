// Real clicks and keyboard actions, synthetic local inventory. The only
// diagnostic operation here is reading anchor projections and scene health.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setup, layers, snapshot, enter } = require('./ultra-views.cjs');
const { steady, ui } = require('./ultra-lifecycle.cjs');
const panelClass = '.commercial-map-details-panel:visible';
const codes = ['B5','B1','B2','B3','B4','B6','B8','B10'];

async function ready(page) {
  await page.evaluate(()=>{delete window.stopped;});
  await page.waitForFunction(() => {
    const s=window.reviewRoot();
    if(!s) return false;
    const transition=JSON.parse(s.gl.domElement.dataset.commercialMapCameraTransition||'{}');
    if(transition.status==='running'||!s.controls.enabled) { delete window.stopped; return false; }
    const p=s.camera.position;
    const last=window.stopped;
    if(!last||last.p.distanceToSquared(p)>1e-9) {
      window.stopped={p:p.clone(),at:performance.now()};
      return false;
    }
    return performance.now()-last.at>400;
  },null,{timeout:16000});
}

async function search(page,query,matching,touch=false) {
  const click=async el=>touch?el.tap():el.click();
  const input=page.locator('[data-commercial-map-search]:visible').first();
  if(!await input.isVisible()) await click(page.locator('[data-commercial-map-shell-search-trigger]:visible').first());
  await input.fill(query);
  await input.press('Enter');
  await page.waitForTimeout(250);
  const options=page.getByRole('listbox').getByRole('option',{name:new RegExp(', '+query+'\\.','i')});
  await click(options.filter({hasText:matching}).first());
  await page.locator(panelClass).waitFor();
}

async function dismiss(page) {
  const close=page.getByRole('button',{name:'Fechar painel',exact:true}).last();
  if(await close.isVisible()) await close.click();
}

async function inspectPavilion(page,tables,code,folder,touch) {
  const click=async el=>touch?el.tap():el.click();
  const entity=tables.map_entities.find(e=>e.public_identifier===code);
  const n=entity.name.match(/Pavilhão (\d+)/i)?.[1];
  await dismiss(page);
  await search(page,code,n?new RegExp('Pavilhão '+n+'\\b','i'):new RegExp(code,'i'),touch);
  await ready(page);
  const trigger=page.locator('[data-commercial-map-interior-trigger]:visible').first();
  const back=page.locator('[data-map-interior-back]:visible').first();
  if (!await trigger.isVisible()) {
    const details=page.getByRole('button',{name:/Expandir detalhes da estrutura/i});
    if(await details.isVisible()) { await click(details); await ready(page); }
  }
  await trigger.evaluate(node=>node.addEventListener('click',()=>{
    const {camera,controls,gl}=window.reviewRoot();
    window.exteriorPose={position:camera.position.toArray(),target:controls.target.toArray(),fov:camera.fov};
    window.exited=false;
    window.backObserver=new MutationObserver(()=>{
      const t=JSON.parse(gl.domElement.dataset.commercialMapCameraTransition||'{}');
      if(t.source==='interior-return'&&t.status==='completed')window.exited=true;
    });
    window.backObserver.observe(gl.domElement,{attributes:true,attributeFilter:['data-commercial-map-camera-transition']});
  },{capture:true,once:true}));
  await click(trigger);
  const before=await page.evaluate(()=>window.exteriorPose);
  await back.waitFor();
  await page.waitForTimeout(1450);
  const points=await page.evaluate(()=>{
    const s=window.reviewRoot(),rect=s.gl.domElement.getBoundingClientRect();
    const p=s.camera.position.clone(),mat=s.camera.matrix.clone(),hits=[];
    const regional=s.scene.getObjectByName('Santa Rosa • cenário regional');
    if(regional?.visible) throw new Error('Exterior visible inside');
    s.scene.traverseVisible(obj=>{
      if(!obj.isInstancedMesh||!obj.__r3f?.handlers?.onClick||obj.count<2) return;
      for(let i=0;i<obj.count;i++) {
        obj.getMatrixAt(i,mat);
        p.setFromMatrixPosition(mat).applyMatrix4(obj.matrixWorld).project(s.camera);
        if(Math.abs(p.x)>.9||Math.abs(p.y)>.9||Math.abs(p.z)>1) continue;
        const x=rect.left+(1+p.x)*rect.width/2,y=rect.top+(1-p.y)*rect.height/2;
        if(document.elementFromPoint(x,y)===s.gl.domElement)hits.push({x,y,rank:p.x*p.x+p.y*p.y});
      }
    });
    return hits.sort((a,b)=>a.rank-b.rank).slice(0,8);
  });
  assert(points.length,'Módulos ausentes '+code);
  const close=page.getByRole('button',{name:'Fechar detalhes do módulo',exact:true});
  for(const {x,y} of points) {
    if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    if(await close.waitFor({timeout:900}).then(()=>true,()=>false))break;
  }
  const module=await close.locator('xpath=ancestor::*[@aria-label][1]').getAttribute('aria-label');
  await page.waitForTimeout(300);
  await page.screenshot({path:path.join(folder,'J-'+code+'-modulo.png')});
  await click(close);
  assert(await back.isVisible());
  await click(back);
  await back.waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.exited);
  await page.evaluate(()=>window.backObserver.disconnect());
  await ready(page);
  const after=await snapshot(page);
  assert(!before.ultra||await page.evaluate(()=>window.reviewRoot().scene.getObjectByName('Santa Rosa • cenário regional')?.visible));
  const delta=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const position=delta(before.position,after.position),target=delta(before.target,after.target);
  if(code==='B5') await page.screenshot({path:path.join(folder,'J-'+code+'-retorno.png')});
  await dismiss(page);
  return {code,n,module,position,target,from:before.position,to:after.position,zoom:[before.fov,after.fov],visible:points.length};
}

function rings(tables) {
  const byId=new Map(tables.map_entities.map(e=>[e.id,e.public_identifier]));
  return tables.map_entity_geometries.filter(g=>byId.get(g.entity_id)?.startsWith('Q-'))
    .map(g=>({code:byId.get(g.entity_id),points:g.geometry.coordinates[0].slice(0,-1)}));
}

async function project(page, shapes) {
  return page.evaluate(shapes=>{
    const {camera,gl}=window.reviewRoot(),rect=gl.domElement.getBoundingClientRect();
    const v=camera.position.clone();
    return shapes.map(({code,points})=>{
      const center=[0,1].map(i=>points.reduce((acc,p)=>acc+p[i],0)/points.length);
      const pixels=[center,...points].map(p=>{
        v.set(p[0],.16,p[1]).project(camera);
        return [rect.left+(v.x+1)*rect.width/2,rect.top+(1-v.y)*rect.height/2];
      });
      return {code,pixels};
    });
  },shapes);
}

async function lot(page,table,folder,touch) {
  const {pixels}=(await project(page,rings(table))).find(s=>s.code==='Q-D-01');
  const [x,y]=pixels[0];
  const el=await page.evaluate(([x,y])=>{
    const {gl}=window.reviewRoot();
    window.clicked=window.sheetAt=0;
    gl.domElement.addEventListener('pointerdown',()=>{ window.clicked=performance.now(); },{once:true});
    const obs=new MutationObserver(()=>{
      if(!window.clicked||!/Lote 0?1.*Quadra D/i.test(document.querySelector('.commercial-map-details-panel h2')?.textContent??''))return;
      obs.disconnect();
      requestAnimationFrame(()=>{window.sheetAt=performance.now()-window.clicked;});
    });
    obs.observe(document.body,{childList:true,subtree:true});
    return document.elementFromPoint(x,y)===gl.domElement;
  },[x,y]);
  assert(el,'Centro coberto '+[x,y]);
  if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  await page.waitForFunction(()=>window.sheetAt>0,null,{timeout:6000});
  const card=page.locator(panelClass);
  const title=await card.locator('h2').first().innerText();
  assert.match(title,/Lote 0?1.*Quadra D/i);
  const details=card.getByRole('button',{name:'Expandir detalhes do lote'});
  if (await details.isVisible()) {
    await page.screenshot({path:path.join(folder,'I-resumo.png')});
    await details.tap();
  }
  await card.getByText(/1\.000,00/).first().waitFor();
  await ready(page);
  await page.screenshot({path:path.join(folder,'I-ficha.png')});
  await card.getByRole('button',{name:/Fechar/}).last().click();
  return {point:[x,y],title,latency:await page.evaluate(()=>window.sheetAt)};
}

async function gesture(page,touch) {
  const {x,y,width,height}=await page.locator('canvas[data-commercial-map-ready]').first().boundingBox();
  const cx=x+width*.8,cy=y+height*.54;
  await page.evaluate(()=>{
    const {camera,gl,scene}=window.reviewRoot(),p=camera.matrixWorld.clone();
    const old=scene.onAfterRender;
    gl.domElement.addEventListener('pointerdown',()=>{
      const t=performance.now();
      scene.onAfterRender=function(...args) {
        old.apply(this,args);
        if(!camera.matrixWorld.equals(p)) {
          scene.onAfterRender=old;
          requestAnimationFrame(()=>{window.elapsed=performance.now()-t;});
        }
      };
    },{once:true});
  });
  if(touch) {
    const cdp=await page.context().newCDPSession(page);
    const point=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:cx+dx,y:cy+dx*.3,id:1}]});
    await point('touchStart',0);
    for(let i=1;i<=5;i++)await point('touchMove',i*4);
    await point('touchEnd',0);
    await cdp.detach();
  } else {
    await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+21,cy+6,{steps:5});await page.mouse.up();
  }
  await page.waitForFunction(()=>window.elapsed>0,null,{timeout:4000});
  await ready(page);
  const zoom=await snapshot(page);
  if(!touch) {
    await page.mouse.wheel(0,-94);
    await page.waitForTimeout(650);
    await ready(page);
  }
  const after=await snapshot(page);
  if(!touch)assert.notDeepEqual(zoom.position,after.position);
  return {latency:await page.evaluate(()=>window.elapsed),before:zoom.position,after:after.position,dpr:[zoom.dpr,after.dpr]};
}

async function scenario(port,inventory,folder,width,height,profile) {
  const touch=width<=844;
  fs.mkdirSync(folder,{recursive:true});
  const {page,close,tables,errors,fixture}=await setup(port,inventory,{viewport:{width,height},isMobile:touch,hasTouch:touch});
  const result={width,height,profile,touch,errors,pavilions:[]};
  page.setDefaultTimeout(8500);
  try {
    await ready(page);
    const shapes=rings(tables);
    // Mobile initially has no segment drawer. Opening layers docks it once
    // even on the control revision. Hold the panel state constant in both runs.
    if(touch) {
      const layer=await layers(page);
      await layer.getByRole('button',{name:'Fechar painel'}).click();
      await ready(page);
    }
    const a=await project(page,shapes);
    if(profile==='ultra') await enter(page);
    await ready(page);
    const b=await project(page,shapes);
    result.projection={lots:a.length,vertices:a.reduce((n,v)=>n+v.pixels.length,0),
      maxPx:Math.max(...a.flatMap((shape,i)=>shape.pixels.map(([x,y],j)=>Math.hypot(x-b[i].pixels[j][0],y-b[i].pixels[j][1]))))};
    console.log(width,height,'projection',result.projection);
    assert(result.projection.maxPx<.01,'Mudança de projeção');
    result.start=await steady(page);
    if(process.env.ONLY!=='interior') {
      result.gesture=await gesture(page,touch);
      result.lot=await lot(page,tables,folder,touch);
      console.log(width,height,result.lot);
      await ready(page);
    }
    const subset=process.env.PAVILIONS?.split(',') || (width===1366?codes:[touch?'B8':'B5']);
    if(process.env.ONLY!=='lot') for(const code of subset) {
      const p=await inspectPavilion(page,tables,code,folder,touch);
      result.pavilions.push(p);
      console.log(width,height,p);
      assert(p.position<.05 && p.target<.05);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(fixture.mutations,[]);
    if(profile==='ultra') {
      const panel=await layers(page);
      await ui(panel).selectOption('detail');
      await page.waitForTimeout(500);
      result.after=await steady(page);
      assert(!result.after.region);
    }
  } catch(error) {
    result.failure=error.message;
    await page.screenshot({path:path.join(folder,'failure.png')});
    throw error;
  } finally {
    fs.writeFileSync(path.join(folder,'functional.json'),JSON.stringify(result,null,2));
    await close();
  }
}
async function main() {
  const [port,inventory,out,profile='ultra']=process.argv.slice(2);
  const sizes=(process.env.SIZES||'1366x768,390x844,844x390,1920x1080').split(',');
  for(const size of sizes)await scenario(port,inventory,path.join(out,size),...size.split('x').map(Number),profile);
}
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={ready,search,inspectPavilion,lot,project,rings,dismiss,gesture};

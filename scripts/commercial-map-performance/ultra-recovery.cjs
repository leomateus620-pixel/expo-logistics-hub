// Faults are confined to this browser context. Fixture never contacts a real API.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setup, layers, snapshot } = require('./ultra-views.cjs');
const { mode, ordinary, ui, progress, ordinaryBeforeOptIn, steady, exclusive } = require('./ultra-lifecycle.cjs');
const { lot } = require('./ultra-functional.cjs');

async function main() {
  const [port,inventory,out]=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const { page,fixture,tables,errors,close }=await setup(port,inventory,{reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  const report={errors,passed:[],stages:{}};
  const pass=(name,stats={})=>{
    report.passed.push(name);
    report.stages[name]=stats;
    console.log('OK',name);
  };
  async function mapReady() {
    await page.waitForFunction(()=>window.reviewRoot() && window.reviewRoot().gl.domElement.dataset.commercialMapHydration==='complete'
      && !document.querySelector('[data-map-boot]'),null,{timeout:60000});
  }
  const phase=async name=>page.locator(progress+'[data-phase="'+name+'"]').waitFor({state:'attached'});
  const active=()=>page.waitForFunction(()=>window.reviewRoot()?.gl.domElement.dataset.ultraState==='active');
  const fault=kind=>page.evaluate(kind=>{window.fault=kind;},kind);
  const off=async()=>{
    await page.waitForFunction(()=>!window.reviewRoot()?.gl.domElement.dataset.ultraState);
    const s=await steady(page);
    assert.equal(s.region,false);
    return s;
  };
  try {
    let panel=await ordinaryBeforeOptIn(page),select=ui(panel);
    pass('no-prefetch');
    await page.evaluate(()=>{
      const fetch=window.fetch;
      window.events=[];
      window.fetch=async(input,init)=>{
        const url=new URL(input instanceof Request?input.url:input,location.href);
        if(!url.pathname.startsWith('/maps/ultra-realistic/'))return fetch(input,init);
        const file=url.pathname.split('/').pop(),scenario=window.fault;
        const e={file,scenario};
        window.events.push(e);
        init?.signal?.addEventListener('abort',()=>{e.aborted=true;},{once:true});
        if(scenario==='hold'&&file.startsWith('manifest.')){
          // Simulate a late response even after the transport has been cancelled.
          const result=await fetch(input,{...init,signal:undefined});
          await new Promise(resolve=>{window.release=resolve;});
          return result;
        }
        if(scenario==='missing'&&file.startsWith('terrain.'))return new Response('',{status:404});
        if(scenario==='offline')throw new TypeError('Offline');
        if(scenario==='sector'&&file.startsWith('sector-')&&!window.badSector) {
          window.badSector=file;
          return new Response('',{status:503});
        }
        const response=await fetch(input,init);
        if(scenario==='corrupt'&&file.startsWith('city.')) {
          const bytes=new Uint8Array(await response.arrayBuffer());
          bytes[1024]^=8;
          return new Response(bytes);
        }
        return response;
      };
    });
    await fault('hold');
    await select.selectOption(mode);
    await page.waitForFunction(()=>!!window.release);
    await phase('preparing');
    assert.equal((await steady(page)).region,false);
    await page.screenshot({path:path.join(out,'preparing.png')});
    const cancel=panel.getByRole('button',{name:'Cancelar'});
    await cancel.focus();
    await page.keyboard.press('Enter');
    await phase('inactive');
    const cancelled=await off();
    assert.equal(await select.inputValue(),ordinary);
    assert(await page.evaluate(()=>window.events.some(e=>e.scenario==='hold'&&e.aborted)));
    pass('cancel-keyboard',cancelled);
    await fault('sector');
    await select.selectOption(mode);
    await page.evaluate(()=>window.release());
    await active();
    const degraded=await snapshot(page);
    assert.equal(degraded.metrics.failed,1);
    assert.match(await panel.locator(progress).innerText(),/resolução reduzida/);
    assert((await steady(page)).region);
    pass('late-response-and-one-sector',degraded.metrics);
    await select.selectOption(ordinary);
    await off();
    for(const name of ['offline','missing','corrupt']) {
      await fault(name);
      await select.selectOption(mode);
      await phase('recovery');
      assert.equal(await select.inputValue(),ordinary);
      assert.equal((await snapshot(page)).health.status,'ready');
      if(name==='corrupt')await page.screenshot({path:path.join(out,'failure.png')});
      pass(name,await off());
    }
    await fault('ok');
    await panel.getByRole('button',{name:'Tentar novamente'}).click();
    await active();
    pass('retry',await steady(page));
    await select.selectOption(ordinary);
    await off();

    // Compile cancellation is synchronized with the first actual optional program.
    await page.evaluate(()=>{
      const gl=window.reviewRoot().gl;
      const old=gl.compile;
      gl.compile=function(...args){
        const result=old.apply(this,args);
        if(args[0].children.some(node=>node.material?.name==='RegionalTerrain')){
          gl.compile=old;
          window.startedCompile=true;
          document.querySelector('.commercial-map-ultra-progress button')?.click();
        }
        return result;
      };
    });
    await select.selectOption(mode);
    await page.waitForFunction(()=>window.startedCompile);
    await phase('inactive');
    pass('cancel-at-compile',await off());
    await page.evaluate(()=>{
      const ctx=window.reviewRoot().gl.getContext(),old=ctx.shaderSource;
      ctx.shaderSource=function(shader,source) {
        if(source.includes('void projectRegion(vec3 metres)')){
          ctx.shaderSource=old;
          window.brokenProgram=true;
          return old.call(this,shader,source+'\n @intentionally_invalid');
        }
        return old.call(this,shader,source);
      };
    });
    await select.selectOption(mode);
    await page.waitForFunction(()=>window.brokenProgram);
    await phase('recovery');
    pass('failed-shader',await off());
    await select.selectOption(ordinary);
    await off();

    await page.evaluate(()=>{window.release=null;});
    await fault('hold');
    await select.selectOption(mode);
    await page.waitForFunction(()=>!!window.release);
    const before=await snapshot(page);
    const c=page.locator('canvas[data-engine]').first();
    const r=await c.boundingBox();
    await page.mouse.move(r.x+240,r.y+319);await page.mouse.down();
    await page.mouse.move(r.x+292,r.y+321,{steps:8});await page.mouse.up();
    await page.locator('[data-commercial-map-control="light-clock"]:visible').first().click();
    await page.waitForTimeout(750);
    await fault('ok');
    const current=await snapshot(page);
    assert.notDeepEqual(before.position,current.position);
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      window.release();
    });
    await page.waitForTimeout(1300);
    assert.equal((await steady(page)).region,false);
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await active();
    const after=await snapshot(page);
    assert(Math.hypot(...current.position.map((n,i)=>n-after.position[i]))<.01);
    assert.equal(await page.locator('[data-commercial-map-control="light-clock"]:visible').first().getAttribute('data-light'),'dawn');
    pass('change-view-light-and-simulated-background',{before:before.position,preparing:current.position,after:after.position});
    if(!await panel.isVisible())panel=await layers(page);
    select=ui(panel);
    for(let i=0;i<3;i++){
      await select.selectOption(ordinary);
      await select.selectOption(mode);
    }
    await active();
    const state=await steady(page);
    assert(state.region);
    pass('rapid-switch',state);

    const ext=await page.evaluate(()=>{
      const gl=window.reviewRoot().gl.getContext();
      const loss=gl.getExtension('WEBGL_lose_context');
      if(!loss)return false;
      gl.canvas.addEventListener('webglcontextlost',()=>{
        window.contextFault=true;
        setTimeout(()=>loss.restoreContext(),350);
      },{once:true});
      loss.loseContext();
      return true;
    });
    if(ext) {
      await page.waitForFunction(()=>window.contextFault);
      await page.waitForTimeout(1700);
      await mapReady();
      await page.waitForFunction(()=>!window.reviewRoot().gl.getContext().isContextLost());
      await page.waitForTimeout(400);
      pass('restored-context',await off());
      if(!await panel.isVisible())panel=await layers(page);
      await ui(panel).selectOption(mode);
      await active();
      pass('retry-after-restore',await steady(page));
    }
    // Reload while active, retaining only the ordinary local preference.
    await page.reload({waitUntil:'domcontentloaded'});
    await mapReady();
    await page.waitForTimeout(1100);
    panel=await layers(page);
    assert.equal(await ui(panel).inputValue(),ordinary);
    const names=await page.evaluate(()=>performance.getEntriesByType('resource').map(x=>x.name));
    assert.deepEqual(names.filter(u=>exclusive.test(u)),[]);
    pass('reopen',await off());
    await panel.getByRole('button',{name:'Fechar painel'}).click();
    await page.waitForTimeout(750);
    pass('commercial-sheet-after-reload',await lot(page,tables,out,false));
    assert.deepEqual(fixture.mutations,[]);
    assert.deepEqual(errors,[]);
  } catch(error) {
    report.error=error.message;
    await page.screenshot({path:path.join(out,'unexpected.png')});
    throw error;
  } finally {
    fs.writeFileSync(path.join(out,'recovery.json'),JSON.stringify(report,null,2));
    await close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});

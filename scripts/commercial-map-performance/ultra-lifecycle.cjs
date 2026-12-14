// Run against a production build with VITE_COMMERCIAL_MAP_DIAGNOSTICS=true.
// Report native presentation boundaries separately from JavaScript readiness.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setup, layers, snapshot, pose, views } = require('./ultra-views.cjs');
const exclusive = /\/(maps\/ultra-realistic\/|assets\/ultra(?:Park-|Assets\.worker-))/;
const mode = 'ultra-realistic';
const ordinary = 'detail';
const progress = '.commercial-map-ultra-progress';
const sizes = s => ({ textures:s.textures, geometries:s.geometries, programs:s.programs, frame:s.frame });
const ui = panel => panel.getByRole('combobox',{name:'Qualidade'});

async function ordinaryBeforeOptIn(page) {
  const panel = await layers(page);
  const q = ui(panel);
  assert.deepEqual(await q.locator('option').allTextContents(),['Automática','Fluidez','Detalhe','Ultra Realista']);
  await q.focus();
  await q.hover();
  for (const option of ['auto','fluidity','detail']) {
    await q.selectOption(option);
    await page.waitForTimeout(700);
    assert.equal(await q.inputValue(),option);
  }
  await page.waitForTimeout(1000);
  const loaded = await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name));
  assert.deepEqual(loaded.filter(url=>exclusive.test(url)),[]);
  return panel;
}

// Optional instrumented stress pass, never used for the product captures or
// the regular timings. Vary the final coefficients per sample to defeat a
// machine-wide graphics compiler cache, even with a fresh browser profile.
async function forceMisses(page) {
  await page.evaluate(()=>{
    const ctx=window.reviewRoot().gl.getContext();
    const source=ctx.shaderSource;
    let enabled=false;
    document.addEventListener('change',e=>{
      enabled=e.target.value==='ultra-realistic';
    },true);
    ctx.shaderSource=function(shader,code) {
      const t=window.measureUltra;
      if(enabled && t?.start && !t.done && /void main/.test(code)) {
        const fragment=code.includes('#define gl_FragColor');
        const target=fragment?'gl_FragColor.rgb':code.includes('gl_Position')?'gl_Position.xy':'';
        if(target) {
          t.testFactor??=(1+(.5-Math.random())*.002).toFixed(9);
          const last=code.lastIndexOf('}');
          code=code.slice(0,last)+'\n'+target+'*='+t.testFactor+';\n'+code.slice(last);
        }
      }
      return source.call(this,shader,code);
    };
  });
}

async function installTimer(page) {
  return page.evaluate(() => {
    const {gl,scene}=window.reviewRoot();
    const c=gl.domElement;
    let status;
    const prev=scene.onAfterRender,begin=scene.onBeforeRender;
    const t=window.measureUltra={};
    scene.onBeforeRender=function(...args) {
      begin.apply(this,args);
      if (!t.start || t.frameStart || !['active','refining'].includes(c.dataset.ultraState)) return;
      t.frameStart=performance.now()-t.start;
      t.linked=gl.info.programs.length;
    };
    const observer=new PerformanceObserver(records=>{
      for(const q of records.getEntries()) if(t.start && q.startTime>=t.start) t.longTasks.push([q.startTime-t.start,q.duration]);
    });
    observer.observe({entryTypes:['longtask']});
    scene.onAfterRender=function(...args) {
      prev.apply(this,args);
      if (!t.start || t.submitted || !['active','refining'].includes(c.dataset.ultraState)) return;
      t.submitted=performance.now()-t.start;
      t.cpuFirstFrame=t.submitted-t.frameStart;
      t.newPrograms=gl.info.programs.length-t.linked;
      requestAnimationFrame(()=>{ t.presented=performance.now()-t.start; });
    };
    document.addEventListener('change', event=>{
      if(event.target.value!=='ultra-realistic') return;
      Object.keys(t).forEach(k=>delete t[k]);
      status=document.querySelector('.commercial-map-ultra-progress');
      phases.disconnect();
      phases.observe(status,{attributes:true,childList:true,characterData:true,subtree:true});
      t.start=performance.now();
      t.longTasks=[];
      t.progressGaps=[];
      let last=t.start;
      const sample=()=>{
        if(t.done)return;
        const now=performance.now();
        if(now-last>33)t.progressGaps.push([Math.round(now-t.start),Math.round(now-last)]);
        last=now;
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
      t.storage=window.storageSnapshot?.(gl.getContext(),true);
      t.stages=[];
      t.requestsBefore=performance.getEntriesByType('resource').length;
    },true);
    const phases=new MutationObserver(()=>{
      if(!t.start) return;
      const phase=status.dataset.phase;
      const message=status.textContent;
      t.stages.push([phase,message,performance.now()-t.start]);
      if(phase==='preparing'&&!t.dom) {
        t.dom=performance.now()-t.start;
        requestAnimationFrame(()=>{ t.feedback=performance.now()-t.start; });
      }
      if(phase==='active'&&!t.active) {
        t.active=performance.now()-t.start;
        requestAnimationFrame(()=>{ t.done=performance.now()-t.start; });
      }
    });
    const debug=gl.getContext().getExtension('WEBGL_debug_renderer_info');
    const gpu=debug && gl.getContext().getParameter(debug.UNMASKED_RENDERER_WEBGL);
    return {gpu,ua:navigator.userAgent,cores:navigator.hardwareConcurrency,ram:navigator.deviceMemory};
  });
}

async function stats(page) {
  return page.evaluate(()=>{
    const t=window.measureUltra;
    const all=performance.getEntriesByType('resource').slice(t.requestsBefore);
    const assets=[];
    const api=[];
    for (const r of all) {
      const p=new URL(r.name).pathname;
      if (/^\/(maps\/ultra-realistic\/|assets\/ultra)/.test(p))
        assets.push({name:p.split('/').pop(),wire:r.transferSize,encoded:r.encodedBodySize,start:r.startTime-t.start,end:r.responseEnd-t.start});
      if (/^\/(rest|functions)\//.test(p)) api.push(p);
    }
    const essential=assets.filter(a=>!a.name.startsWith('sector-'));
    const sum = a => a.reduce((n,r)=>n+r.wire,0);
    return {...t,transferred:sum(assets),core:sum(essential),assets,api};
  });
}

async function steady(page) {
  const s=await snapshot(page);
  const counts=await page.evaluate(()=>{
    const { scene,gl }=window.reviewRoot();
    const region=scene.getObjectByName('Santa Rosa • cenário regional');
    let meshes=0, sceneNodes=0;
    scene.traverse(node=>{sceneNodes++;if(node.isMesh)meshes++});
    return {region:Boolean(region),meshes,sceneNodes,storage:window.storageSnapshot?.(gl.getContext()),canvases:[...document.querySelectorAll('canvas')].map(el=>({
        primary:el===gl.domElement,engine:el.dataset.engine,kind:el.parentNode.className,
        size:[el.width,el.height],visible:el.checkVisibility(),
      })),
      renderer:gl.domElement.dataset.commercialMapShaderError,heap:performance.memory?.usedJSHeapSize};
  });
  assert.equal(counts.canvases.filter(c=>c.primary || c.engine?.includes('three')).length,1);
  assert.equal(counts.renderer,undefined);
  assert.equal(s.health.status,'ready');
  return {...sizes(s),...counts};
}

async function rest(page,ms=1600) {
  return page.evaluate(async duration=>{
    const {internal,scene,gl}=window.reviewRoot();
    const result={frames:0,sceneDraws:0,rendererCalls:0,duration};
    // gl.info.render.frame includes nested render targets. Count complete
    // R3F frames and the map's scene separately.
    const stop=internal.subscribe({current:()=>result.frames++},-.38,scene.__r3f.root);
    const old=scene.onAfterRender;
    scene.onAfterRender=function(...args){result.sceneDraws++; old.apply(this,args);};
    const start=gl.info.render.frame;
    await new Promise(r=>setTimeout(r,duration));
    result.rendererCalls=gl.info.render.frame-start;
    stop();
    scene.onAfterRender=old;
    return result;
  },ms);
}

async function lifecycle(port,inventory,out) {
  const reducedMotion=process.env.REDUCED==='1'?'reduce':'no-preference';
  const rain=process.env.RAIN!=='0';
  const instrument=process.env.STORAGE==='1'?require('./ultra-storage.cjs'):undefined;
  const {browser,page,close,fixture,errors}=await setup(port,inventory,{reducedMotion,rain,instrument});
  const cdp=await page.context().newCDPSession(page);
  const network=process.env.NETWORK==='25';
  const cycles=Number(process.env.CYCLES||20);
  const data={ browser:browser.version(),revision:process.env.MAP_QA_REVISION,network:network?'25Mbps 60ms':'loopback',
    errors,cycles:[],rain,reducedMotion,gpu:null,viewport:page.viewportSize()};
  fs.mkdirSync(out,{recursive:true});
  const save=()=>fs.writeFileSync(path.join(out,'lifecycle.json'),JSON.stringify(data,null,2));
  try {
    const panel=await ordinaryBeforeOptIn(page);
    data.unrequested=0;
    const q=ui(panel);
    if(process.env.POSE) await pose(page, views.find(v=>v[0]===process.env.POSE));
    await page.waitForTimeout(1350);
    data.stress=process.env.STRESS==='1';
    data.river=process.env.RIVER==='1';
    if(data.stress) await forceMisses(page);
    data.gpu=await installTimer(page);
    data.base=await steady(page);
    data.rest=await rest(page);
    const initial=await snapshot(page);
    Object.assign(data,{position:initial.position,target:initial.target,lens:initial.lens,rect:initial.rect,dpr:initial.dpr,tier:initial.tier});
    await cdp.send('Network.enable');
    if(network) await cdp.send('Network.emulateNetworkConditions',{
      offline:false,latency:60,downloadThroughput:25e6/8,uploadThroughput:10e6/8,connectionType:'wifi',
    });
    for(let i=0;i<cycles;i++) {
      await page.evaluate(()=>performance.clearResourceTimings());
      if (network && process.env.COLD==='1') await cdp.send('Network.clearBrowserCache');
      await q.selectOption(mode);
      await page.waitForFunction(()=>window.measureUltra?.done&&window.measureUltra?.presented,null,{timeout:30000});
      await page.waitForTimeout(130);
      const sample=await stats(page);
      if(data.river) {
        await panel.getByRole('button',{name:/334°/}).click();
        await page.waitForFunction(()=>{
          const m=JSON.parse(window.reviewRoot().gl.domElement.dataset.ultraMetrics||'{}');
          return m.valleyTiles===9 && m.banks===2 && m.lensFrames>0 && m.lensBytes>3000000;
        });
        await page.waitForTimeout(450);
      }
      const a=await steady(page);
      assert(a.region);
      sample.activeScene=a;
      sample.metrics=(await snapshot(page)).metrics;
      if (!i || i===cycles-1) {
        await page.waitForTimeout(1200);
        sample.rest=await rest(page);
        sample.idleFrames=sample.rest.frames;
        if (!i&&!data.stress) await page.screenshot({path:path.join(out,'active.png')});
      }
      if(data.river) await layers(page);
      await q.selectOption(ordinary);
      await page.waitForFunction(()=>!window.reviewRoot().gl.domElement.dataset.ultraState);
      await page.waitForTimeout(260);
      if(process.env.GC==='1') await cdp.send('HeapProfiler.collectGarbage');
      sample.after=await steady(page);
      assert(!sample.after.region);
      data.cycles.push(sample);
      save();
      console.log('cycle',i+1,...[sample.feedback,sample.presented,sample.done].map(Math.round),
        sample.core,sample.after.geometries,sample.after.textures,sample.after.programs,sample.idleFrames??'');
    }
    const tails=data.cycles.slice(1).map(x=>x.after);
    if(tails.length>1) for(const key of ['textures','geometries','programs','sceneNodes']) {
      assert.equal(tails.at(-1)[key],tails[0][key],key);
    }
    if (reducedMotion==='reduce' && !rain) assert.equal(data.cycles.at(-1).idleFrames,0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(fixture.mutations,[]);
  } finally {
    save();
    await close();
  }
}
if(require.main===module) lifecycle(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1});
module.exports={mode,ordinary,exclusive,ui,progress,ordinaryBeforeOptIn,installTimer,steady,stats};

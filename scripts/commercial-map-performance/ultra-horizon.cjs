// The two main bearings use the real panel and CameraRig. The optional
// sweep moves only the QA camera and checks all town directions. No writes.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { PNG } = require('pngjs');
const { setup, layers, snapshot } = require('./ultra-views.cjs');
const { ready } = require('./ultra-functional.cjs');
const { ui } = require('./ultra-lifecycle.cjs');
const files = 'public/maps/ultra-realistic/';
const index = fs.readdirSync(files).find(s => /^manifest\..+\.json$/.test(s));
const { axes, horizon, scale } = JSON.parse(fs.readFileSync(path.join(files,index)));

function direction(x,z) {
  const [e,n]=axes.map(([a,b])=>a*x+b*z);
  return (Math.atan2(e,n)*180/Math.PI+360)%360;
}

async function read(page) {
  return page.evaluate(()=>{
    const { camera,controls,gl } = window.reviewRoot();
    const root = document.querySelector('.park-horizon');
    const box = node => {
      const b=node.getBoundingClientRect();
      return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,
        over:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.tagName};
    };
    return {
      eye: camera.position.toArray(),target:controls.target.toArray(),
      distance:camera.position.distanceTo(controls.target),max:controls.maxDistance,
      pitch:controls.getPolarAngle(),fov:camera.fov,offset:camera.view?.offsetY || 0,
      lens:box(root.querySelector('.horizon-optics')),
      key:box(root.querySelector('.horizon-key')),
      magnification: root.querySelector('.horizon-optics').innerText,
      metrics:JSON.parse(gl.domElement.dataset.ultraMetrics||'{}'),
      ui:root.offsetHeight>0, panel:root.querySelector('figcaption').innerText,
      names:[...root.querySelectorAll('.horizon-label')].filter(n=>n.offsetHeight)
        .map(n=>({name:n.querySelector('strong').textContent,...box(n)})),
      banks:[...root.querySelectorAll('.horizon-bank')].map(n=>({name:n.querySelector('strong').textContent,...box(n)})),
      renderer:gl.domElement.getBoundingClientRect().toJSON(),
      health:gl.domElement.dataset.ultraState,
    };
  });
}

function assertLayout(result,pair) {
  assert(result.ui);
  assert(result.distance <= result.max+.001);
  assert(Math.hypot(result.target[0],result.target[2])<.01,'inside park');
  assert.equal(result.fov,38);
  const banks=result.banks;
  assert(banks[0].bottom<banks[1].top);
  assert.deepEqual(banks.map(b=>b.name),['Argentina','Brasil']);
  const names=result.names.map(b=>b.name);
  for (const name of pair) assert(names.includes(name),name+' missing '+names.join(' / '));
  const boxes=[...banks,...result.names];
  for (const [i,a] of boxes.entries()) {
    assert.equal(a.over,'CANVAS',a.name+' obstructed');
    assert(a.left>=0 && a.right<=result.renderer.width && a.top>=0 && a.bottom<=result.renderer.bottom);
    for (const b of boxes.slice(i+1)) assert(a.right<=b.left||a.left>=b.right||a.top>=b.bottom||a.bottom<=b.top,
      'overlap '+a.name+' and '+b.name);
  }
}

async function scan(page) {
  return page.evaluate(async({cities,axes})=>{
    const root=window.reviewRoot(), store=root.scene.__r3f.root;
    const {camera:c, controls:o}=root;
    const p=c.position.clone(), target=o.target.clone();
    let dx,dz;
    const release=root.internal.subscribe({current:()=>{
      c.position.set(-dx*240,76,-dz*240);
      o.target.set(0,0,0);
      c.lookAt(o.target);
      c.updateMatrixWorld(true);
    }},-.45,store);
    const found=new Set(), results=[];
    const bearings=[...Array.from({length:121},(_,i)=>i*3),...cities.map(k=>{
      const [east,north]=axes.map(([a,b])=>a*k.x+b*k.z);
      return Math.atan2(east,north)*180/Math.PI;
    })];
    try {
      for(const az of bearings){
        const s=Math.sin(az*Math.PI/180), a=Math.cos(az*Math.PI/180);
        dx=s*axes[0][0]+a*axes[1][0];
        dz=s*axes[0][1]+a*axes[1][1];
        root.invalidate(2);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const labels=[...document.querySelectorAll('.horizon-label')].filter(n=>n.offsetWidth);
        let overlap=false;
        const measured=labels.map(n=>n.getBoundingClientRect());
        for(const [i,b] of measured.entries()) for(const t of measured.slice(i+1)) {
          if (b.left<t.right && b.right>t.left && b.top<t.bottom && b.bottom>t.top) overlap=true;
        }
        const names=labels.map(n=>n.querySelector('strong').textContent);
        names.forEach(n=>found.add(n));
        results.push({az,overlap,names, ...(overlap && {rects:measured.map(b=>[b.left,b.top,b.right,b.bottom])})});
      }
    } finally {
      release(); c.position.copy(p); o.target.copy(target); o.update(); root.invalidate(2);
    }
    return {results,missing:cities.filter(q=>!found.has(q.name)).map(q=>q.name)};
  },{cities:horizon.cities,axes});
}

// Differential check using the same pose and framebuffer. Temporarily remove
// only the distant, depth-tested channel in the test page. No diagnostic
// shader nor forced camera position is present in the shipped application.
async function isolate(page, {lens,key}) {
  const change=async off=>{
    await page.evaluate(off=>{
      const root=window.reviewRoot();
      const mat=root.scene.getObjectByName('RegionalTerrain-0-0-0').material;
      if(!window.normalRiver)window.normalRiver=mat.fragmentShader;
      mat.fragmentShader=off ? window.normalRiver.replace('float channel = coverage;','float channel = 0.;') : window.normalRiver;
      mat.needsUpdate=true;
      root.invalidate(4);
    },off);
    await page.waitForTimeout(360);
    return PNG.sync.read(await page.screenshot());
  };
  const one=await change(false), dry=await change(true), two=await change(false);
  const main={pixels:0,peak:0,rows:new Set()}, glass={pixels:0,peak:0,rows:new Set()};
  for(let i=0;i<one.data.length;i+=4){
    const y=Math.floor(i/4/one.width);
    const x=i/4%one.width;
    const inside=b=>x>=b.left && x<b.right && y>=b.top && y<b.bottom;
    const frame=inside(lens)?glass:main;
    if(frame===main && (inside(key)||y>one.height*.5)) continue;
    const colors=[i,i+1,i+2];
    if(colors.some(k=>Math.abs(one.data[k]-two.data[k])>1)) continue;
    const delta=Math.max(...colors.map(k=>Math.abs(dry.data[k]-two.data[k])));
    if(delta<3) continue;
    frame.rows.add(y); frame.pixels++;frame.peak=Math.max(frame.peak,delta);
  }
  return {pixels:main.pixels,peak:main.peak,rows:[...main.rows],optics:{...glass,rows:[...glass.rows]}};
}

async function assertPanel(panel) {
  const viewport = panel.locator('[data-radix-scroll-area-viewport]').first();
  const bounds = await viewport.evaluate(v => [v.clientWidth,v.scrollWidth]);
  assert(bounds[1]<=bounds[0]+1,'panel overflow '+bounds.join(' / '));
  const inputs = panel.locator('.commercial-map-park-preferences :is(select,button)');
  assert.equal(await inputs.count(),9);
  for(const input of await inputs.all()){
    await input.scrollIntoViewIfNeeded();
    const sample=await input.evaluate(node=>{
      const b=node.getBoundingClientRect();
      const viewport=node.closest('[data-radix-scroll-area-viewport]').getBoundingClientRect();
      const covered=[.15,.5,.85].some(x=>!node.contains(document.elementFromPoint(b.x+b.width*x,b.y+b.height*.5)));
      return {name:node.getAttribute('aria-label') || node.innerText.slice(0,18),covered,
        clipped:b.left<viewport.left || b.right>viewport.right || b.top<viewport.top-1 || b.bottom>viewport.bottom+1};
    });
    assert(!sample.covered&&!sample.clipped,JSON.stringify(sample));
  }
  return {width:bounds[0],scrollWidth:bounds[1],controls:await inputs.count()};
}

async function scenario(port,inventory,out,width,height) {
  const touch=width<1000;
  const {page,errors,close,fixture}=await setup(port,inventory,{viewport:{width,height},isMobile:touch,hasTouch:touch,
    reducedMotion:'reduce',rain:false});
  const report={width,height,touch,errors,shots:[]};
  const failure=process.env.VALLEY_FAILURE==='1';
  const missing = process.env.RIVER_FAILURE;
  const opticalFailure = missing==='riparian' || missing==='optics';
  if (missing) {
    assert.ok(['riparian','optics','uruguai'].includes(missing));
    report.missing = missing;
    await page.route(`**/maps/ultra-realistic/${missing}.*`,route=>route.fulfill({status:404,body:''}));
  }
  if (failure) {
    await page.route('**/maps/ultra-realistic/valleys.*.bin',route=>route.fulfill({status:404,body:''}));
  }
  const shot=name=>page.screenshot({path:path.join(out,width+'-'+name+'.png')});
  try {
    const panel=await layers(page);
    await ui(panel).selectOption('ultra-realistic');
    await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.ultraState==='active');
    assert.equal(await page.locator('.park-horizon:visible').count(),0);
    await page.waitForTimeout(400);
    report.menu=await assertPanel(panel);
    await panel.getByRole('button',{name:/334°/}).scrollIntoViewIfNeeded();
    await shot('menu');
    for(const [a,pair] of [[328,['Porto Mauá','Alba Posse']],[286,['Porto Vera Cruz','Panambí']],[334,[]],[292,[]]]) {
      if(a!==328) await layers(page);
      const button=panel.getByRole('button',{name:new RegExp(a+'°')});
      if(touch)await button.tap();else await button.press('Enter');
      await ready(page);
      await page.locator('.horizon-key:visible').waitFor({timeout:8000});
      await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.ultraState==='active');
      if(width>=1000 && a===328) {
        await page.waitForFunction(({failure,opticalFailure})=>{
          const m=JSON.parse(window.reviewRoot().gl.domElement.dataset.ultraMetrics||'{}');
          return (opticalFailure ? m.lensFallback : m.banks===2) && (failure?m.valleyFallback:m.valleyTiles===9);
        },{failure,opticalFailure},{timeout:10000});
      }
      await page.waitForTimeout(300);
      const result=await read(page);
      result.heading=direction(-result.eye[0],-result.eye[2]);
      result.height=result.eye[1]/scale;
      report.shots.push(result);
      await shot(a);
      assertLayout(result,pair);
      assert.equal(result.health,'active');
      assert.ok(result.panel.includes(missing==='uruguai'?'Margens':'Vista aérea'));
      assert(Math.abs(result.heading-a)<.01);
      assert(result.panel.includes(a+'°'));
      if(width===1366 || width===1920){
        assert.equal(result.metrics.valleyTiles,failure?0:9);
        assert.equal(result.metrics.valleyFallback,failure);
        assert.equal(result.metrics.lensFallback,opticalFailure);
        assert.equal(result.metrics.banks,opticalFailure?0:2);
        assert.ok(result.magnification.includes('×'));
        const stable=await read(page);
        assert.equal(stable.metrics.lensFrames,result.metrics.lensFrames);
        result.water=await isolate(page,result);
        if(!failure) assert.ok(result.water.optics.pixels>0,'contrast in the telescope');
      }
      const label=result.names[0] || result.key;
      const x=(label.left+label.right)/2,y=(label.top+label.bottom)/2;
      if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
      await page.waitForTimeout(230);
      assert.equal(await page.locator('.commercial-map-details-panel:visible').count(),0);
      console.log(width,a,result.names.map(k=>k.name).join(', '),result.water?.pixels,result.water?.optics.pixels);
    }
    if(width===1366 && process.env.SWEEP) {
      report.sweep=await scan(page);
      console.log('Missing labels:',report.sweep.missing);
      assert(!report.sweep.results.some(r=>r.overlap));
      assert.deepEqual(report.sweep.missing,[]);
    }
    if (process.env.TOWNS) {
      report.cities=[];
      const chosen = process.env.TOWNS==='all' ? horizon.cities : horizon.cities.filter(c=>process.env.TOWNS.split(',').includes(c.name));
      for(const city of chosen) {
        await layers(page);
        const option = panel.getByRole('combobox',{name:'Cidade no horizonte'});
        assert.equal(await option.locator('option').count(),horizon.cities.length);
        await option.selectOption(String(horizon.cities.indexOf(city)));
        const orient=panel.getByRole('button',{name:'Girar a vista para '+city.name,exact:true});
        if(touch)await orient.tap();else await orient.press('Enter');
        await ready(page);
        const view=await read(page);
        const heading=direction(-view.eye[0],-view.eye[2]);
        const residual=Math.abs(heading-direction(city.x,city.z));
        report.cities.push({town:city.name,heading,residual,distance:view.distance,names:view.names.map(i=>i.name)});
        assert(residual<.005,city.name+' heading '+heading);
        assert(Math.hypot(view.target[0],view.target[2])<.01 && view.distance<=view.max+.001);
        const label=view.names.find(i=>i.name===city.name);
        assert(label,city.name+' missing '+report.cities.at(-1).names);
        assert.equal(label.over,'CANVAS',city.name+' covered by '+label.over);
        if(['Santa Rosa','Panambí Kilómetro 8','Giruá','Santo Ângelo','Três de Maio'].includes(city.name))await shot(city.name);
      }
      console.log('City buttons',report.cities.length);
    }
    await layers(page);
    await panel.getByRole('switch',{name:'Cidades e fronteira'}).click();
    await page.locator('.park-horizon').waitFor({state:'hidden'});
    const before=await snapshot(page);
    await ui(panel).selectOption('detail');
    await page.waitForFunction(()=>!document.querySelector('.park-horizon'));
    await ready(page);
    const after=await snapshot(page);
    report.canvases=await page.locator('canvas:visible').evaluateAll(nodes=>nodes.map(n=>[n.dataset.engine,n.className,n.width,n.height]));
    assert.equal(report.canvases.filter(c=>c[0]).length,1);
    report.exitDrift=Math.max(...after.position.map((x,i)=>Math.abs(x-before.position[i])));
    assert(report.exitDrift<.001);
    assert.deepEqual(errors,[]);assert.deepEqual(fixture.mutations,[]);
  } catch (e) {
    await shot('failure');report.failure=String(e);throw e;
  } finally {
    fs.writeFileSync(path.join(out,width+'.json'),JSON.stringify(report,null,2));
    await close();
  }
}

async function main(){
  const [port,inventory,out]=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  for(const dims of (process.env.SIZES||'1366x768,390x844,844x390,1920x1080').split(',')){
    await scenario(port,inventory,out,...dims.split('x').map(Number));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

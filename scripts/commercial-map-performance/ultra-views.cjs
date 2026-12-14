// Loopback only. Use the real management route, local account and sanitized geometry.
// Diagnostic poses run after controls and before drawing. No instrumentation in the app.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium, webkit } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { install } = require('../internal-ground/fixture.cjs');

const views = [
  ['B-avenida', [9.7,.299,26.69],[5.8,.57,24.05]],
  ['B-esquina', [-14,.299,18.44],[-8,.49,20.5]],
  // The initial [12.8, .299, 26.3] was inside the A3 booth. Keep the raw
  // control in the baseline archive, use free space on its street side.
  ['B-portao', [14.45,.299,28.42],[12.76,.395,26.03]],
  ['A-geral', [2,123,108],[0,0,-13]],
  ['C-casa', [11.85,1.5,17.8],[15.22,.56,15.25]],
  ['C-b3', [-10,.33,26.12],[-7,.59,24.15]],
  ['C-b6', [2.2,.59,26.5],[4.25,.63,24.4]],
  ['D-arvoredo', [-14.05,.3,12.25],[-14,.64,6.2]],
  ['D-bosque', [-34.25,.30,20.87],[-24,.28,20.2]],
  ['D-rural', [32,5,-22],[50,1,-33]],
  ['E-buenos-aires', [-27,6.5,0],[-39,1,-3.4]],
  // Bearings to the mean of packed roofs inside the respective IBGE 2022
  // urban footprints. Common distance, lens and altitude for visual density.
  ['F-gloria', [44.2632,15,-8.1098],[-36.3942,1,6.668]],
  ['F-centro', [40.0061,15,20.6036],[-32.8939,1,-16.9408]],
  ['F-timbauva', [19.1808,15,40.7075],[-15.7709,1,-33.4706]],
  ['G-rodovia', [-40,14,-9],[45,1,27]],
  ['G-campo', [-10,21,-18],[54,1,-24]],
  ['H-horizonte', [-49,10.1,-32],[1,1.4,0]],
  ['H-alta', [-2,86,16],[-137,1,-132]],
  ['I-lotes', [1,8,24],[4,.12,13]],
];
// Additional photo-facing checks. B-avenida and the original rear views
// are deliberately retained. Their orientation is different from the photos.
const fronts = [
  // Asphalt y=.034 m.u. at this station. (.289-.034)/.15 = 1.70 m.
  ['B-pedestre',[9.7,.289,26.69],[5.8,.56,24.05]],
  ['B-rotula',[-37.3,9.8,28.86],[-46,.08,25.86]],
  ['B-rotula-baixa',[-42.5,.49,26.45],[-48,.27,26.08]],
  ['C-corredor-b11',[10.14,.35,16.65],[9.76,.47,19.77]],
  ['G-paraguai',[4,18,-34],[7,0,-90]],
  ['F-quadras',[-39,9.4,7.4],[-78,.83,35]],
  ['F-tuparendi',[-34,23,21],[-65,.83,16]],
  ['G-rural',[22,21,-21],[42,.83,-96]],
  ['C-frente-b3',[-9.47,.39,15.32],[-9.41,.64,18.72]],
  ['C-janelas-b3',[-5.94,.39,15.12],[-6.51,.59,18.63]],
  ['C-frente-b6',[3.85,.39,15.31],[4.26,.68,17.73]],
  ['C-frente-b11',[11.62,.46,14.52],[9.61,.95,19.2]],
  ['C-frente-b1',[-12.23,.42,12.36],[-15.17,.94,15.34]],
  ['C-frente-b5',[-.57,.39,15.78],[.27,.69,17.76]],
  ['C-frente-b4',[-2.74,.42,14.91],[-2.34,.69,17.85]],
  ['C-floricultura',[-1,.39,-9.84],[-1,.61,-13.43]],
  ['E-atracoes',[-30.57,1.77,-.9],[-38,1.19,-3]],
  ['D-copas',[-24.55,.35,20.58],[-26,1.85,16.46]],
  ['B-sarjeta',[-2.02,.29,27.28],[3.4,.39,28.47]],
];
async function pose(page, view) {
  const [name, position, target] = view;
  await page.evaluate(({position, target,shift}) => {
    const root = window.reviewRoot();
    if (!window.releasePose) {
      const store = root.scene.__r3f.root;
      window.releasePose = root.internal.subscribe({ current: ({camera, controls}) => {
        camera.position.fromArray(window.take.position);
        controls.target.fromArray(window.take.target);
        camera.lookAt(controls.target);
        camera.updateMatrixWorld(true);
      }}, -.45, store);
    }
    window.take = { position, target };
    root.camera.fov = 38;
    root.camera.zoom = 1;
    root.camera.clearViewOffset();
    if (shift) {
      const {width,height}=root.size;
      root.camera.setViewOffset(width,height,0,height*shift,width,height);
    }
    root.camera.updateProjectionMatrix();
    root.invalidate(3);
  }, { position, target, shift:view[3] });
  await page.waitForTimeout(name.startsWith('az-') ? 160 : 530);
}
async function layers(page) {
  const trigger = page.locator('[data-commercial-map-control="layers"]:visible').first();
  if (!await trigger.isVisible()) await page.getByRole('button', {name:'Mais controles do mapa'}).click();
  await trigger.click();
  const panel = page.locator('.commercial-map-layer-panel:visible');
  await panel.waitFor();
  return panel;
}
async function enter(page) {
  const panel = await layers(page);
  const choice = panel.getByRole('combobox', {name:'Qualidade'});
  assert.equal(await choice.inputValue(), 'detail');
  await choice.selectOption('ultra-realistic');
  await page.waitForFunction(() => document.querySelector('canvas')?.dataset.ultraState === 'active', null, { timeout: 60000 });
  await panel.getByRole('button',{name:'Fechar painel'}).click();
  await page.waitForTimeout(500);
}
async function setup(port, inventory, options={}) {
  assert(/^\d+$/.test(port));
  const { prepareTables, instrument, rain = true, ...contextOptions } = options;
  const tables = JSON.parse(fs.readFileSync(inventory));
  tables.commercial_map_user_preferences = [{
    quality:'detail', appearance:'warm-natural', rain_enabled:rain, night_enabled:true, hydrology_enabled:true,
  }];
  if (prepareTables) prepareTables(tables);
  const browser = process.env.ENGINE === 'webkit'
    ? await webkit.launch({ headless:true })
    : await chromium.launch({ channel:'chrome', headless:true });
  const viewport = options.viewport || {width:1366, height:768};
  const ctx = await browser.newContext({ viewport, deviceScaleFactor:1, serviceWorkers:'block', ...contextOptions });
  if (instrument) await ctx.addInitScript(instrument);
  const fixture = await install(ctx, tables, {network:true});
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error' && /THREE|shader|WebGL/i.test(e.text())) errors.push(e.text().slice(0,800)); });
  await ctx.addInitScript(() => {
    performance.setResourceTimingBufferSize(5000);
    const scenes = [];
    const inspector = window.__THREE_DEVTOOLS__ = new EventTarget();
    inspector.addEventListener('observe', e => { if (e.detail.isScene) scenes.push(new WeakRef(e.detail)); });
    window.reviewRoot = () => scenes.map(item => item.deref()?.__r3f?.root?.getState())
      .find(s => s?.controls && s.gl.domElement.isConnected);
  });
  async function close() { await browser.close(); fixture.close(); }
  try {
    await page.goto('http://127.0.0.1:' + port + '/mapa-comercial', {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.reviewRoot() && document.querySelector('canvas')?.dataset.commercialMapHydration === 'complete'
      && !document.querySelector('[data-map-boot]'), null, {timeout:90000});
    const collapse = page.getByRole('button',{name:'Recolher painel do mapa',exact:true}).first();
    if (await collapse.isVisible()) await collapse.click();
    await page.waitForTimeout(900);
    return {browser,page,fixture,errors,tables,close};
  } catch (e) { await close(); throw e; }
}
async function snapshot(page) {
  return page.evaluate(() => {
    const {gl,camera,controls,scene} = window.reviewRoot(), d=gl.domElement.dataset;
    const {x,y,width,height} = gl.domElement.getBoundingClientRect();
    const light = scene.getObjectByName('CommercialMapPhysicalSunriseSky')?.material.uniforms;
    return { position:camera.position.toArray(), target:controls.target.toArray(), quaternion:camera.quaternion.toArray(),
      fov:camera.fov, near:camera.near, far:camera.far, lens:camera.projectionMatrix.toArray(),
      viewport:[innerWidth,innerHeight], rect:[x,y,width,height], dpr:gl.getPixelRatio(), buffer:[gl.domElement.width,gl.domElement.height],
      health:JSON.parse(d.commercialMapRenderHealth), tier:JSON.parse(d.commercialMapExecution).tier,
      inventory:JSON.parse(d.commercialMapExecution).inventory, night:light?.nightBlend?.value, rain:light?.rainBlend?.value,
      light:light?.sunriseProgress?.value, gpu:window.__commercialMapRuntimeDiagnostics?.capture()?.gpuRenderer,
      calls:gl.info.render.calls, triangles:gl.info.render.triangles, programs:gl.info.programs.length,
      textures:gl.info.memory.textures, geometries:gl.info.memory.geometries, frame:gl.info.render.frame,
      ultra:d.ultraState, metrics:d.ultraMetrics && JSON.parse(d.ultraMetrics) };
  });
}
function circle(height,n) {
  const tilt = height>30 ? -.24 : height>1 ? -.14 : .05;
  const a=(n+29.804)*Math.PI/180;
  return ['az-'+height+'-'+n,[14.18,height,26.55],[14.18+12*Math.cos(a),height+12*tilt,26.55+12*Math.sin(a)]];
}
// Additional orbit at the actual hard limit. Match the desktop river
// preset's lens and pitch, keeping the same ground target all around.
function limitOrbit(distance,n) {
  const a=n*Math.PI/180+Math.atan2(.49705758,.86771756);
  const radius=distance*Math.cos(.43);
  return ['limite-'+n,[-radius*Math.cos(a),.52+distance*Math.sin(.43),-radius*Math.sin(a)],[0,.52,0],-.376];
}
function azimuths(maxDistance) {
  const list=[];
  for (const height of [.299,16,86]) for(let n=0;n<=360;n+=30) list.push(circle(height,n));
  if(maxDistance) for(let n=0;n<=360;n+=30) list.push(limitOrbit(maxDistance,n));
  return list;
}
async function main() {
  const [port,inventory,out,profile] = process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const {page,browser,errors,fixture,close} = await setup(port,inventory);
  const report={revision:process.env.MAP_QA_REVISION,profile,browser:browser.version(),errors,views:[]};
  try {
    if (profile==='ultra') await enter(page);
    const maximum = await page.evaluate(()=>window.reviewRoot().controls.maxDistance);
    assert(Number.isFinite(maximum) && maximum>0);
    report.maximum=maximum;
    let list = process.env.RINGS ? [...views,...azimuths(maximum)] : views;
    if (process.env.FRONTS) list=list.concat(fronts);
    if (process.env.SHOTS) list=list.filter(([name])=>new RegExp(process.env.SHOTS).test(name));
    for(const view of list) {
      await pose(page,view);
      if(profile==='ultra') {
        await page.waitForFunction(()=>window.reviewRoot().gl.domElement.dataset.ultraState==='active');
        await page.waitForTimeout(90);
      }
      const s = await snapshot(page);
      const name = view[0];
      await page.screenshot({path:path.join(out,name+'.png')});
      report.views.push({name,...s});
      assert.ok(s.position.every((n,i)=>Math.abs(n-view[1][i])<1e-5),name+' pose '+s.position);
      assert.equal(s.health.status,'ready');
      console.log(name,s.calls,s.triangles,s.tier,s.ultra);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(fixture.mutations,[]);
  } finally {
    fs.writeFileSync(path.join(out,'views.json'),JSON.stringify(report,null,2));
    await close();
  }
}
if (require.main === module) main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={setup,views,fronts,circle,limitOrbit,azimuths,pose,snapshot,layers,enter};

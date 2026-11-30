// Fixed-camera 3D preview in the real Gastronomia UI on the loopback review server.
// GASTRO_MAP_SNAPSHOT may supply a read-authorized cartographic RPC response.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {readFile}=require('node:fs/promises');
const assert=require('node:assert/strict');
const path=require('node:path');
const {useSceneSnapshot}=require('./dashboard-chart-fixture.cjs');
const output=path.resolve('docs/evidence/gastronomia-operacao');
const base='http://127.0.0.1:4188/comissoes/gastronomia/';
const mapRegion={name:'Mapa dos pontos de alimentação',includeHidden:true};
const sceneSelector='[data-gastro-scene="3d"]';
async function probe(page,blocked=false){
  await page.addInitScript(disabled=>{
    const owner=window.parent!==window&&window.parent.location.origin===location.origin?window.parent:window;
    const shared=owner.__gastroGl??{contexts:new Map(),primitives:new WeakMap(),losses:0};
    owner.__gastroGl=shared;window.__gastroGl=shared;
    const {contexts,primitives}=shared;
    for(const prototype of [window.WebGLRenderingContext?.prototype,window.WebGL2RenderingContext?.prototype]){
      if(!prototype)continue;
      for(const method of ['drawArrays','drawArraysInstanced','drawElements','drawElementsInstanced']){
        const draw=prototype[method];if(!draw)continue;
        prototype[method]=function(...args){
          if(args[0]===this.TRIANGLES){
            const count=method.startsWith('drawArrays')?args[2]:args[1];
            const instances=method.endsWith('Instanced')?args[args.length-1]:1;
            primitives.set(this,(primitives.get(this)||0)+Math.floor(count/3)*instances);
          }
          return draw.apply(this,args);
        };
      }
    }
    if(window.parent===window)window.addEventListener('message',e=>{
      if(e.origin===location.origin&&e.data?.channel==='gastronomia-park-preview-v1'&&e.data.type==='rendered')window.__gastroLastFrame=e.data.payload;
    });
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...options){
      if(!['webgl2','webgl','experimental-webgl'].includes(kind))return original.call(this,kind,...options);
      if(disabled)return null;
      const context=original.call(this,kind,...options);
      if(context&&!contexts.has(this)){
        contexts.set(this,context);
        this.addEventListener('webglcontextlost',()=>window.__gastroGl.losses++);
      }
      return context;
    };
  },blocked);
}
async function mockCartography(page,source){
  const state={calls:0,sceneCalls:0,pages:[],changed:null,denied:false};
  page.on('request',r=>{if(r.url().endsWith('/gastro_map_scene'))state.sceneCalls++;});
  await useSceneSnapshot(page);
  if(!source){page.on('request',r=>{if(r.url().endsWith('/gastro_map_page'))state.calls++;});return state;}
  await page.route('**/__gastro_review/gastro_map_page',route=>{
    const {p_offset,p_limit}=route.request().postDataJSON();state.calls++;state.pages.push(page.url());
    const points=source.points.slice(p_offset,p_offset+p_limit).map(p=>p.id===state.changed?{...p,name:'Ponto revisado QA'}:p);
    return route.fulfill({json:state.denied?{data:null,error:{message:'Sem acesso'}}:{data:{...source,points},error:null}});
  });
  return state;
}
async function frameMatrix(stage){
  const matrix=await stage.evaluate(el=>el.dataset.camera??el.querySelector('[data-camera]')?.dataset.camera);
  assert.ok(matrix?.length>12,'câmera real expõe o enquadramento calculado');return matrix;
}
async function renderedPixels(page,canvas){
  // Screenshots exercise the composited WebGL framebuffer even when preserveDrawingBuffer=false.
  await canvas.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  // Camera comparison excludes the independent marker layer, focus and hover.
  // A fresh composite after scrolling prevents sampling the previous viewport tile.
  const capture={animations:'disabled',style:'[data-gastro-marker-layer]{visibility:hidden!important}'};
  await canvas.screenshot(capture);
  const png=(await canvas.screenshot(capture)).toString('base64');
  return page.evaluate(async base64=>{
    const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();
    const thumb=document.createElement('canvas');thumb.width=72;thumb.height=54;
    const ctx=thumb.getContext('2d');ctx.drawImage(img,0,0,72,54);
    const pixels=ctx.getImageData(0,0,72,54).data;
    const colors=new Set(),samples=[];let light=0;
    for(let i=0;i<pixels.length;i+=4){
      const [r,g,b]=pixels.subarray(i,i+3);light+=0.2126*r+0.7152*g+0.0722*b;
      colors.add([r>>4,g>>4,b>>4].join('/'));samples.push(r,g,b);
    }
    return {samples,colors:colors.size,meanLight:light/(72*54)};
  },png);
}
async function controls(page,canvas,width){
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();
  const {x,y}=await canvas.evaluate(el=>{
    const b=el.getBoundingClientRect();
    for(const fy of [.35,.48,.63,.77])for(const fx of [.25,.38,.52]){
      const x=b.x+b.width*fx,y=b.y+b.height*fy;
      if(!document.elementFromPoint(x,y)?.closest('button'))return {x,y};
    }
    throw Error('Nenhum trecho livre do parque para arrastar.');
  });
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+box.width*.3,y+box.height*.2,{steps:13});await page.mouse.up();
  await page.mouse.move(x,y);await page.mouse.wheel(0,-175);
  for(const k of ['ArrowLeft','ArrowUp','+','-'])await page.keyboard.press(k);
  if(width===360){
    await canvas.scrollIntoViewIfNeeded();
    const b=await canvas.boundingBox();const cx=b.x+b.width*.5,cy=b.y+b.height*.5;
    const client=await page.context().newCDPSession(page);
    const touch=(type,...xs)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((dx,id)=>({x:cx+dx,y:cy,id,radiusX:4,radiusY:4}))});
    await touch('touchStart',-20,20);await touch('touchMove',-48,48);await touch('touchEnd');await client.detach();
  }
  await page.mouse.move(1,1);await canvas.scrollIntoViewIfNeeded();
}
async function checkPaintedPins(stage,source,phase) {
  const stats=await stage.evaluate((el,points)=>{
    const frame=window.__gastroLastFrame,canvas=el.querySelector('canvas'),c=canvas.getBoundingClientRect();
    const result={width:innerWidth,pins:0,represented:0,projected:frame.positions.filter(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1).length,outside:[],projection:[],frameWidth:frame.width,canvasWidth:c.width};
    const seen=Object.fromEntries(points.map(p=>[p.id,p]));
    const camera=frame.camera.split(',').map(Number),[left,right,top,bottom]=camera.slice(-4);
    for(const position of frame.positions){
      const p=seen[position.id];
      if(Array.isArray(p?.marker)){
        const nx=(p.marker[0]-left)/(right-left),ny=(p.marker[2]+top)/(top-bottom);
        if(Math.abs(nx-position.x)*c.width>1||Math.abs(ny-position.y)*c.height>1)result.projection.push([p.name,'mundo',nx,ny,position]);
      }
    }
    for(const button of el.querySelectorAll('button[aria-pressed]')){
      const b=button.getBoundingClientRect();
      const ink=button.querySelector('span').getBoundingClientRect(),name=button.getAttribute('aria-label');
      for(const [type,rect] of [['controle',b],['rótulo',ink]])
        if(rect.x<c.left-1||rect.y<c.top-1||rect.right>c.right+1||rect.bottom>c.bottom+1)result.outside.push([name,type]);
      const x=(b.x+b.width/2-c.left)/c.width,y=(b.y+b.height/2-c.top)/c.height;
      if(!frame.positions.some(p=>Math.abs(x-p.x)*c.width<2&&Math.abs(y-p.y)*c.height<2))result.projection.push([name,'DOM',x,y]);
      result.represented+=Number(name.match(/(\d+) ponto/)?.[1])||0;
      result.pins++;
    }
    return result;
  },source?.points||[]);
  if(!phase.startsWith('logo após')){
    assert.ok(stats.pins>0,phase+' mostra marcadores');
    assert.equal(stats.represented,stats.projected,phase+' representa todos os pontos projetados');
    if(source)assert.equal(stats.projected,source.points.length,phase+' cobre todos os pontos da consulta');
  }
  assert.deepEqual(stats.outside,[],phase+' controles e rótulos dentro do canvas '+JSON.stringify(stats));
  assert.deepEqual(stats.projection,[],phase+' projeção no canvas '+JSON.stringify(stats));
  return stats;
}
async function resizeJourney(page,stage,map,canvas,source) {
  const sizes=[];
  for(const width of [1440,768,360]){
    await page.setViewportSize({width,height:width===360?800:960});
    const immediate=await checkPaintedPins(stage,source,'logo após redimensionar para '+width);
    await stage.locator('button[aria-pressed]').first().waitFor({timeout:3000});
    await checkPaintedPins(stage,source,'primeira camada visível em '+width);
    await page.waitForFunction(()=>{
      const f=window.__gastroLastFrame,c=document.querySelector('[data-gastro-scene] canvas')?.getBoundingClientRect();
      return c&&f&&Math.abs(f.width-c.width)<=1&&Math.abs(f.height-c.height)<=1;
    });
    const settled=await checkPaintedPins(stage,source,'redimensionamento estabilizado em '+width);
    const pixels=await renderedPixels(page,canvas);
    assert.ok(pixels.colors>25&&pixels.meanLight>65&&pixels.meanLight<245);
    sizes.push([width,immediate.pins,settled.pins]);
  }
  const during=await frameMatrix(stage);
  await go(page,base+'fornecedores?dia=2028-05-01');await map.waitFor({state:'hidden'});
  await go(page,base+'dashboard?dia=2028-05-01');await map.waitFor();
  await stage.locator('button[aria-pressed]').first().waitFor({timeout:3000});
  await checkPaintedPins(stage,source,'Voltar ao painel');
  assert.equal(await frameMatrix(stage),during);
  console.log('Resize sem recarga, pinos no canvas (largura/inicial/estabilizado)',sizes);
}
async function go(page,where){
  // The isolated review entry mounts the real provider and router for /comissoes.
  await page.evaluate(to=>{history.pushState({},'',to);dispatchEvent(new PopStateEvent('popstate'));},where);
}
async function capture(map,width,selected){
  if(width===768)return;
  await map.scrollIntoViewIfNeeded();
  const name=selected?'mapa-aereo-'+width:'mapa-inicial-1440';
  await map.screenshot({path:path.join(output,name+'.jpg'),type:'jpeg',quality:88,animations:'disabled'});
}
(async()=>{
 const source=process.env.GASTRO_MAP_SNAPSHOT?JSON.parse(await readFile(process.env.GASTRO_MAP_SNAPSHOT,'utf8')):null;
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [360,768,1440]){
    const context=await browser.newContext({viewport:{width,height:width===360?800:960},hasTouch:width===360,locale:'pt-BR',reducedMotion:'reduce'});
    const page=await context.newPage();page.setDefaultTimeout(30000);
    try{
      await probe(page);const state=await mockCartography(page,source);
      await page.goto(base+'fornecedores?dia=2028-05-01');
      await page.getByRole('heading',{level:1,name:'Fornecedores'}).waitFor();
      const map=page.getByRole('region',mapRegion);
      await go(page,base+'dashboard?dia=2028-05-01');await map.waitFor();
      const stage=map.locator(sceneSelector);
      await stage.locator('canvas').waitFor();
      await page.waitForFunction(s=>document.querySelector(s)?.dataset.state==='ready',sceneSelector);
      assert.match(await stage.getAttribute('aria-label'),/câmera fixa/i);
      const canvas=stage.locator('canvas');
      await canvas.evaluate(el=>{
        window.__gastroCheckedCanvas=el;window.__gastroCheckedGL=window.__gastroGl.contexts.get(el);
        window.__gastroCheckedFrame=document.querySelector('iframe[title="Renderização da maquete do parque"]');
      });
      assert.ok(await page.evaluate(()=>Boolean(window.__gastroCheckedGL&&!window.__gastroCheckedGL.isContextLost())));
      const style=await canvas.evaluate(el=>{const values=[];while(el){const s=getComputedStyle(el);values.push([Number(s.opacity),s.filter]);el=el.parentElement;}return values;});
      assert.ok(style.every(([o,f])=>o===1&&f==='none'),'canvas e ancestrais exibidos integralmente');
      const callsAtFirstFrame=state.calls;
      const before=await frameMatrix(stage);
      if(width===1440&&source)await capture(map,width,false);
      await page.mouse.move(1,1);await page.waitForLoadState('networkidle');
      const initial=await renderedPixels(page,canvas);
      assert.ok(initial.colors>=25&&initial.meanLight>65,'modelo colorido e iluminado: '+initial.colors+' cores, luminância '+initial.meanLight);
      const triangles=await page.evaluate(()=>window.__gastroGl.primitives.get(window.__gastroCheckedGL)||0);
      assert.ok(triangles>20,'geometria do parque desenhada no WebGL: '+triangles+' triângulos');
      await controls(page,canvas,width);assert.equal(await frameMatrix(stage),before);
      const after=await renderedPixels(page,canvas);
      const delta=after.samples.reduce((total,x,i)=>total+Math.abs(x-initial.samples[i]),0)/after.samples.length;
      assert.ok(delta<3,'mesma cena após interações: variação média RGB '+delta);
      const selector=map.getByRole('combobox',{name:/Localizar ponto/});
      const available=await selector.locator('option').allTextContents();
      if(source)assert.equal(available.length,source.points.length+1);
      const mark=stage.getByRole('button',{pressed:false}).first();
      await mark.focus();await mark.press('Enter');
      const details=map.getByRole('list',{name:'Pontos selecionados'});
      await details.getByRole('link',{name:'Ficha do ponto'}).first().waitFor();
      const id=await selector.locator('option').evaluateAll(opts=>opts.find(o=>o.textContent.includes('Alameda'))?.value||opts[1].value);
      await mark.click();
      assert.equal(await mark.evaluate(b=>b.matches(':focus-visible')),false,'seleção por ponteiro sem anel de teclado');
      await selector.click();await selector.selectOption(id);
      assert.equal(await frameMatrix(stage),before);
      assert.equal(await details.locator('a').count(),1);
      assert.match(await details.innerText(),/Marcador individual|Âncora da estrutura|Cobertura da estrutura/);
      await map.getByRole('heading',{level:2}).click();
      if(source)await capture(map,width,true);
      const mapLink=map.getByRole('link',{name:/Abrir mapa/});
      assert.equal(new URL(await mapLink.getAttribute('href'),base).searchParams.get('lote'),id);
      await mapLink.click();await page.waitForURL(url=>url.pathname.endsWith('/mapa-comercial')&&url.searchParams.get('lote')===id);
      await page.goBack();await map.waitFor();
      await details.locator('a').click();await page.waitForURL(url=>url.pathname.endsWith('/locais')&&url.searchParams.get('ponto')===id);
      await page.goBack();await map.waitFor();
      const preserved=await canvas.evaluate(el=>el===window.__gastroCheckedCanvas&&window.__gastroGl.contexts.get(el)===window.__gastroCheckedGL);
      assert.ok(preserved&&!await page.evaluate(()=>window.__gastroCheckedGL.isContextLost()),'mesmos canvas e contexto WebGL após Voltar');
      assert.ok(await page.evaluate(()=>window.__gastroCheckedFrame&&document.querySelector('iframe[title="Renderização da maquete do parque"]')===window.__gastroCheckedFrame));
      assert.equal(await selector.inputValue(),id);assert.equal(await frameMatrix(stage),before);
      assert.equal(state.calls,callsAtFirstFrame,'nenhuma nova consulta por navegar: '+state.pages.join(' → '));
      if(source){
        state.changed=id;await page.evaluate(()=>window.dispatchEvent(new Event('gastro-review-map-revision')));
        await details.getByText('Ponto revisado QA').waitFor();assert.equal(state.calls,callsAtFirstFrame+1);
        assert.equal(await selector.inputValue(),id);assert.equal(await frameMatrix(stage),before);
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(width===360){
        const beforeResize=[state.calls,state.sceneCalls];
        await resizeJourney(page,stage,map,canvas,source);
        assert.deepEqual([state.calls,state.sceneCalls],beforeResize,'resize sem novas leituras de pontos ou cena');
        assert.ok(await page.evaluate(()=>document.querySelector('iframe[title="Renderização da maquete do parque"]')===window.__gastroCheckedFrame&&document.querySelector('[data-gastro-scene] canvas')===window.__gastroCheckedCanvas));
      }
      await go(page,'/comissoes');
      await page.waitForFunction(()=>!window.__gastroCheckedCanvas.isConnected&&window.__gastroCheckedGL.isContextLost());
      console.log(width+'px: '+triangles+' triângulos desenhados, imagem com '+initial.colors+' cores e luminância '+initial.meanLight.toFixed(1)+', delta RGB '+delta.toFixed(2)+', câmera/seleção e contexto preservados, saída liberou WebGL.');
    }finally{await context.close();}
  }
  const fallback=await browser.newPage({viewport:{width:360,height:800},locale:'pt-BR'});
  try{
    await probe(fallback,true);const state=await mockCartography(fallback,source);
    await fallback.goto(base+'dashboard?dia=2028-05-01');
    const map=fallback.getByRole('region',mapRegion);
    const select=map.getByRole('combobox',{name:/Localizar ponto/});
    await select.selectOption({index:1});await map.getByRole('list',{name:'Pontos selecionados'}).waitFor();
    assert.ok(await map.getByRole('link',{name:/Abrir mapa/}).isVisible());
    assert.ok(await fallback.evaluate(()=>window.__gastroGl.contexts.size===0));
    await map.getByText(/indisponível|incompatível|sem suporte|não.*3D/i).first().waitFor({timeout:15000});
    if(source){
      state.denied=true;await fallback.reload();await map.getByRole('alert').waitFor();
      assert.equal(await map.getByRole('combobox').count(),0);
    }
  }finally{await fallback.close();}
  console.log('PASS: fallback sem WebGL com seleção e links, erro de autorização sem pontos.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

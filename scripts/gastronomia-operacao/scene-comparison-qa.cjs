// Renders the running dashboard preview and an independent CommercialMapCanvas with one camera.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {writeFile}=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const {readyMap,useMapSnapshot}=require('./dashboard-chart-fixture.cjs');
const origin='http://127.0.0.1:4188';
const folder=path.resolve('docs/evidence/gastronomia-operacao');
const day='2028-05-01';
function renderer(page) {
  return page.frames().find(f=>f.url().endsWith('/comissoes/gastronomia/maquete-3d'))||page.mainFrame();
}
async function frame(page,lens,op='capture',resolution){
  return renderer(page).evaluate(async({lens,op,resolution})=>{
    const el=window.parent===window?document.querySelector('canvas'):window.parent.document.querySelector('[data-gastro-scene] canvas');
    const t=await import('/scripts/gastronomia-operacao/scene-comparison-tools.ts');
    if(op==='camera')return t.readCamera(el);
    if(op==='advance')t.advanceOfficialFrame(el);
    return t.captureScene(el,lens||t.readCamera(el),resolution);
  },{lens,op,resolution});
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const opts={viewport:{width:1440,height:960},locale:'pt-BR',deviceScaleFactor:1,reducedMotion:'reduce'};
 try{
  const page=await browser.newPage(opts);await useMapSnapshot(page);
  const contextResponse=page.waitForResponse(r=>r.url().endsWith('/gastro_context'));
  await page.goto(origin+'/comissoes/gastronomia/dashboard?dia='+day);
  const project=(await (await contextResponse).json()).data.project_id;
  await readyMap(page);
  const stage=page.locator('[data-gastro-scene="3d"]');
  // Use the same render resolution to compare individual trees, terrain and buildings.
  // The user-facing card at its native width is captured in map-browser-qa.
  await stage.evaluate(el=>{Object.assign(el.style,{width:'800px',minWidth:'800px',maxWidth:'800px',height:'604px',aspectRatio:'auto'});});
  await page.waitForFunction(()=>document.querySelector('[data-gastro-scene="3d"] canvas')?.width>=796);
  const preview=stage.locator('canvas');
  const basis=await frame(page,null,'camera');
  const [w,h]=await preview.evaluate(el=>[el.width,el.height]);
  const ref=await browser.newPage(opts);await useMapSnapshot(ref);
  await ref.goto(origin+'/scripts/gastronomia-operacao/commercial-map-reference.html?width='+w+'&height='+h+'&project='+encodeURIComponent(project));
  const external=ref.locator('canvas').first();await external.waitFor();
  await Promise.all([ref.waitForLoadState('networkidle'),page.waitForLoadState('networkidle')]);
  // Wait until both real scenes have mounted their exterior meshes (including asynchronous assets).
  for(const target of [page,ref]){
    let ready=false;
    // Wait for the commercial environment's native first-frame sunlight and asynchronous materials.
    for(let i=0;i<75;i++){
      const snap=await frame(target,null,target===ref?'advance':'capture');
      if(snap.meshes>200&&snap.groups.urbano>0&&snap.groups.edificios>0&&snap.lights.some(l=>l.name==='DirectionalLight'&&l.intensity>2)){ready=true;break;}
      await target.waitForTimeout(250);
    }
    assert.ok(ready,'As camadas de terreno, vias e edificações precisam estar carregadas.');
    await target.waitForLoadState('networkidle');
  }
  const [candidate,reference]=await Promise.all([frame(page,basis,'capture',[w,h]),frame(ref,basis,'capture',[w,h])]);
  assert.ok(candidate.png.length>20000&&reference.png.length>20000);
  const proof=await browser.newPage({viewport:{width:1456,height:640},deviceScaleFactor:1,locale:'pt-BR'});
  await proof.setContent('<main style="font-family:Inter,system-ui;margin:10px;display:grid;gap:16px;grid-template-columns:1fr 1fr"></main>');
  const metrics=await proof.evaluate(async({reference,candidate})=>{
    const root=document.querySelector('main'),imgs=[];
    for(const [label,src] of [['Mapa Comercial',reference],['Painel da Gastronomia',candidate]]){
      const section=document.createElement('section'),title=document.createElement('h2'),img=new Image();
      title.textContent=label;title.style.cssText='font-size:18px;color:#0c2c48;margin:0 0 6px';
      img.src=src;await img.decode();img.style.cssText='width:100%;display:block;border:1px solid #bcc9d0';
      section.append(title,img);root.append(section);imgs.push(img);
    }
    if(imgs[0].width!==imgs[1].width||imgs[0].naturalWidth!==imgs[1].naturalWidth||imgs[0].naturalHeight!==imgs[1].naturalHeight)throw Error('Resoluções diferentes.');
    const width=imgs[0].naturalWidth,height=imgs[0].naturalHeight;
    const pixels=imgs.map(img=>{const c=document.createElement('canvas');c.width=width;c.height=height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,width,height).data;});
    const regions={periferia:[],centro:[]};
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const outer=x<width*.25||x>width*.75||y<height*.22||y>height*.78;
      regions[outer?'periferia':'centro'].push(4*(y*width+x));
    }
    return Object.fromEntries(Object.entries(regions).map(([label,indices])=>{
      let diff=0,greenA=0,greenB=0,intersection=0,union=0;
      const green=(p,index)=>p[index+1]-p[index]>4&&p[index+1]-p[index+2]>12;
      for(const i of indices){const a=green(pixels[0],i),b=green(pixels[1],i);greenA+=a;greenB+=b;intersection+=a&&b;union+=a||b;
        for(let channel=0;channel<3;channel++)diff+=Math.abs(pixels[0][i+channel]-pixels[1][i+channel]);}
      return [label,{erroRGB:diff/(indices.length*3),verdeReferencia:greenA/indices.length,verdePainel:greenB/indices.length,
        intersecaoVerde:union?intersection/union:1}];
    }));
  },{reference:reference.png,candidate:candidate.png});
  const output={camera:basis,resolucao:[w,h],regioes:metrics,...Object.fromEntries([['comercial',reference],['gastronomia',candidate]].map(([k,v])=>[k,{malhas:v.meshes,grupos:v.groups,triangulos:v.triangles,luzes:v.lights,exposicao:v.exposure,toneMapping:v.tone,materiais:v.materialNames}]))};
  await writeFile(path.join(folder,'maquete-comparacao.json'),JSON.stringify(output,null,2)+'\n');
  await proof.locator('main').screenshot({path:path.join(folder,'maquete-comercial-e-gastronomia.jpg'),type:'jpeg',quality:92});
  const [dx,dy,dz]=basis.direction;
  assert.ok(Math.abs(dx)<0.0002&&Math.abs(dz)<0.0002&&dy<-.99999,'Câmera perpendicular à superfície.');
  const cardCorners=[[-1,1],[1,1],[-1,-1],[1,-1]];
  basis.corners.forEach((corner,i)=>corner.forEach((v,j)=>assert.ok(Math.abs(v-cardCorners[i][j])<.045,'Extensão e orientação da primeira planta.')));
  for(const group of ['bosques','terreno','urbano','edificios']){
    assert.ok(reference.groups[group]>0&&candidate.groups[group]>0,group+' visível');
    assert.ok(candidate.groups[group]>=reference.groups[group]*.95,group+' com cobertura comparável');
  }
  for(const [name,r] of Object.entries(metrics)){
    assert.ok(r.erroRGB<=10,name+' diferença RGB '+r.erroRGB);assert.ok(r.intersecaoVerde>.84,name+' cobertura verde '+r.intersecaoVerde);
  }
  console.log('PASS: mesma câmera perpendicular, escala e orientação da planta; referência comercial real e card com camadas de terreno, bosque, vias e edifícios.',metrics);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

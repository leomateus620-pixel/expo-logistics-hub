// Run against the loopback review app after loading the current SQL migrations.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:4188/comissoes/gastronomia/';
const cut='dia=2028-05-01&periodo=dia';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({locale:'pt-BR',viewport:{width:1440,height:900},reducedMotion:'reduce'});
 try{
  for(const [old,target,param,hash] of [
   ['fichas','consumo',['acao','entregar']],['refeicoes','consumo',['tipo','refeicao']],
   ['devolucoes','consumo',['acao','devolver']],['estoque','distribuicao-bebidas'],
   ['relatorios','dashboard',null,'#relatorios']]){
   await page.goto(base+'locais?'+cut+'&q=Sanduíche');
   await page.getByRole('button',{name:'Ficha do ponto',exact:true}).first().waitFor();
   await page.goto(base+old+'?'+cut);
   await page.waitForURL(u=>u.pathname.endsWith('/'+target)&&(!hash||u.hash===hash));
   function verifyCut(){
    const u=new URL(page.url());assert.equal(u.searchParams.get('dia'),'2028-05-01');assert.equal(u.searchParams.get('periodo'),'dia');
    if(param) assert.equal(u.searchParams.get(param[0]),param[1]);if(hash)assert.equal(u.hash,hash);
   }
   verifyCut();await page.reload();await page.locator('h1').waitFor();verifyCut();
   await page.goBack();await page.getByRole('heading',{name:'Locais',exact:true}).waitFor();
   assert.equal(new URL(page.url()).searchParams.get('q'),'Sanduíche');
  }
  await page.setViewportSize({width:360,height:800});
  await page.getByRole('button',{name:'Abrir menu'}).click();
  await page.getByRole('link',{name:'Locações',exact:true}).last().click();
  assert.equal(new URL(page.url()).searchParams.get('dia'),'2028-05-01');
  await page.goBack();await page.getByRole('button',{name:'Ficha do ponto',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('link',{name:'Energia',exact:true}).click();assert.ok(new URL(page.url()).searchParams.get('ponto'));
  await page.goBack();await dialog.getByRole('link',{name:'Ver no mapa 3D'}).waitFor();
  await dialog.getByRole('button',{name:'Fechar painel'}).click();await dialog.waitFor({state:'hidden'});
  assert.equal(new URL(page.url()).searchParams.get('q'),'Sanduíche');
  await page.waitForFunction(()=>document.activeElement?.textContent?.includes('Ficha do ponto'));
  // Same authenticated local role, with only the optional calendar unset.
  await page.route('**/__gastro_review/gastro_context',async route=>{
    const response=await route.fetch();const payload=await response.json();
    assert.ok(payload.data.project_id);
    await route.fulfill({json:{...payload,data:{...payload.data,starts_on:null,ends_on:null}}});
  });
  await page.goto(base+'locais?periodo=edicao&q=Sanduíche');
  await page.getByRole('button',{name:'Ficha do ponto',exact:true}).click();
  await dialog.getByRole('button',{name:'Vincular operador',exact:true}).click();
  assert.equal(await dialog.getByLabel('Início da responsabilidade').inputValue(),'');
  assert.equal(await dialog.getByLabel('Início da responsabilidade').getAttribute('required'),'');
  console.log('PASS · 5 links antigos com dia/parâmetros, recarga e Voltar; menu móvel com dia, ficha com ponto, busca, foco e energia; edição sem calendário exige data explícita para vincular');
 }catch(error){console.error(page.url(),(await page.locator('body').innerText()).slice(-800));throw error;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

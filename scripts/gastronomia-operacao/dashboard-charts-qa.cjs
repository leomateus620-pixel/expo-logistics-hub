// Run on the loopback review server after the finance and beverage integration journeys.
// All interactions read the isolated fixture. No server records are inserted by this test.
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const { execFileSync }=require('node:child_process');
const { mkdtemp,rm }=require('node:fs/promises');
const os=require('node:os');
const {useMapSnapshot,visualFixtures,readyMap}=require('./dashboard-chart-fixture.cjs');
const path=require('node:path');
const base='http://127.0.0.1:4188/comissoes/gastronomia/';
const folder=path.resolve('docs/evidence/gastronomia-operacao');
const interval='?periodo=intervalo&de=2028-05-01&ate=2028-05-02&dia=2028-05-01';
const mainDay='2028-05-01',supplyDay='2028-05-02';
const cases={
  fornecedores:{match:/Vinculados a ponto\s+1 fornecedor/,filter:'Agrupar fornecedores por',value:'cadastro',after:/A completar\s+1 fornecedor/,scope:'situacao'},
  locacoes:{match:/Alameda de validação\s+0 pontos\s+1 ponto/,filter:'Comparar',value:'valor',after:/789,51/,scope:'estrutura'},
  locais:{match:/Alameda de validação\s+0 pontos\s+1 ponto/,filter:'Comparar',value:'operador',after:/Alameda de validação\s+1 ponto/,scope:'estrutura'},
  energia:{match:/5,5 kWh/,filter:'Medida',value:'valor',after:/7,70\s+R\$\s+7,70/,scope:'ponto'},
  'gastos-por-ponto':{match:/84,40\s+R\$\s+7,70\s+R\$\s+76,70/,filter:'Situação',value:'pagar',after:/76,70/,scope:'ponto'},
  consumo:{match:/8 vales\s+0 vales\s+2 vales/,filter:'Agrupar',value:'dia',after:/01\/05\/2028\s+8 vales/,scope:'dia'},
  'distribuicao-bebidas':{match:/36 un\s+12 un/,filter:'Unidade',value:'L',after:/40 L\s+0 L/,scope:'destino'},
};
const photo=(target,name)=>target.screenshot({type:'jpeg',quality:86,path:path.join(folder,name+'.jpg'),animations:'disabled'});
async function tableMode(card,show){
  const button=card.getByRole('button',{name:/^Ver (tabela|gráfico) de /});
  if((await button.getAttribute('aria-pressed'))!==String(show)){
    await button.focus();
    assert.ok(await button.evaluate(b=>b===document.activeElement));
    await button.press('Enter');
    assert.equal(await button.getAttribute('aria-pressed'),String(show));
  }
}
function keyText(text){return text.normalize('NFC').replace(/\s+/g,' ').trim();}
async function dates(page,from,to,compare){
  const trigger=page.getByRole('button',{name:/Selecionar período/});
  await trigger.focus();await trigger.press('Enter');
  const picker=page.getByRole('dialog');
  await picker.getByRole('button',{name:from===to?'Dia':'Intervalo',exact:true}).click();
  if(from===to)await picker.getByLabel('Dia da feira').fill(from);
  else {await picker.getByLabel('De',{exact:true}).fill(from);await picker.getByLabel('Até',{exact:true}).fill(to);}
  const checkbox=picker.getByRole('checkbox',{name:'Comparar com outro período'});
  await checkbox.setChecked(!!compare);
  if(compare){await picker.getByLabel('Comparar de',{exact:true}).fill(compare[0]);await picker.getByLabel('Comparar até',{exact:true}).fill(compare[1]);}
  await picker.getByRole('button',{name:'Aplicar período'}).press('Enter');
  await picker.waitFor({state:'hidden'});await page.waitForFunction(()=>document.activeElement?.matches('.gastro-period-trigger'));
}
function extractPdf(file){
  if(!process.env.PDF_PYTHON){
    try{return execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});}catch(error){if(error.code!=='ENOENT')throw error;}
  }
  return execFileSync(process.env.PDF_PYTHON||'python3',['-c',
    'import sys; from pypdf import PdfReader; print("\\n".join(page.extract_text(extraction_mode="layout") for page in PdfReader(sys.argv[1]).pages))',file],{encoding:'utf8'});
}
async function pdf(page,dir,name){
  const ready=page.waitForEvent('download');
  await page.getByRole('region',{name:'Relatórios'}).getByRole('button',{name:'Baixar PDF'}).click();
  const file=path.join(dir,name+'.pdf');
  await (await ready).saveAs(file);return keyText(extractPdf(file));
}
(async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'gastro-dashboard-qa-'));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'pt-BR',timezoneId:'America/Sao_Paulo',reducedMotion:'reduce'});
 page.setDefaultTimeout(12000);
 await useMapSnapshot(page);
 const chart=menu=>page.locator('article[data-chart-menu="'+menu+'"]');
 const chartReady=()=>page.waitForFunction(()=>document.querySelectorAll('article[data-chart-menu]').length===7);
 try{
  await page.goto(base+'dashboard'+interval);
  await chartReady();
  for(const [menu,spec] of Object.entries(cases)){
    const c=chart(menu);
    assert.ok(await c.locator('header .gastro-chart-icon svg').isVisible(),menu);
    await c.locator('.recharts-surface').first().waitFor();
    await tableMode(c,true);
    assert.match(keyText(await c.getByRole('table').innerText()),spec.match,menu);
    await c.getByLabel(spec.filter,{exact:true}).selectOption(spec.value);
    assert.match(keyText(await c.getByRole('table').innerText()),spec.after,menu+' filtro');
    const current=page.url();
    const target=c.locator('tbody a').filter({hasText:menu==='fornecedores'?'A completar':''}).first();
    const href=new URL(await target.getAttribute('href'),base);
    assert.equal(href.pathname,'/comissoes/gastronomia/'+menu);assert.ok(href.searchParams.get(spec.scope),menu+' recorte');
    await target.focus();await target.press('Enter');
    await page.waitForURL(u=>u.pathname===href.pathname);
    await page.getByRole('heading',{level:1}).waitFor();
    await page.getByRole('region',{name:'Relatórios'}).waitFor();
    assert.equal(page.url(),href.href);
    await page.reload();await page.locator('h1').waitFor();assert.equal(page.url(),href.href);
    await page.goBack();await chartReady();assert.equal(page.url(),current);
    await tableMode(c,true);assert.match(keyText(await c.getByRole('table').innerText()),spec.after);
    await tableMode(c,false);await c.locator('.recharts-surface').waitFor();
    console.log('Gráfico + teclado + filtro + destino + recarga + Voltar:',menu);
  }
  await page.goto(base+'dashboard'+interval);await chartReady();
  const manager=await pdf(page,dir,'intervalo-gerencial');
  for(const match of [/01\/05\/2028 a 02\/05\/2028/,/Cozinha de validação/,/789,51/,/Âncora da estrutura/,/8 vales/,/5,5 kWh/,/84,40/,/7,70/,/76,70/,/36 un/,/40 L/,/Responsável.*Operadora de validação/])assert.match(manager,match);
  // Same fixtures fall on different dates, allowing the two query scopes to be distinguished.
  await dates(page,mainDay,mainDay,[supplyDay,supplyDay]);
  const query=new URL(page.url()).searchParams;assert.equal(query.get('dia'),mainDay);assert.equal(query.get('compararDe'),supplyDay);
  await page.waitForFunction(()=>document.querySelectorAll('[data-chart-menu="consumo"] .gastro-chart-period').length===2);
  for(const m of Object.keys(cases)){
    const c=chart(m);await tableMode(c,true);
    const position=['locacoes','locais','fornecedores'].includes(m);
    assert.equal(await c.getByRole('table').count(),position?1:2,m);
    if(position)assert.match(await c.locator('footer').innerText(),/posição comercial atual/i);
    else {
      const tables=c.getByRole('table'),primary=keyText(await tables.first().innerText()),other=keyText(await tables.last().innerText());
      if(m==='distribuicao-bebidas'){assert.doesNotMatch(primary,/36 un/);assert.match(other,/36 un/);}
      if(m==='consumo'){assert.match(primary,/8 vales/);assert.doesNotMatch(other,/8 vales/);}
      if(m==='energia'){assert.match(primary,/5,5 kWh/);assert.doesNotMatch(other,/5,5 kWh/);}
      if(m==='gastos-por-ponto'){assert.match(primary,/76,70/);assert.doesNotMatch(other,/76,70/);}
    }
  }
  const comparedPdf=await pdf(page,dir,'comparacao');
  assert.match(comparedPdf,/Utilização de vales · Comparação 02\/05\/2028/);
  assert.match(comparedPdf,/Distribuição física · Comparação 02\/05\/2028.*Auditório de validação 36 un 12 un/);
  const fromOther=chart('distribuicao-bebidas').getByRole('table').last().getByRole('link',{name:'Auditório de validação'});
  const compareHref=new URL(await fromOther.getAttribute('href'),base);
  assert.equal(compareHref.searchParams.get('de'),supplyDay);assert.equal(compareHref.searchParams.get('ate'),supplyDay);
  await fromOther.press('Enter');await page.waitForURL(u=>u.pathname.endsWith('/distribuicao-bebidas'));
  await page.goBack();await chartReady();
  await dates(page,supplyDay,supplyDay,null);
  const daily=await pdf(page,dir,'dia-das-bebidas');
  assert.match(daily,/02\/05\/2028/);assert.match(daily,/36 un/);assert.match(daily,/40 L/);
  assert.doesNotMatch(daily,/R\$\s*76,70/);
  await dates(page,mainDay,supplyDay,null);await chartReady();
  await page.waitForFunction(()=>!!document.querySelector('[data-chart-menu="consumo"] option[value]')&&!document.body.textContent.includes('Carregando…'));
  const tooltip=chart('consumo').locator('.recharts-bar-rectangle path').first();
  await tooltip.hover();await chart('consumo').locator('.gastro-chart-tip').waitFor();
  assert.match(await chart('consumo').locator('.gastro-chart-tip').innerText(),/8 vales/);
  await tooltip.click();await page.waitForURL(u=>u.pathname.endsWith('/consumo'));assert.ok(new URL(page.url()).searchParams.get('comissao'));
  await page.goBack();await chartReady();
  for(const width of [1440,360]){
    await page.setViewportSize({width,height:width===1440?900:800});
    await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
    await page.evaluate(()=>document.fonts.ready);
    await chart('consumo').scrollIntoViewIfNeeded();
    await photo(chart('consumo'),'grafico-consumo-'+width);
    await page.getByRole('button',{name:/Selecionar período/}).click();
    await photo(page,'painel-calendario-'+width);
    await page.keyboard.press('Escape');
    const map=page.getByRole('region',{name:'Mapa dos pontos de alimentação'});
    await readyMap(page);
    await map.getByRole('combobox').selectOption({index:1});
    await map.getByRole('list',{name:'Pontos selecionados'}).waitFor();
    const mapUrl=await map.getByRole('link',{name:/Abrir mapa/}).getAttribute('href');
    assert.match(mapUrl,/\/comissoes\/gastronomia\/mapa-comercial\?lote=[a-f0-9-]+$/);
    assert.match(await map.getByRole('link',{name:'Ficha do ponto'}).getAttribute('href'),/ponto=[a-f0-9-]+/);
    const agenda=page.getByRole('region',{name:'Próximos eventos'});
    await agenda.getByRole('link',{name:/Conferência dos pontos/}).waitFor();
    for(const event of await agenda.locator('li a').all())assert.match(await event.getAttribute('href'),/\/agenda\?event=[a-f0-9-]+$/);
    assert.equal(await agenda.getByRole('link',{name:'Abrir agenda da Gastronomia'}).getAttribute('href'),'/comissoes/gastronomia/agenda');
  }
  const visual=await browser.newPage({locale:'pt-BR',viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await useMapSnapshot(visual);await visualFixtures(visual);
  const compare=base+'dashboard?periodo=intervalo&de=2028-05-04&ate=2028-05-06&dia=2028-05-04&compararDe=2028-05-07&compararAte=2028-05-09';
  await visual.goto(compare);
  await readyMap(visual);
  const section=m=>visual.locator('[data-chart-menu="'+m+'"]');
  await visual.waitForFunction(()=>document.querySelectorAll('[data-chart-menu="consumo"] .gastro-chart-period').length===2);
  for(const width of [1440,360]){
    await visual.setViewportSize({width,height:width===1440?900:800});
    for(const menu of ['consumo','energia','gastos-por-ponto','distribuicao-bebidas']){
      const c=section(menu);
      await tableMode(c,true);
      for(const t of await c.getByRole('table').all())assert.equal(await t.locator('tbody tr').count(),3,menu);
      if(menu==='consumo')assert.match(await c.getByRole('table').first().innerText(),/Montagem, manutenção e infraestrutura/);
      await tableMode(c,false);
      await c.locator('.recharts-surface').nth(1).waitFor();
    }
    const c=section('consumo');
    await c.getByLabel('Agrupar',{exact:true}).selectOption('dia');
    await visual.waitForFunction(()=>document.querySelectorAll('[data-chart-menu="consumo"] .recharts-area').length>=6);
    await c.scrollIntoViewIfNeeded();
    if(width===1440) {
      const box=await c.boundingBox();await visual.evaluate(y=>{document.querySelector('#main-content')?.scrollBy(0,y)},box.y);
      await photo(visual,'painel-series-multiplas-1440');
    }else {
      // Capture the full two-period card at the same mobile width and normal text size.
      // Its natural height exceeds 800 px. Keep a real viewport around the card so
      // the sticky navigation cannot mask its heading in Playwright's element clip.
      await visual.setViewportSize({width,height:1200});
      await visual.waitForFunction(()=>innerHeight===1200 && document.querySelector('#main-content').clientHeight>1100);
      await c.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await visual.waitForFunction(()=>{
        const box=document.querySelector('[data-chart-menu="consumo"]').getBoundingClientRect();
        return box.top>=52&&box.bottom<=innerHeight;
      });
      await photo(c,'painel-series-multiplas-360');
      await visual.setViewportSize({width,height:800});
    }
    await c.getByLabel('Agrupar',{exact:true}).selectOption('comissao');
    assert.ok(await visual.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'largura '+width);
  }
  await visual.close();
  console.log('Dois cortes de datas, tabelas comparativas, detalhe do período comparado, tooltip e PDFs com os valores da operação conferidos.');
 }catch(error){console.error(page.url(),(await page.locator('body').innerText()).slice(0,850));throw error;}
 finally{await browser.close();await rm(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});

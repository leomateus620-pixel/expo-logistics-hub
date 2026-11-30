// Read-only browser assertions over the populated institutional review fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const folder=resolve('docs/evidence/gastronomia-operacao');
const base='http://127.0.0.1:4188/comissoes/gastronomia/';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'pt-BR',timezoneId:'America/Sao_Paulo',reducedMotion:'reduce'});
 page.setDefaultTimeout(12000);
 const visit=(menu,day='2028-05-01')=>page.goto(base+menu+'?dia='+day,{waitUntil:'domcontentloaded'});
 const d=()=>page.getByRole('dialog');
 const shot=name=>page.screenshot({path:folder+'/'+name+'.jpg',type:'jpeg',quality:84,animations:'disabled'});
 const close=async()=>{await d().getByRole('button',{name:'Fechar painel'}).click();await d().waitFor({state:'hidden'});};
 const source=(label,root=page.locator('dl').first())=>root.getByRole('button',{name:new RegExp('^Ver lançamentos · '+label+' ·')}).first();
 try{
  await visit('consumo');
  const used=source('Utilizados apurados');await used.click();
  await d().getByText(/10 entregues − 2 devolvidos = 8 utilizados/).waitFor();
  await d().getByText(/Registrado por/).first().waitFor();
  assert.match(await d().innerText(),/Lote [a-f0-9-]{36}/);
  await page.goBack();await d().waitFor({state:'hidden'});assert(await used.evaluate(el=>el===document.activeElement));
  await page.locator('article').first().getByRole('button',{name:'Entregar vales'}).click();
  await d().getByRole('spinbutton',{name:'Refeição',exact:true}).fill('10');
  await d().getByLabel('Responsável da comissão').selectOption({index:1});await shot('vales-entrega-1440');
  await page.keyboard.press('Escape');await d().waitFor({state:'hidden'});
  await visit('energia');await source('Energia cobrável').click();
  await d().getByText(/5,5 kWh.*7,70/).first().waitFor();
  await d().getByText(/Registrado por/).first().waitFor();await close();
  await visit('gastos-por-ponto');await source('Energia deduzida').click();
  await d().getByText(/5,5 kWh.*7,70/).first().waitFor();assert.doesNotMatch(await d().innerText(),/Recebimento no ponto/);
  await shot('energia-deduzida-origem-1440');await close();
  const card=page.locator('article').first();
  const balance=source('Fenasoja paga ao fornecedor',card);await balance.click();
  await d().getByText(/84,40.*7,70.*76,70/).first().waitFor();
  await d().getByText(/Recebimento no ponto/).first().waitFor();await d().getByText(/Medição de energia/).first().waitFor();
  await close();
  await page.setViewportSize({width:360,height:800});
  await balance.click();await d().getByText(/84,40.*7,70.*76,70/).first().waitFor();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot('saldo-origens-360');await close();
  await page.locator('article').first().locator('summary').click();await shot('acerto-fechado-360');
  await page.setViewportSize({width:1440,height:900});await shot('acerto-fechado-1440');
  // A closed point correctly hides the receipt action for that day. Open an
  // unsettled day to review the form without reopening the existing statement.
  await visit('gastos-por-ponto','2028-05-02');await page.setViewportSize({width:360,height:800});
  await page.locator('article').first().getByRole('button',{name:'Receber vales',exact:true}).click();
  await d().getByRole('spinbutton',{name:'Refeição',exact:true}).fill('8');
  await d().getByLabel('Quem entregou os vales').fill('Portadora de validação');await shot('vales-prestacao-360');
  await page.keyboard.press('Escape');
  await visit('consumo','2028-05-07');await source('Entregues').click();await d().getByText(/Sem lançamentos que componham/).waitFor();
  console.log('PASS · origem dos três menus, 10−2=8, 5,5 kWh, 84,40−7,70=76,70, pendência e ausência, foco e Voltar; capturas sem gravar movimentos.');
 } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Use the loopback review app with an empty synthetic database. Real identities are never used.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const base='http://127.0.0.1:'+Number(process.env.GASTRO_REVIEW_PORT||4188);
const folder=resolve('docs/evidence/gastronomia-operacao');
const day='2028-05-01';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'pt-BR',timezoneId:'America/Sao_Paulo'});
 page.setDefaultTimeout(16000);page.setDefaultNavigationTimeout(45000);
 const visit=(menu)=>page.goto(base+'/comissoes/gastronomia/'+menu+'?dia='+day,{waitUntil:'domcontentloaded'});
 const d=()=>page.getByRole('dialog');
 async function save(){await d().getByRole('button',{name:'Salvar',exact:true}).click();await d().waitFor({state:'hidden'});}
 const screenshot=(name)=>page.screenshot({path:folder+'/'+name+'.jpg',type:'jpeg',quality:82,animations:'disabled'});
 try{
  await visit('consumo');let card=page.locator('article').first();
  await card.waitFor();
  if(!(await card.innerText()).includes('10 vales utilizados')){
   assert.match(await card.innerText(),/Sem lançamentos/);
   await card.getByRole('button',{name:'Entregar vales'}).click();
  await d().getByRole('spinbutton',{name:'Refeição',exact:true}).fill('10');
  await d().getByLabel('Responsável da comissão').selectOption({index:1});
  await screenshot('vales-entrega-1440');await save();
  }
  await card.getByRole('button',{name:'Registrar devolução'}).click();
  await d().getByLabel('Entrega de origem',{exact:true}).selectOption({index:1});
  await d().getByRole('spinbutton',{name:'Refeição',exact:true}).fill('2');
  await d().getByLabel('Responsável da comissão').selectOption({index:1});
  await save();await card.getByText(/8 vales utilizados/).waitFor();
  await screenshot('depois-consumo-1440');
  await page.setViewportSize({width:360,height:800});await screenshot('depois-consumo-360');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await visit('gastos-por-ponto');card=page.locator('article').first();
  await card.getByRole('button',{name:'Receber vales',exact:true}).click();
  await d().getByRole('spinbutton',{name:'Refeição',exact:true}).fill('8');
  await d().getByLabel('Quem entregou os vales').fill('Portadora de validação');
  await screenshot('vales-prestacao-360');await save();
  await card.getByText(/Aguardando apuração de energia/).waitFor();
  await visit('energia');card=page.locator('article').first();
  await card.getByRole('button',{name:'Registrar leitura'}).click();
  await d().getByLabel('Identificação do medidor').fill('SINTÉTICO 1');
  await d().getByLabel('Leitura inicial (kWh)').fill('10');await d().getByLabel('Leitura final (kWh)').fill('15.5');
  await d().getByLabel('Responsável pela leitura inicial').fill('Pessoa de validação inicial');
  await d().getByLabel('Responsável pela leitura final').fill('Pessoa de validação final');
  await d().getByLabel('Verificação',{exact:true}).selectOption('approved');await save();
  await visit('gastos-por-ponto');card=page.locator('article').first();
  await card.getByText('Fenasoja paga ao fornecedor',{exact:true}).waitFor();
  assert.match(await card.innerText(),/76,70/);
  await card.getByRole('button',{name:'Conferir acerto'}).click();await save();
  await card.getByRole('button',{name:'Fechar acerto'}).click();await save();
  await page.reload();await card.getByText(/Fechado · Energia aprovada/).waitFor();
  await card.locator('summary').click();await card.getByRole('button',{name:'Identificar origem'}).click();
  await d().getByLabel('Entrega de origem',{exact:true}).selectOption({index:1});
  await d().getByRole('spinbutton',{name:'Refeição',exact:true}).fill('8');await save();
  await card.getByText(/Conciliação de origem/).waitFor();
  await card.getByRole('button',{name:/Versão 2 · Fechado/}).waitFor();
  const download=page.waitForEvent('download');await card.getByRole('button',{name:/Versão 2 · Fechado/}).click();
  const doc=await download;await doc.saveAs(resolve(process.env.TMPDIR||'/tmp','gastro-acerto-qa.pdf'));
  await card.locator('summary').click();await card.scrollIntoViewIfNeeded();await screenshot('acerto-fechado-360');
  await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>window.scrollTo(0,0));await screenshot('acerto-fechado-1440');
  await visit('consumo');assert.match(await page.locator('article').first().innerText(),/Diferença de 0 vales/);
  console.log('PASS · UI em 1440/360 px, entrega 10, devolução 2, prestação de 8 a R$ 10,55, energia 5,5 kWh × R$ 1,40, acerto R$ 76,70, fechamento v2, nova consulta após recarga, conciliação posterior e PDF da versão.');
 }catch(error){console.error((await page.locator('body').innerText()).slice(-2000));throw error;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

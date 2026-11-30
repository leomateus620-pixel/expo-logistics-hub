// Use a disposable loopback review database. Drop the HTTP response after PostgreSQL commits.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = new URL(process.env.GASTRO_REVIEW_URL || 'http://127.0.0.1:4188');
assert.equal(base.hostname,'127.0.0.1');
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const page = await browser.newPage({locale:'pt-BR',viewport:{width:360,height:800}});
  page.setDefaultTimeout(30000);
  const attempts=[], pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  let phase='reject';
  await page.route('**/__gastro_review/gastro_fin_save', async route => {
    const body=route.request().postDataJSON();
    if (phase==='reject') {
      phase='drop';
      return route.fulfill({json:{data:null,status:400,error:{message:'Validação sintética da quantidade.',code:'P0001'}}});
    }
    const result=await route.fetch();
    const {data,error}=await result.json();
    assert.ok(data && !error,JSON.stringify(error));
    attempts.push({body,id:data});
    if(phase==='drop') {phase='retry';return route.abort('connectionreset');}
    return route.fulfill({response:result});
  });
  try {
    const day='2028-05-11';
    await page.goto(base.origin + '/comissoes/gastronomia/consumo?dia='+day,{waitUntil:'domcontentloaded'});
    const card=page.locator('article').first();
    await card.getByRole('button',{name:'Entregar vales'}).click();
    const form=page.getByRole('dialog');
    const qty=form.getByLabel('Refeição',{exact:true});
    await qty.fill('6');
    await form.getByLabel('Responsável da comissão').selectOption({index:1});
    await form.getByRole('button',{name:'Salvar',exact:true}).click();
    await form.getByRole('alert').filter({hasText:'Validação sintética'}).waitFor();
    assert.equal(await qty.inputValue(),'6');assert.ok(await qty.isEnabled());
    await qty.fill('7');
    await form.getByRole('button',{name:'Salvar',exact:true}).click();
    await form.getByRole('alert').filter({hasText:'Confirmação pendente'}).waitFor();
    assert.equal(await qty.inputValue(),'7');assert.ok(await qty.isDisabled());
    assert.equal(await page.getByText('Lançamento registrado.',{exact:true}).count(),0);
    await form.getByRole('button',{name:'Conferir envio'}).click();
    await form.waitFor({state:'hidden'});
    assert.equal(attempts.length,2);
    assert.deepEqual(attempts[0],attempts[1]);
    const result=await page.evaluate(async ({project,day,id})=>{
      const response=await fetch('/__gastro_review/gastro_finance_page',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({p_project:project,p_from:day,p_to:day,p_limit:120})});
      const {data}=await response.json();
      return data.events.filter(event=>event.id===id).map(event=>event.items[0].quantity);
    },{project:attempts[0].body.p_project,day,id:attempts[0].id});
    assert.deepEqual(result,[7]);assert.deepEqual(pageErrors,[]);
    console.log('PASS · falha de validação mantém os campos editáveis; resposta perdida após commit mantém dados e chave; nova tentativa retorna o mesmo lote de sete vales.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

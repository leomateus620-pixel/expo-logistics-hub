// Run against the local review server, with the migrations installed in PGlite.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const folder=resolve('docs/evidence/gastronomia-operacao');
const day='2028-05-02';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:960},locale:'pt-BR',timezoneId:'America/Sao_Paulo',reducedMotion:'reduce'});
 page.setDefaultTimeout(12000);
 const url='http://127.0.0.1:4188/comissoes/gastronomia/distribuicao-bebidas';
 const dialog=()=>page.getByRole('dialog');
 const save=()=>dialog().getByRole('button',{name:'Salvar',exact:true}).click();
 const screenshot=(name)=>page.screenshot({path:folder+'/'+name+'.png',animations:'disabled'});
 async function fits(){await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth,{},{timeout:2000});}
 try{
   await page.goto(url+'?dia='+day);
   const captureOnly=process.argv.includes('--capturas');
   const productNames=['Água de validação','Chope de validação'];
   if(!captureOnly){
   await page.getByRole('button',{name:'Cadastrar destino',exact:true}).click();
   await dialog().getByLabel('Nome do destino').fill('Auditório de validação');
   await dialog().getByLabel('Referência no parque').fill('Entrada lateral · setor de teste');
   await dialog().getByLabel('Responsável pelo local').fill('Equipe de teste');
   await save();await dialog().waitFor({state:'hidden'});
   await page.getByText('Bebidas e apresentações',{exact:true}).click();
   for(const [i,name] of productNames.entries()){
     await page.getByRole('button',{name:'Cadastrar bebida',exact:true}).click();
     await dialog().getByLabel('Nome da bebida ou marca').fill(name);
     await dialog().getByLabel('Categoria').selectOption(i?'chope':'agua');
     await save();
     await dialog().getByLabel('Nome da apresentação ou variante').fill(i?'Barril com 20 litros':'Fardo com 12 garrafas');
     await dialog().getByLabel('Unidade de expedição').selectOption(i?'barril':'fardo');
     await dialog().getByLabel('Medida do conteúdo').selectOption(i?'L':'un');
     await dialog().getByLabel('Conteúdo por embalagem').fill(i?'20':'12');
     await save();await dialog().waitFor({state:'hidden'});
   }
   await page.getByText('Bebidas e apresentações',{exact:true}).click();
   }
   const card=page.locator('article').filter({has:page.getByRole('heading',{name:'Auditório de validação',exact:true})});
   async function fillMovement(){
     await card.getByRole('button',{name:'Registrar entrega',exact:true}).click();
     await dialog().getByLabel('Destino',{exact:true}).waitFor();
     assert.equal(await dialog().getByLabel('Destino',{exact:true}).locator('option:checked').innerText(),'Auditório de validação');
     for(const [i,name] of productNames.entries()){
       if(i)await dialog().getByRole('button',{name:'Adicionar outra bebida'}).click();
       const select=dialog().getByLabel('Apresentação '+(i+1),{exact:true});
       const option=await select.locator('option').filter({hasText:name}).getAttribute('value');
       await select.selectOption(option);await dialog().getByLabel('Quantidade '+(i+1),{exact:true}).fill(i?'1':'2');
     }
     await dialog().getByLabel('Responsável pela saída').fill('Expedição de teste');
     await dialog().getByLabel('Quem recebeu').fill('Conferente de teste');await fits();
   }
   if(captureOnly){
     await card.getByRole('button',{name:'Histórico',exact:true}).click();
     await card.getByText(/Registrado por/).first().waitFor();await screenshot('bebidas-desktop-1440');
     await page.setViewportSize({width:360,height:800});await fits();
     await fillMovement();await screenshot('bebidas-celular-360');await dialog().getByRole('button',{name:'Fechar painel'}).click();
     console.log('PASS · capturas com operações existentes, sem novo lançamento');return;
   }
   await fillMovement();await save();await dialog().waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.activeElement.textContent==='Registrar entrega');
   await card.getByRole('button',{name:'Histórico',exact:true}).click();
   await card.getByText(/Registrado por/).waitFor();
   await screenshot('bebidas-desktop-1440');
   await page.reload();await page.getByRole('button',{name:'Unidades líquidas 24 un'}).waitFor();
   await page.setViewportSize({width:768,height:940});await fits();
   await page.setViewportSize({width:360,height:800});await fits();
   await fillMovement();await screenshot('bebidas-celular-360');
   await dialog().getByRole('button',{name:'Salvar e lançar outro'}).click();
   await dialog().getByText(/Entrega registrada. Informe os itens/).waitFor();
   assert.equal(await dialog().getByLabel('Apresentação 1',{exact:true}).inputValue(),'');
   await dialog().getByRole('button',{name:'Fechar painel'}).click();
   await page.getByRole('button',{name:'Unidades líquidas 48 un'}).waitFor();
   await card.getByRole('button',{name:'Histórico',exact:true}).click();
   await card.getByRole('button',{name:'Registrar retorno'}).first().click();
   await dialog().getByLabel(/Água de validação.*saldo/).fill('1');
   await dialog().getByLabel('Quem devolveu').fill('Expedição de teste');
   await dialog().getByLabel('Quem recebeu').fill('Conferente de teste');
   await save();await dialog().waitFor({state:'hidden'});
   await page.getByRole('button',{name:'Unidades líquidas 36 un'}).click();
   await dialog().getByText(/saída 4 fardos.*retorno 1 fardo/).waitFor();
   await dialog().getByRole('button',{name:'Fechar painel'}).click();
   await page.getByRole('button',{name:'Litros líquidos 40 L'}).waitFor();await fits();
   const download=page.waitForEvent('download');await page.getByRole('button',{name:'PDF do dia',exact:true}).click();
   await (await download).saveAs(folder+'/bebidas-demonstrativo-sintetico.pdf');
   console.log('PASS · cadastros pelo formulário, duas saídas físicas multibebidas, retorno parcial, escopo do destino, histórico, foco, recarga e PDF · 36 un + 40 L');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

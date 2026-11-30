// Browser journeys against the loopback review application and synthetic PostgreSQL fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const directory=path.resolve('docs/evidence/gastronomia-operacao');
const base='http://127.0.0.1:4188/comissoes/gastronomia/';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({locale:'pt-BR',reducedMotion:'reduce'});
 try {
  for(const width of [360,768,1440]){
   await page.setViewportSize({width,height:width===360?800:960});
   for(const menu of ['fornecedores','locacoes','locais']){
    await page.goto(base+menu+'?dia=2028-05-01');
    if(menu==='fornecedores'){
     await page.getByRole('heading',{name:'Cozinha de validação'}).waitFor();
     await page.getByRole('button',{name:'Completar cadastro',exact:true}).click();
     assert.equal(await page.getByLabel('Nome fantasia').inputValue(),'Cozinha de validação');
     await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({state:'hidden'});
    }else{
     await page.locator('summary').filter({hasText:'Alameda de validação'}).click();
     await page.getByRole('button',{name:'Ficha do ponto'}).click();
     const dialog=page.getByRole('dialog');
     await dialog.getByRole('link',{name:'Ver no mapa 3D'}).waitFor();
     assert.match(await dialog.getByRole('link',{name:'Ver no mapa 3D'}).getAttribute('href'),/mapa-comercial\?lote=[0-9a-f-]+$/);
     if(menu==='locais'){
      await dialog.getByRole('link',{name:'Energia',exact:true}).click();
      await page.getByRole('heading',{name:'Energia',exact:true}).first().waitFor();
      assert.match(page.url(),/ponto=[0-9a-f-]+/);
      assert.match(page.url(),/dia=2028-05-01/);
      await page.goBack(); await page.getByRole('dialog').getByRole('link',{name:'Ver no mapa 3D'}).waitFor();
     }
     if(width===360&&menu==='locais')await page.screenshot({path:path.join(directory,'ficha-do-ponto-360.jpg'),type:'jpeg',quality:82,animations:'disabled'});
     await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({state:'hidden'});
     if(width===1440&&menu==='locacoes')await page.screenshot({path:path.join(directory,'locacoes-1440.jpg'),type:'jpeg',quality:82,animations:'disabled'});
    }
    await page.reload();
    await page.getByRole('button',{name:'Vincular ponto',exact:true}).or(page.getByRole('button',{name:'Vincular operador',exact:true})).first().waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),menu+' largura '+width);
   }
  }
  if(process.env.GASTRO_CATALOG_READ_ONLY==='1'){console.log('PASS · navegação, consulta e capturas do catálogo em três larguras');return;}
  // Two independent browser contexts use the same synthetic server. Archive the
  // new supply-only record after checking its identity and audit actor.
  const document='98'+String(Date.now()).slice(-10);
  let digits=document;
  for(let length=12;length<14;length++){
   const sum=[...digits].reduce((v,n,i)=>v+Number(n)*((length-1-i)%8+2),0);
   digits+=sum%11<2?'0':String(11-sum%11);
  }
  const name='Distribuidora sintética '+digits.slice(-6);
  await page.goto(base+'fornecedores?dia=2028-05-01');
  await page.getByRole('button',{name:'Cadastrar fornecedor',exact:true}).first().click();
  let modal=page.getByRole('dialog');
  await modal.getByLabel('CNPJ ou CPF').fill(digits);
  await modal.getByLabel('Razão social').fill(name);
  await modal.getByLabel('Nome fantasia').fill(name);
  await modal.getByLabel('Tipo de fornecimento ou gastronomia').fill('Bebidas');
  await modal.getByRole('button',{name:'Salvar',exact:true}).click();
  await modal.waitFor({state:'hidden'});
  const other=await browser.newPage({locale:'pt-BR',reducedMotion:'reduce'});
  try{
    await other.goto(base+'fornecedores?dia=2028-05-01&q='+digits);
    const card=other.locator('article').filter({hasText:name});
    await card.getByRole('heading',{name}).waitFor();
    await other.getByRole('button',{name:'Cadastrar fornecedor',exact:true}).first().click();
    modal=other.getByRole('dialog');
    await modal.getByLabel('CNPJ ou CPF').fill(digits);
    await modal.getByRole('button',{name:'Usar fornecedor existente'}).click();
    assert.equal(await modal.getByLabel('Razão social').inputValue(),name);
    await other.keyboard.press('Escape'); await modal.waitFor({state:'hidden'});
    await card.getByRole('button',{name:'Histórico'}).click();
    await modal.getByText('Cadastro atualizado').waitFor();
    assert.match(await modal.innerText(),/Integrante QA/);
    await modal.getByRole('button',{name:'Arquivar cadastro'}).click();
    await modal.getByRole('button',{name:'Confirmar arquivamento'}).click();
    await modal.waitFor({state:'hidden'});
    assert.equal(await card.count(),0);
  } finally {await other.close();}
  console.log('PASS · acesso direto e recarga em Fornecedores, Locações e Locais; ficha com operador, mapa com ID do ponto e Energia com ponto/dia preservados ao voltar; 360, 768 e 1440 px sem rolagem horizontal; fornecedor salvo e recuperado por CNPJ em segundo contexto, histórico com autor e arquivamento');
 }catch(error){console.error((await page.locator('body').innerText()).slice(-1100));throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

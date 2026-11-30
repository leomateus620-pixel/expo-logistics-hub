// Run after the finance and beverage journeys on the same isolated database.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const {useMapSnapshot,readyMap}=require('./dashboard-chart-fixture.cjs');
const path = require('node:path');
const fs = require('node:fs/promises');
const folder = path.resolve('docs/evidence/gastronomia-operacao');
const base = 'http://127.0.0.1:4188/comissoes/gastronomia/';
const cut = '?dia=2028-05-01&periodo=intervalo&de=2028-05-01&ate=2028-05-02';
const menus = ['dashboard','fornecedores','locacoes','locais','energia','gastos-por-ponto','consumo','distribuicao-bebidas'];
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage({locale:'pt-BR',viewport:{width:1440,height:900}});
    await useMapSnapshot(page);
    await page.goto(base+'dashboard'+cut);
    const totals = {};
    for (const [menu,values] of Object.entries({
      consumo:['8 vales','2 vales'],'gastos-por-ponto':['84,40','7,70','76,70'],'distribuicao-bebidas':['36 un','12 un']
    })) {
      const card=page.locator('article[data-chart-menu="'+menu+'"]');
      await card.getByRole('button',{name:/Ver tabela de/}).click();
      const row=await card.locator('tbody').innerText();
      for (const amount of values) assert.ok(row.includes(amount),menu+' '+amount);
      totals[menu]=row;
    }
    const download = page.waitForEvent('download');
    await page.getByRole('button',{name:'Baixar PDF'}).click();
    await (await download).saveAs(path.join(folder,'gerencial-fechamento-sintetico.pdf'));
    const widths = [];
    for (const width of [1440,768,360]) {
      await page.setViewportSize({width,height:width===1440?900:800});
      for (const menu of menus) {
        await page.goto(base+menu+cut);
        await page.getByRole('heading',{level:1}).waitFor();
        await page.waitForFunction(()=>!(/Carregando|Consultando acesso/.test(document.body.innerText)) && !!document.querySelector('.gastro-reports'));
        await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
        if(menu==='dashboard')await readyMap(page);
        const state=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,error:/Erro ao consultar/.test(document.body.innerText)}));
        assert.ok(!state.error&&!state.overflow,menu+' '+width);
        widths.push({menu,width,...state});
        if ((menu==='dashboard'||menu==='consumo') && width!==768) {
          await page.screenshot({path:path.join(folder,'depois-'+(menu==='dashboard'?'painel':menu)+'-'+width+'.jpg'),type:'jpeg',quality:86,animations:'disabled'});
        }
      }
    }
    await fs.writeFile(path.join(folder,'larguras.json'),JSON.stringify(widths,null,2)+'\n');
    await page.setViewportSize({width:1440,height:900});
    await page.goto(base+'dashboard'+cut);
    await page.locator('[data-chart-menu] header .gastro-chart-icon svg').nth(6).waitFor();
    // Paint the exact SVG nodes and typography from the running app for Creative Production.
    await page.evaluate(()=>{
      const cards=[...document.querySelectorAll('article[data-chart-menu] header')];
      const board=document.createElement('section');
      Object.assign(board.style,{width:'1056px',padding:'48px',background:'#fff',color:'oklch(var(--brand-navy-900))',fontFamily:'Inter, sans-serif'});
      board.id='gastro-icon-board';
      const title=document.createElement('h1');
      title.textContent='Gastronomia';
      title.style.cssText='font-size:42px;font-weight:700;letter-spacing:-.035em;margin:0 0 30px';
      board.append(title);
      const grid=document.createElement('div');
      grid.style.cssText='display:grid;grid-template-columns:repeat(4,1fr);gap:12px';
      for(const a of cards){
        const card=document.createElement('div');
        card.style.cssText='display:grid;align-content:start;justify-items:start;gap:22px;min-height:145px;padding:22px;border-radius:10px;background:#f4f6fa';
        const svg=a.querySelector('.gastro-chart-icon svg').cloneNode(true);
        svg.setAttribute('width','40');svg.setAttribute('height','40');svg.setAttribute('stroke-width','1.6');
        const name=document.createElement('strong');name.textContent=a.querySelector('.gastro-chart-menu').textContent.trim();
        card.append(svg,name);grid.append(card);
      }
      board.append(grid);document.body.replaceChildren(board);
    });
    await page.locator('#gastro-icon-board').screenshot({path:path.join(folder,'icones-operacionais.png')});
    console.log('Apuração',totals,'· 24 combinações de rota e largura · PDF consolidado e ícones');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

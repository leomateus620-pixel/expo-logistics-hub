// Additional invariant for all anonymous entries including the complete park.
// Use only the synthetic token from scripts/public-park/preview.cjs.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { launch, context, park, area } = require('../public-park/browser-common.cjs');
const scopes = ['parque-completo','exporural','industria-comercio-servicos-externo','espaco-automovel',
  ...[1,3,5,7,8,12,13,14].map(n=>'pavilhao-'+n)];
const port = Number(process.env.PARK_CANDIDATE_PORT||56330);

async function main() {
  const browser=await launch();
  const result=[];
  try {
    for (const scope of scopes) {
      const ctx=await context(browser);
      const page=await ctx.newPage();
      const assets=[];
      page.on('request',request=>{
        const url=new URL(request.url());
        if(/^\/(?:maps\/ultra-realistic\/|assets\/ultra)/.test(url.pathname))assets.push(url.pathname);
      });
      try {
        const general=scope==='parque-completo';
        await page.goto(general?park:area(port,scope),{waitUntil:'commit'});
        const selector=general?'.park-scene[data-ready=true] canvas':'canvas[data-commercial-map-ready=true]';
        await page.locator(selector).waitFor({timeout:75000});
        await page.waitForTimeout(1400);
        if(!general) {
          await page.getByRole('button',{name:'Lista',exact:true}).click();
          await page.locator('.public-map-list li button').first().click();
          await page.locator('.public-map-details').waitFor();
        }
        const inspection=await page.evaluate(()=>{
          const frame=document.querySelector('canvas[data-engine]');
          return {
            options:document.querySelectorAll('option[value="ultra-realistic"],.park-horizon,.commercial-map-ultra-progress').length,
            canvases:document.querySelectorAll('canvas[data-engine]').length,
            stage:frame?.dataset.ultraState||null,health:JSON.parse(frame.dataset.commercialMapRenderHealth).status,
            regional:!!window.qaRoot()?.scene.getObjectByName('Santa Rosa • cenário regional'),
          };
        });
        result.push({scope,assets,...inspection});
        console.log(scope,inspection.health,assets.length);
        assert.deepEqual(assets,[]);
        assert.deepEqual(inspection,{options:0,canvases:1,stage:null,health:'ready',regional:false});
      } finally {await ctx.close();}
    }
  } finally {
    fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n');
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setup, enter, views, pose, layers, snapshot } = require('./ultra-views.cjs');

async function main() {
  const [port,inventory,out,profile='ultra']=process.argv.slice(2);
  const {page,errors,fixture,close}=await setup(port,inventory,{reducedMotion:'reduce'});
  fs.mkdirSync(out,{recursive:true});
  const report={profile,errors,captures:[]};
  const control=name=>page.locator('[data-commercial-map-control="'+name+'"]:visible').first();
  const light=control('light-clock');
  const capture=async (name,ids)=>{
    for(const id of ids) {
      await pose(page,views.find(v=>v[0]===id));
      if(profile==='ultra'&&name!=='hydro') await page.waitForFunction(()=>window.reviewRoot().gl.domElement.dataset.ultraState==='active');
      await page.waitForTimeout(400);
      const s=await snapshot(page);
      const state=await page.evaluate(()=>{
        const {gl,scene}=window.reviewRoot();
        const group=scene.getObjectByName('Santa Rosa • cenário regional');
        const wood=scene.getObjectByName('Arborização • ramos de proximidade');
        const sky=scene.getObjectByName('CommercialMapPhysicalSunriseSky')?.material;
        return {region:group?.visible,trees:wood?.visible,tiles:group?.children.filter(m=>m.name.startsWith('RegionalCanopies')&&m.visible).length,
          errors:gl.domElement.dataset.commercialMapShaderError,sky:sky?.name,
          sun:sky?.uniforms.sunPosition.value.toArray(),twilight:sky?.uniforms.twilight.value.toArray()};
      });
      const sample={name:name+'-'+id,light:await light.getAttribute('data-light'),night:s.night,rain:s.rain,
        status:s.health.status,dpr:s.dpr,tier:s.tier,pose:s.position,target:s.target,ultra:s.ultra,...state};
      console.log(sample.name,sample.light,s.night,s.rain,s.ultra,sample.trees);
      report.captures.push(sample);
      await page.screenshot({path:path.join(out,sample.name+'.png')});
      assert.equal(sample.status,'ready');
      assert.equal(state.errors,undefined);
      if(profile==='ultra'){
        assert.equal(state.region,name!=='hydro');
        if(name==='hidden') {assert.equal(state.tiles,0);assert.equal(state.trees,false);}
        if(name==='returned') {assert(state.tiles>0);assert(state.trees);}
      }
    }
  };
  const step=async name=>{
    await light.click();
    await page.waitForTimeout(1050);
    assert.equal(await light.getAttribute('data-light'),name);
  };
  try {
    if(profile==='ultra')await enter(page);
    const samples=['B-avenida','C-casa','F-centro','I-lotes'];
    await step('dawn');
    await capture('dawn',samples);
    await step('day');
    await control('rain-mode').click();
    await page.waitForTimeout(1600);
    await capture('rain',[...samples,'D-bosque']);
    assert((await snapshot(page)).rain>.95);
    await control('rain-mode').click();
    await page.waitForTimeout(1100);
    await step('dusk');
    await capture('dusk',['C-b3','G-campo']);
    const checkEvening = (wet) => {
      const sample = report.captures.at(-1);
      assert.equal(sample.light, 'dusk');
      assert.equal(sample.twilight[0] * sample.twilight[1], 1);
      assert.equal(sample.night, 0);
      assert.equal(sample.rain, Number(wet));
    };
    checkEvening(false);
    await control('rain-mode').click();
    await page.waitForTimeout(1600);
    await capture('dusk-rain',['C-b3','G-campo']);
    checkEvening(true);
    await control('rain-mode').click();
    await page.waitForTimeout(1300);
    await control('hydrological-network').click();
    await page.waitForTimeout(1300);
    await capture('hydro',['G-campo']);
    assert.equal(await light.getAttribute('aria-disabled'),'true');
    await control('hydrological-network').click();
    await page.waitForTimeout(1300);
    await capture('dusk-return',['C-b3','G-campo']);
    checkEvening(false);
    await step('night');
    await capture('night',samples);
    assert((await snapshot(page)).night>.95);
    await step('dawn');
    await step('day');
    await control('environment').click();
    await capture('hidden',['A-geral','D-bosque']);
    await control('environment').click();
    await control('hydrological-network').click();
    await page.waitForTimeout(1300);
    await capture('hydro',['A-geral']);
    await control('hydrological-network').click();
    await page.waitForTimeout(1000);
    const panel=await layers(page);
    const menu=panel.getByRole('combobox',{name:'Aparência'});
    await menu.selectOption('classic');
    await panel.getByRole('button',{name:'Fechar painel'}).click();
    await capture('classic',['B-avenida','A-geral']);
    await layers(page);
    await menu.selectOption('warm-natural');
    await panel.getByRole('button',{name:'Fechar painel'}).click();
    await capture('returned',['A-geral','I-lotes']);
    assert.deepEqual(errors,[]);
    assert.deepEqual(fixture.mutations,[]);
  } catch(error) {
    report.failure=error.message;
    await page.screenshot({path:path.join(out,'failure.png')});
    throw error;
  } finally {
    fs.writeFileSync(path.join(out,'weather.json'),JSON.stringify(report,null,2));
    await close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});

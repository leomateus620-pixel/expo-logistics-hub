// Verify that the real attraction keeps its motion, hit volume and Rapier
// ownership. A diagnostic pose projects the original hull into the canvas.
const { setup,enter,pose,layers } = require('./ultra-views.cjs');
const fs = require('node:fs');
const assert = require('node:assert/strict');
async function state(page) {
  return page.evaluate(()=>{
    const {scene,gl,camera}=window.reviewRoot();
    const wheel=scene.getObjectByName('amusement-park-ferris-wheel');
    const park=scene.getObjectByName('amusement-park');
    const p=wheel.getWorldPosition(camera.position.clone()).project(camera);
    const r=gl.domElement.getBoundingClientRect();
    const overlay=scene.getObjectByName('Parque J • ferragens e acabamento');
    const count=overlay?.children.reduce((n,mesh)=>n+mesh.count,0)||0;
    const angle=wheel.rotation.z;
    const cars=[];
    park.traverse(m=>{
      const g=m.geometry?.parameters;
      // The control revision predates the semantic name. Match the same
      // three authored hull dimensions there, never the decorative shell.
      if(m.name==='bumper-car-hull'||g?.width===.5&&g.height===.2&&g.depth===.38) {
        cars.push({hidden:!m.material.visible,at:m.matrixWorld.elements.slice(12,15)});
      }
    });
    const x=r.x+(1+p.x)*r.width/2, y=r.y+(1-p.y)*r.height/2;
    const requests=performance.getEntriesByType('resource').filter(t=>/rapier|AmusementParkPhysics/i.test(t.name)).map(t=>new URL(t.name).pathname);
    return { angle,cars,count,requests,x,y,hit:document.elementFromPoint(x,y)?.tagName,park:park.matrixWorld.elements };
  });
}
async function run() {
  const [port,inventory,out,profile='ultra']=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const {page,close,errors}=await setup(port,inventory,{rain:false});
  const record={profile,errors};
  const save=name=>page.screenshot({path:out+'/'+name+'.png'});
  try {
    await pose(page,['E',[-30.57,1.77,-.9],[-38,1.19,-3]]);
    record.initial=await state(page);
    if(profile==='ultra')await enter(page);
    record.parked=await state(page);
    assert.equal(record.parked.angle,record.initial.angle);
    assert.deepEqual(record.parked.requests,record.initial.requests);
    assert.deepEqual(record.parked.park,record.initial.park);
    assert.equal(record.parked.count>0,profile==='ultra');
    await save('E-atracoes');
    const coords=await page.evaluate(()=>{
      const {scene,camera}=window.reviewRoot();
      const park=scene.getObjectByName('amusement-park');
      return [[-6,2.7,-5],[0,.94,-6.5],[2.8,3.2,6],[0,6,9],[-2,1.42,-6],[-2.05,1.6,0],
        [0,1,0],[0,1.2,.25],[1.2,1,1.2]].map(p=>park.localToWorld(camera.position.clone().fromArray(p)).toArray());
    });
    const views=[['E-roda',0,5],['E-portao',1,6],['E-carrinhos',2,8],['E-patio',3,7],['E-cabines',4,5]];
    record.poses=[];
    for(const [name,a,b] of views) {
      const view=[name,coords[a],coords[b]];
      await pose(page,view);
      record.poses.push(view);
      await page.waitForTimeout(350);
      await save(name);
    }
    const {x,y,hit}=await state(page);
    assert.equal(hit,'CANVAS');
    await page.mouse.click(x,y);
    await page.waitForTimeout(1500);
    record.started=await state(page);
    await save('E-selecao');
    await page.waitForTimeout(1600);
    record.playing=await state(page);
    assert.notEqual(record.started.angle, record.playing.angle);
    assert(record.playing.cars.length);
    if(profile==='ultra'){
      assert(record.playing.cars.every(c=>c.hidden));
      const panel=await layers(page);
      await panel.getByRole('combobox',{name:'Qualidade'}).selectOption('detail');
      await page.waitForTimeout(500);
      record.exit=await state(page);
      assert.equal(record.exit.count,0);
      assert(record.exit.cars.every(c=>!c.hidden));
      assert.notEqual(record.exit.angle,record.playing.angle);
    }
    assert.deepEqual(errors,[]);
    console.log(record.parked.count,record.playing.cars.length,record.playing.angle,record.playing.requests);
  } finally {
    fs.writeFileSync(out+'/rides.json',JSON.stringify(record,null,2));
    await close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});

// Test the actual triangle buffers of the Benvenuto avenue in metres.
// Use the non-interactive meshes as explicit QA subjects only.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {setup,enter,pose,views,layers,snapshot}=require('./ultra-views.cjs');
const {project,rings}=require('./ultra-functional.cjs');

function digest(x) {
  return crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
}

async function check(page) {
  return page.evaluate(()=>{
    const {scene,raycaster}=window.reviewRoot();
    const access=scene.getObjectByName('infraestrutura-acessos-parque');
    const deck=access.getObjectByName('park-access-asphalt');
    const c=new raycaster.constructor();
    c.ray.direction.set(0,-1,0);
    function sample(x,z) {
      c.ray.origin.set(x,2,z);
      const hits=[];
      Object.getPrototypeOf(deck).raycast.call(deck,c,hits);
      return hits.sort((a,b)=>a.distance-b.distance)[0]?.point.y;
    }
    const result={eyeSurface:sample(9.7,26.69)};
    for(const name of ['whiteMarkings','yellowMarkings']) {
      const node=access.getObjectByName('park-access-'+name);
      const p=node.geometry.attributes.position;
      const idx=node.geometry.index;
      const point=c.ray.origin.clone();
      const sites=[], bays=[], offsets=[];
      let miss=0;
      const read=index=>point.fromBufferAttribute(p,idx?idx.getX(index):index).applyMatrix4(node.matrixWorld);
      const ranges={};
      for(let i=0;i<(idx?.count??p.count);i+=3) {
        const a=read(i).clone(),b=read(i+1).clone(),d=read(i+2).clone();
        sites.push([a.x,a.z,b.x,b.z,d.x,d.z]);
        if (Math.max(a.z,b.z,d.z)<25.52) bays.push(sites.at(-1));
        for(const [u,v] of [[1/3,1/3],[.05,.05],[.9,.05],[.05,.9]]) {
          const {x,y,z}=point.copy(a).multiplyScalar(1-u-v).addScaledVector(b,u).addScaledVector(d,v);
          const h=sample(x,z);
          if (h==null) {miss++;continue;}
          const gap=1000*(y-h)/.15;
          offsets.push(gap);
          const value=gap.toFixed(2);
          ranges[value]=(ranges[value]||0)+1;
        }
      }
      offsets.sort((a,b)=>a-b);
      result[name]={geometry:node.geometry.uuid,material:node.material.uuid,shadow:node.receiveShadow,sites,bays,
        samples:offsets.length,miss,ranges,
        mm:[offsets[0],offsets[Math.floor(offsets.length/2)],offsets.at(-1)]};
    }
    return result;
  });
}

async function main(){
  const [port,inventory,out]=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const {page,tables,fixture,errors,close}=await setup(port,inventory,{reducedMotion:'reduce',rain:false});
  const hashes=()=>Object.fromEntries(['map_entities','map_entity_geometries','commercial_lots','commercial_lot_pricing_2028']
    .map(k=>[k,{rows:tables[k].length,sha256:digest(tables[k])}]));
  const data={hashes:hashes(),errors};
  const sample=async label=>{
    const result=await check(page);
    for(const m of ['whiteMarkings','yellowMarkings']) {
      const rec=result[m];rec.plan=digest(rec.sites);
      rec.triangles=rec.sites.length;
      delete rec.sites;
      rec.bayTriangles=rec.bays.length;
      rec.bayPlan=digest(rec.bays);
      delete rec.bays;
      console.log(label,m,rec.samples,rec.miss,rec.mm.map(k=>k?.toFixed(2)));
    }
    const {health,position,target}=await snapshot(page);
    assert.equal(health.status,'ready');
    await page.screenshot({path:path.join(out,label+'.png')});
    data[label]={...result,position,target,eyeM:(position[1]-result.eyeSurface)/.15};
  };
  try {
    const before=await check(page);
    const view=['B-olhos',[9.7,before.eyeSurface+.15*1.7,26.69],views[0][2]];
    await pose(page,view);
    const a=await project(page,rings(tables));
    await sample('detail');
    await enter(page);
    await sample('ultra');
    const b=await project(page,rings(tables));
    data.driftPx=Math.max(...a.flatMap((shape,i)=>shape.pixels.map(([x,y],j)=>Math.hypot(x-b[i].pixels[j][0],y-b[i].pixels[j][1]))));
    const panel=await layers(page);
    await panel.getByRole('combobox',{name:'Qualidade'}).selectOption('detail');
    await panel.getByRole('button',{name:'Fechar painel'}).click();
    await page.waitForTimeout(600);
    await sample('exit');
    assert.deepEqual(data.hashes,hashes());
    assert.deepEqual(data.detail,data.exit);
    assert.deepEqual(data.detail.position,data.ultra.position);
    assert(Math.abs(data.ultra.eyeM-1.70)<1e-6);
    assert(data.driftPx<.01);
    for(const key of ['whiteMarkings','yellowMarkings']) {
      assert.equal(data.detail[key].bayPlan,data.ultra[key].bayPlan);
      assert.equal(data.ultra[key].miss,0);
      assert(data.ultra[key].mm.every(d=>Math.abs(d-3)<.001));
      assert(data.ultra[key].shadow);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(fixture.mutations,[]);
  } finally {
    fs.writeFileSync(path.join(out,'contact.json'),JSON.stringify(data,null,2));
    await close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1});

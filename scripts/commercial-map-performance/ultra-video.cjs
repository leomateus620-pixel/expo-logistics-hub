// Frame-stepped evidence from the original canvas and DOM. The encoded
// cadence is for paired viewing. Only ultra-motion.cjs measures real fps.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setup, fronts, circle, limitOrbit, pose, enter, snapshot } = require('./ultra-views.cjs');
const { project, rings } = require('./ultra-functional.cjs');
const fps = 30;
const count = n => process.env.PREVIEW ? Math.ceil(n / 12) : n;
const ease = t => t*t*(3-2*t);
const mix = (a,b,t) => a + (b-a)*t;
const between = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));
const samples = (duration,f) => Array.from({ length:count(duration) },(_,i)=>f(i/(count(duration)-1)));
const repeat = (view,n) => samples(n,()=>view);

function journey() {
  const street = fronts.find(([key])=>key==='B-pedestre');
  const [,eye,facade] = street;
  const start = Math.atan2(eye[2]-facade[2],eye[0]-facade[0]);
  const initial = Math.hypot(eye[2]-facade[2],eye[0]-facade[0]);
  function shot(lift,angle) {
    // An exponential crane speed gives the first few metres as much
    // attention as the district. The same bay is held through the ascent.
    const h = Math.pow(136.26,lift)-1;
    const radius = initial+h*2.02;
    const a = start + angle*2*Math.PI;
    return ['percurso',[facade[0]+radius*Math.cos(a),eye[1]+h,facade[2]+radius*Math.sin(a)],
      [facade[0],facade[1]+h*.48,facade[2]]];
  }
  const up = samples(189,t=>shot(ease(t),0));
  // Long enough to read the river and the seats around the northward bend.
  const turn = (u,v,n) => samples(n,t=>shot(1,mix(u,v,ease(t))));
  const bearing = a => ((a+29.804-180)/360-start/(2*Math.PI)+1)%1;
  const west = bearing(292), north = bearing(334);
  const bend = shot(1,west), stop = shot(1,north);
  const end = ['consulta',[4.12,8.4,21.7],[3.746,.16,14.942]];
  const approach = samples(117,t=>{
    const s = ease(t);
    const p = between(eye,end[1],s);
    p[1] += Math.sin(s*Math.PI)*3.6;
    return ['consulta',p,between(facade,end[2],s)];
  });
  return [
    ...repeat(street,27), ...up, ...turn(0,west,190), ...repeat(bend,80),
    ...turn(west,north,102), ...repeat(stop,90),
    ...turn(north,1,304), ...up.slice().reverse(), ...repeat(street,26),
    ...approach, ...repeat(end,22),
  ];
}

function clips(maximum) {
  const turns = [.299,16,86].map((h,i)=>({
    name:['01-pedestre','02-obliqua','03-alta'][i],
    views:samples(361,t=>circle(h,360*t)),
  }));
  if(maximum) turns.push({name:'04-limite',views:samples(361,t=>limitOrbit(maximum,360*t))});
  return [{ name:'00-percurso', views:journey(), inspect:true },...turns];
}

function encoder(file) {
  const ff = spawn(process.env.FFMPEG || 'ffmpeg', [
    '-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0','-an','-pix_fmt','yuv420p','-c:v','libx264',
    '-threads','3','-preset','fast','-crf','16','-movflags','+faststart',file,
  ],{stdio:['pipe','ignore','inherit']});
  const done = once(ff,'close');
  let error;
  ff.stdin.on('error',e=>{error=e;});
  return {
    async write(bytes) {
      if(error) throw error;
      if(!ff.stdin.write(bytes)) await once(ff.stdin,'drain');
    },
    async close() {
      ff.stdin.end();
      assert.equal((await done)[0],0,file);
    },
  };
}

async function capture(ctx,clip,out,profile) {
  const {page,tables} = ctx;
  const stem = path.join(out,clip.name);
  const report = {profile,fps,poses:[],durationSource:'stepped',probe:[]};
  await pose(page,clip.views[0]);
  await page.waitForTimeout(600);
  report.initial = await snapshot(page);
  const video = encoder(stem+'.mp4');
  const frame = async () => video.write(await page.screenshot({type:'jpeg',quality:97,timeout:15000}));
  try {
    for(const [i,view] of clip.views.entries()) {
      const actual=await page.evaluate(async ([,position,target])=>{
        const root = window.reviewRoot();
        window.take={position,target};
        const prev=root.gl.info.render.frame;
        root.invalidate(2);
        for(let n=0;n<6;n++){
          await new Promise(r=>requestAnimationFrame(r));
          if(root.gl.info.render.frame>prev&&root.camera.position.distanceToSquared(
            root.camera.position.clone().fromArray(position))<1e-8)break;
        }
        return [root.camera.position.toArray(),root.controls.target.toArray(),root.camera.quaternion.toArray(),
          root.camera.fov,root.camera.zoom,root.camera.projectionMatrix.elements[8],root.camera.projectionMatrix.elements[9]];
      },view);
      for(let k=0;k<2;k++) assert(actual[k].every((v,j)=>Math.abs(v-view[k+1][j])<1e-4),clip.name+' pose '+i);
      await frame();
      if (clip.inspect && i>2 && clip.views[i-1]===view && clip.views[i+1]!==view && view[1][1]>100) {
        const n=Math.round(view[2][0]-view[1][0]);
        await page.screenshot({path:stem+'-rio-'+n+'.png'});
      }
      report.poses.push(actual);
      if(i%90===0) {
        console.log(clip.name,i,clip.views.length);
        report.probe.push({i,health:await snapshot(page)});
      }
    }
    if(clip.inspect){
      const {pixels} = (await project(page,rings(tables))).find(p=>p.code==='Q-D-01');
      const [x,y] = pixels[0];
      await page.mouse.move(x,y);
      await page.mouse.click(x,y);
      const header=page.locator('.commercial-map-details-panel h2').first();
      await header.filter({hasText:/Lote 0?1.*Quadra D/i}).waitFor({timeout:8000});
      const title=await header.innerText();
      assert.match(title,/Lote 0?1.*Quadra D/i);
      report.sheet = {x,y,title};
      for(let i=0;i<count(75);i++)await frame();
      await page.screenshot({path:stem+'-ficha.png'});
    }
    report.final=await snapshot(page);
    assert.equal(report.final.health.status,'ready');
    if(profile==='ultra') assert.equal(report.final.ultra,'active');
  } finally {
    fs.writeFileSync(stem+'.json',JSON.stringify(report));
    await video.close();
  }
}
async function main(){
  const [port,inventory,out,profile]=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const ctx=await setup(port,inventory,{rain:false,reducedMotion:'reduce'});
  try {
    if(profile==='ultra') await enter(ctx.page);
    const maximum = await ctx.page.evaluate(()=>window.reviewRoot().controls.maxDistance);
    assert(Number.isFinite(maximum) && maximum>0);
    const selected=clips(maximum).filter(c=>!process.env.CLIPS||new RegExp(process.env.CLIPS).test(c.name));
    assert(selected.length>0);
    for(const clip of selected.sort((a,b)=>Number(!!a.inspect)-Number(!!b.inspect))) {
      await capture(ctx,clip,out,profile);
    }
    assert.deepEqual(ctx.errors,[]);
    assert.deepEqual(ctx.fixture.mutations,[]);
  } catch (e) {
    await ctx.page.screenshot({path:path.join(out,'error.png')}).catch(()=>{});
    throw e;
  } finally { await ctx.close(); }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={journey,clips};

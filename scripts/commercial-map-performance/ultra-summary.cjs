// Aggregate only local timings/counts. Drop API identifiers, labels and raw paths.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { exclusive } = require('./ultra-lifecycle.cjs');
const round = n=>Number(n.toFixed(2));
function summary(values) {
  const s=[...values].sort((a,b)=>a-b),n=s.length;
  assert(n && s.every(Number.isFinite));
  const median=(s[Math.floor((n-1)/2)]+s[Math.floor(n/2)])/2;
  return {n,median:round(median),p95:n>=20?round(s[Math.ceil(n*.95)-1]):null};
}
function describe(report) {
  const {marks,times,resources,errors,final,selected}=report;
  assert.deepEqual(errors,[]);
  assert.match(selected,/Lote 0?1 .*Quadra D/i);
  assert.equal(final.health.status,'ready');
  assert.equal(final.health.contextLosses,0);
  const assets=resources.filter(r=>exclusive.test(r[0]));
  assert.deepEqual(assets,[]);
  const api=resources.filter(r=>r[0].startsWith('/rest/')).map(r=>r[0].slice(9)).sort();
  const ms={
    data:marks['essential-data:end'],draw:marks['first-draw'],ready:times.loaderClosed,
    interactive:marks['first-interactive'],controls:marks['controls-responsive'],
    gesture:times.gestureFrame,response:times.gestureFrame-times.pointer,
    sheet:times.sheetFrame,selection:times.sheetFrame-times.click,price:report.priceFrame,
  };
  return {tier:final.execution.tier,dpr:final.dpr,api,optional:assets.length,
    transferred:resources.reduce((s,r)=>s+r[4],0),ms:Object.fromEntries(Object.entries(ms).map(([k,v])=>[k,round(v)]))};
}
function compare(folder) {
  const rows=[],results=[];
  let browser,network,viewport;
  for(const q of ['detail','auto','fluidity']) {
    const dir=path.join(folder,q);
    if(!fs.existsSync(dir)) continue;
    const entries=fs.readdirSync(dir).filter(s=>/^[0-9]+-control$/.test(s)).sort();
    for(const [cache,file] of [['cold','cold.json'],['warm','result.json']]) {
      const sample=[];
      for(const label of entries) {
        const n=Number(label.split('-')[0]);
        const paths=[label,label.replace('control','candidate')].map(s=>path.join(dir,s,file));
        if(!paths.every(p=>fs.existsSync(p))) {
          assert(process.env.PARTIAL==='1','Incomplete comparison '+label);
          continue;
        }
        const [a,b]=paths.map(p=>{
          const report=JSON.parse(fs.readFileSync(p));
          ({browser,network,viewport}=report);
          return describe(report);
        });
        assert.equal(a.tier,b.tier);
        assert.equal(a.dpr,b.dpr);
        const sameApi=JSON.stringify(a.api)===JSON.stringify(b.api);
        sample.push({n,a,b});
        rows.push({q,cache,n,first:n%2?'control':'candidate',tier:a.tier,dpr:a.dpr,sameApi,
          requests:[a.api.length,b.api.length],bytes:[a.transferred,b.transferred],exclusive:[a.optional,b.optional],
          before:a.ms,after:b.ms});
      }
      if(!sample.length)continue;
      const fields={};
      for(const k of Object.keys(sample[0].a.ms)) {
        const control=summary(sample.map(s=>s.a.ms[k]));
        const candidate=summary(sample.map(s=>s.b.ms[k]));
        const pct=key=>round((candidate[key]/control[key]-1)*100);
        fields[k]={control,candidate,medianPct:pct('median'),p95Pct:control.p95==null?null:pct('p95')};
      }
      results.push({q,cache,n:sample.length,fields});
      console.log(q,cache,sample.length,...['data','ready','interactive','gesture','sheet'].map(k=>{
        const r=fields[k];return k+' '+r.control.median+' → '+r.candidate.median+' ('+r.medianPct+'%)';
      }));
    }
  }
  return {browser,network,viewport,results,rows};
}
if(require.main===module) {
  const [base,out]=process.argv.slice(2);
  const report=compare(base);
  console.log('API match',report.rows.filter(s=>s.sameApi).length,'/',report.rows.length);
  if(out)fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
}
module.exports={summary,compare};

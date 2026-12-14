// Only local Vite production builds, both generated with --manifest.
// A manifest edge to dynamicImports does not prove that the browser waited.
// Pair this check with the management, public and recovery waterfall tests.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const [base,candidate,output] = process.argv.slice(2);
const entry = 'src/pages/CommercialMapPage.tsx';
const park = 'src/features/commercial-map/public/park/PublicParkPage.tsx';
const area = 'src/features/commercial-map/public/PublicAreaMapPage.tsx';
const ultra = 'src/features/commercial-map/ultra-realistic/ultraPark.ts';

function graph(folder,enable) {
  const file = name=>fs.readFileSync(path.join(folder,name));
  const manifest = JSON.parse(file('.vite/manifest.json'));
  const assets = fs.readdirSync(path.join(folder,'assets')).map(name=>'assets/'+name);
  const canvas = Object.keys(manifest).filter(key=>/^assets\/CommercialMapCanvas-.*\.js$/.test(manifest[key].file));
  assert.equal(canvas.length,1,'single renderer');
  function collect(keys) {
    const visited = new Set(keys);
    const files = new Set();
    for (const key of visited) {
      const item = manifest[key];
      assert(item,'missing chunk '+key);
      for (const name of [item.file,...item.css||[],...item.assets||[]]) files.add(name);
      for (const dependency of item.imports||[]) visited.add(dependency);
    }
    return [...files];
  }
  const route = collect([entry]);
  const withRenderer = collect([entry,...canvas]);
  const shared = {route,withRenderer,publicPark:collect([park]),area:collect([area])};
  const size = new Map();
  function bytes(files) {
    const result={files:files.length,raw:0,gzip:0};
    for(const name of files) {
      if(!size.has(name)) {
        const b=file(name);
        size.set(name,[b.length,gzipSync(b).length]);
      }
      const [n,z]=size.get(name);
      result.raw+=n;
      result.gzip+=z;
    }
    return result;
  }
  const before={queryJS:bytes(route.filter(s=>s.endsWith('.js')))};
  for(const [name,files] of Object.entries(shared)) {
    assert(!files.some(f=>/\/(?:ultraPark-|ultraAssets\.worker-|maps\/ultra-realistic\/)/.test(f)),name+' pulled the optional package');
    before[name]=bytes(files);
  }
  if (!enable) return before;
  assert(manifest[ultra]?.isDynamicEntry,'landscape must stay behind import()');
  const modules=Object.values(manifest).filter(m=>m.dynamicImports?.includes(ultra)).map(m=>m.file);
  assert(modules.length && modules.every(m=>/CommercialMap(Canvas|Page)-/.test(m)));
  const worker = assets.filter(s=>s.includes('/ultraAssets.worker-'));
  assert.equal(worker.length,1);
  const cold=[...collect([ultra]).filter(f=>!withRenderer.includes(f)),...worker];
  const [name]=fs.readdirSync(path.join(folder,'maps/ultra-realistic')).filter(s=>/^manifest\./.test(s));
  const descriptor=file('maps/ultra-realistic/'+name);
  const data=JSON.parse(descriptor);
  const prepared=Object.values(data.essential).reduce((s,a)=>s+a.bytes,0);
  const qualified=prepared+descriptor.length+bytes(cold).raw;
  assert(qualified<=6*1024*1024,'critical payload above 6 MiB');
  return {before,modules,after:{cold,code:bytes(cold),prepared,manifestBytes:descriptor.length,qualified}};
}

const control=graph(base,false);
const {before,modules,after}=graph(candidate,true);
const delta={};
for(const [key,values] of Object.entries(before)){
  delta[key]=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v-control[key][k]]));
}
const result={control,candidate:before,delta,importers:modules,after};
if(output)fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({delta,after}));

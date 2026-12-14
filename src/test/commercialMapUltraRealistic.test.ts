import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { createUltraSession, requested } from '@/features/commercial-map/state/parkSession';
import { joinStreets, streetReturns, verge } from '@/features/commercial-map/ultra-realistic/approaches';
import { buildLateralResidentialRenderPlan } from '@/features/commercial-map/utils/lateralResidentialGeometry';
import { LATERAL_DISTRICT_STREET_MOUTHS } from '@/features/commercial-map/utils/lateralResidentialStreetIntegration';
import { createResidentialGround } from '@/features/commercial-map/utils/lateralResidentialAssets';
import { paintAtGrade, southEdge, walkEdge } from '@/features/commercial-map/ultra-realistic/avenue';
import { MANIFEST } from '@/features/commercial-map/ultra-realistic/package.generated';
import type { LandscapeManifest, Asset } from '@/features/commercial-map/ultra-realistic/package';
import { valleyBlocks } from '@/features/commercial-map/ultra-realistic/valleys';
import { unpack, records } from '@/features/commercial-map/ultra-realistic/decode';
import { decodeBanks } from '@/features/commercial-map/ultra-realistic/riparian';
import context from '@/features/commercial-map/data/territoryContext.generated.json';
import { closeMouth, junctionEdge } from '@/features/commercial-map/ultra-realistic/junction';
import { DISTRICT_STRIDE } from '@/features/commercial-map/ultra-realistic/district';
import { ACCESS_JUNCTION } from '@/features/commercial-map/data/accessJunctionReconstruction';
import { adaptParkAccessSpatialPlan } from '@/features/commercial-map/utils/parkAccessSpatialPlanAdapter';
import { buildParkAccessRenderModel, disposeParkAccessRenderModel } from '@/features/commercial-map/utils/parkAccessInfrastructure';
import { gardenLeaf, plantedBed } from '@/features/commercial-map/ultra-realistic/garden';
import { instanceTemplates } from '@/features/commercial-map/ultra-realistic/regionalGeometry';
import { leafFloor, woodlandBounds } from '@/features/commercial-map/ultra-realistic/woodland';
import { pavementReturns } from '@/features/commercial-map/ultra-realistic/thresholds';
import { PARK_ACCESS_SPATIAL_PLAN } from '@/features/commercial-map/data/parkAccessSpatialPlan';
import { PAVILION_COURTYARD } from '@/features/commercial-map/data/pavilionCourtyard';
import { OFFICIAL_EXTERIOR_ENTITIES } from '@/features/commercial-map/data/officialExterior2026';
import { BoxGeometry, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, Raycaster, Scene } from 'three';

const root = 'public/maps/ultra-realistic';
const load = (asset:Asset) => readFileSync(join(root,asset.file));
const pack:LandscapeManifest = JSON.parse(load(MANIFEST).toString('utf8'));
const inflate = (asset:Asset) => new Uint8Array(gunzipSync(load(asset))).buffer;
const { terrain, city, shelter } = pack.essential;

describe('Mapa Comercial | sessão do Ultra Realista',()=>{
  it('não persiste preferência nem aceita respostas de uma geração anterior',()=>{
    const s = createUltraSession();
    const state = s.store.getState;
    expect(requested(state().status)).toBe(false);
    s.start();
    const id = state().generation;
    s.start();
    expect(state().generation).toBe(id);
    expect(state().status).toEqual({ phase:'preparing', step:'park' });
    s.stop();
    s.report(id,{ phase:'active' });
    expect(state().status.phase).toBe('inactive');
    s.start();
    const next = state().generation;
    s.report(id,{phase:'recovery',reason:'asset'});
    expect(state().status.phase).toBe('preparing');
    s.report(next,{phase:'refining'});
    s.start();
    expect(state().status.phase).toBe('refining');
    s.report(next,{phase:'active',degraded:true});
    expect(requested(state().status)).toBe(true);
    s.report(next,{phase:'recovery',reason:'context'});
    s.report(next,{phase:'active'});
    expect(requested(state().status)).toBe(false);
    s.start();
    expect(state().generation).toBeGreaterThan(next);
    expect(createUltraSession().store.getState().status).toEqual({phase:'inactive'});
  });

  it('confere o manifesto empacotado, hashes, atlas e setores, sem arquivo órfão',()=>{
    const required = [MANIFEST,...Object.values(pack.essential)];
    expect(required.reduce((sum,a)=>sum+a.bytes,0)).toBeLessThan(6*1024*1024);
    const assets = [...required,pack.horizon.aerial,pack.horizon.valleys,pack.horizon.optics,pack.horizon.banks,...pack.refinements];
    expect(readdirSync(root).sort()).toEqual([...assets.map(a=>a.file),'creditos.html'].sort());
    for (const a of assets) {
      const bytes = load(a);
      expect(bytes.length,a.file).toBe(a.bytes);
      expect(createHash('sha256').update(bytes).digest('hex'),a.file).toBe(a.sha256);
      expect(a.file).toContain(a.sha256.slice(0,16));
    }
    for (const a of [terrain,city,shelter]) expect(inflate(a).byteLength).toBe(a.unpacked);
    expect(shelter.unpacked).toBe(2048**2);
    expect(pack.scale).toBe(.15);
    expect(pack.extentM).toBe(70000);
    expect(pack.ground * pack.scale).toBeCloseTo(-.08,8);
  });

  it('recompõe as coordenadas codificadas por coluna sem arredondar nem alterar a origem',()=>{
    const start=3;
    for(const stride of [8,12,20]) {
      const n=41;
      const original=Uint8Array.from({length:stride*n},(_,i)=>(i*211+79)^(i>>3));
      const packed=new Uint8Array(original.length+start);
      for(let i=0;i<n;i++) for(let j=0;j<stride;j++) {
        packed[start+j*n+i]=original[i*stride+j]-(j<6&&i?original[(i-1)*stride+j]:0);
      }
      const copy=packed.slice();
      const restored=new Uint8Array(n*stride);
      records(packed,start,n,stride,restored);
      expect(restored).toEqual(original);
      expect(packed).toEqual(copy);
      expect(()=>records(packed,start+1,n,stride,restored)).toThrow('Bloco truncado');
    }
  });

  it('mantém a mata ciliar georreferenciada apenas nas duas faixas ópticas',()=>{
    const {banks}=pack.horizon;
    const payload=new Uint8Array(inflate(banks));
    const expected=[334.2,291.9];
    expect(banks.areas.map(a=>a.angle)).toEqual(expected);
    expect(banks.areas.reduce((v,a)=>v+8*a.instances,0)).toBe(payload.byteLength);
    for(const i of [0,1]){
      const {x,z,values}=decodeBanks(pack,payload,i);
      expect(values.every(Number.isFinite)).toBe(true);
      const [e,n]=pack.axes.map(([a,b])=>a*x+b*z);
      expect((Math.atan2(e,n)*180/Math.PI+360)%360).toBeCloseTo(expected[i],6);
      let min=Infinity,max=-Infinity,width=0,top=0;
      const len=Math.hypot(x,z);
      for(let k=0;k<values.length;k+=8){
        const a=x+values[k],b=z+values[k+2];
        width=Math.max(width,Math.abs((x*b-z*a)/len));
        min=Math.min(min,Math.hypot(a,b));
        max=Math.max(max,Math.hypot(a,b));
        top=Math.max(top,values[k+4]);
      }
      expect(min).toBeGreaterThan(24000);
      expect(max).toBeLessThan(50000);
      expect(width).toBeLessThan(1000);
      expect(top).toBeGreaterThan(12);
      expect(()=>decodeBanks(pack,payload.slice(4),i)).toThrow();
    }
  });

  it('cobre todos os azimutes, sem sobreposição ou degrau nas junções de LOD',()=>{
    const tiles = unpack(pack,inflate(terrain),inflate(city));
    expect(tiles).toHaveLength(88);
    expect(tiles.reduce((s,t)=>s+t.buildings.length/13,0)).toBe(pack.summary.buildings.count);
    expect(pack.summary.buildings.count).toBe(70692);
    // Roof centres decoded from blocks beyond the old 15.5 km cutoff.
    // IBGE 2022 polygons 58724, 151561 and 152024, respectively.
    for (const [x,z] of [[-9363.66,-13764.514],[-585.158,-17411.313],[-7840.083,-14040.288]]) {
      const block = tiles.find(t=>Math.max(Math.abs(x-t.x),Math.abs(z-t.z))<=t.size/2);
      expect(block).toBeDefined();
      const {x:cx,z:cz,buildings} = block!;
      let nearest=Infinity;
      for (let i=0;i<buildings.length;i+=13) {
        nearest=Math.min(nearest,Math.hypot(x-cx-buildings[i],z-cz-buildings[i+2]));
      }
      expect(nearest).toBeLessThan(.003);
    }
    const outside = pack.summary.stands.reduce((sum,s)=>sum+s.placed,0);
    expect(tiles.reduce((s,t)=>s+t.foliage.length/8,0)).toBe(outside+context.trees.length);
    expect(pack.summary.canopies).toBe(outside+context.trees.length);
    expect(outside).toBeGreaterThan(120000);
    const near=tiles.filter(t=>!t.level);
    for (const {center} of context.trees) {
      const [x,z]=center.map(v=>v/.15);
      let found=false;
      for (const t of near) {
        if (Math.max(Math.abs(x-t.x),Math.abs(z-t.z))>t.size/2+.01) continue;
        for (let i=0;i<t.foliage.length;i+=8) {
          if (Math.hypot(x-t.x-t.foliage[i],z-t.z-t.foliage[i+2])<.01) found=true;
        }
      }
      expect(found).toBe(true);
    }
    expect(tiles.reduce((s,t)=>s+t.size**2,0)).toBe((pack.levels.at(-1)!*2)**2);
    const edges = new Map<string,number>();
    let matches=0, maxResidual=0;
    for (const t of tiles) {
      const {size,divisions:n,terrain:g}=t;
      expect(g.every(Number.isFinite)).toBe(true);
      for (const other of tiles) if (other!==t) {
        if (Math.abs(other.x-t.x)<(size+other.size)/2 && Math.abs(other.z-t.z)<(size+other.size)/2) {
          throw new Error('Área duplicada no pacote');
        }
      }
      for (let j=0;j<=n;j++) for (let i=0;i<=n;i++) {
        if (i*j*(n-i)*(n-j)) continue;
        const at = (j*(n+1)+i)*8;
        const key = [t.x+g[at],t.z+g[at+2]].join('/');
        if (edges.has(key)) {
          maxResidual = Math.max(maxResidual,Math.abs(edges.get(key)!-g[at+1]));
          matches++;
        } else edges.set(key,g[at+1]);
      }
    }
    expect(matches).toBeGreaterThan(4000);
    expect(maxResidual).toBe(0);
    for (let az=0;az<360;az++) for (const r of [5000,15000,50000,69999,70000]) {
      const x = r*Math.sin(az*Math.PI/180), z = r*Math.cos(az*Math.PI/180);
      expect(tiles.some(t=>Math.max(Math.abs(x-t.x),Math.abs(z-t.z))<=t.size/2)).toBe(true);
    }
  });

  it('mantém os dois recortes do Rio Uruguai na superfície do bloco-pai, sem degraus',()=>{
    const asset=pack.horizon.valleys;
    const raw=inflate(asset);
    expect(raw.byteLength).toBe(asset.unpacked);
    const children=[...valleyBlocks(pack,raw)];
    const tiles=unpack(pack,inflate(terrain),inflate(city));
    expect(children).toHaveLength(9);
    let count=0,max=0;
    for(const child of children){
      const bounds=asset.bounds.find(([a,b,c,d])=>child.x>a&&child.x<c&&child.z>b&&child.z<d)!;
      expect(child.terrain.every(Number.isFinite)).toBe(true);
      for(let i=0;i<child.terrain.length;i+=8){
        const x=child.x+child.terrain[i], z=child.z+child.terrain[i+2];
        if(x!==bounds[0]&&x!==bounds[2]&&z!==bounds[1]&&z!==bounds[3])continue;
        const t=tiles.find(p=>Math.max(Math.abs(x-p.x),Math.abs(z-p.z))<=p.size*.5)!;
        const n=t.divisions;
        const u=(x-t.x+t.size/2)*n/t.size, v=(z-t.z+t.size/2)*n/t.size;
        const a=Math.min(Math.floor(u),n-1), b=Math.min(Math.floor(v),n-1);
        const y=(i:number,j:number)=>t.terrain[8*(j*(n+1)+i)+1];
        const du=u-a, dv=v-b;
        // gridIndex uses the shared NE/SW diagonal. On a tile's east or
        // south edge the point belongs to the second triangle of its cell.
        const parent = du + dv <= 1
          ? y(a,b)+(y(a+1,b)-y(a,b))*du+(y(a,b+1)-y(a,b))*dv
          : y(a+1,b+1)+(y(a,b+1)-y(a+1,b+1))*(1-du)+(y(a+1,b)-y(a+1,b+1))*(1-dv);
        max=Math.max(max,Math.abs(parent-child.terrain[i+1]));
        count++;
      }
    }
    expect(count).toBeGreaterThan(2300);
    expect(max).toBeLessThan(.0001);
    expect(()=>[...valleyBlocks(pack,raw.slice(0,-2))]).toThrow();
  });

  it('rejeita pacotes parciais e offsets alterados antes de publicar a cena',()=>{
    const raw=inflate(terrain), urban=inflate(city);
    expect(()=>unpack(pack,raw.slice(0,-4),urban)).toThrow();
    expect(()=>unpack(pack,raw,urban.slice(0,-1))).toThrow();
    const outOfOrder:LandscapeManifest=JSON.parse(JSON.stringify(pack));
    outOfOrder.sectors[0][3]++;
    expect(()=>unpack(outOfOrder,raw,urban)).toThrow('Ordem dos blocos');
  });

  it('mantém sedes e recortes do Uruguai na direção certa a partir do norte verdadeiro',()=>{
    const { cities, stations }=pack.horizon;
    expect(cities.filter(c=>c.country==='BR')).toHaveLength(49);
    expect(cities.filter(c=>c.country==='AR')).toHaveLength(18);
    expect(new Set(cities.map(c=>c.country+'/'+c.name)).size).toBe(cities.length);
    expect(cities.every(c=>Math.hypot(c.x,c.z)<=70000)).toBe(true);
    function bearing(x:number,z:number) {
      const [east,north] = pack.axes.map(([a,b])=>x*a+z*b);
      return (Math.atan2(east,north)*180/Math.PI+360)%360;
    }
    for (const [az,x,y,z,bx,by,ax,ay] of stations) {
      expect(bearing(x,z)).toBeCloseTo(az,2);
      expect(Math.hypot(x,z)).toBeLessThanOrEqual(70000);
      expect(y).toBeLessThan(0);
      expect([bx,by,ax,ay].every(Number.isFinite)).toBe(true);
      expect(by).toBeGreaterThan(0);
      expect(ay).toBeLessThan(0);
    }
    for (const [name,az,distance] of [['Porto Mauá',328,35.4],['Porto Vera Cruz',286,43.3]] as const) {
      const p=cities.find(c=>c.name===name)!;
      expect(Math.round(bearing(p.x,p.z))).toBe(az);
      expect(Math.hypot(p.x,p.z)/1000).toBeCloseTo(distance,1);
      expect(stations.some(s=>s[0]===az)).toBe(true);
    }
  });

  it('preserva os triângulos da rótula e fecha a fresta entre as duas normais da avenida',()=>{
    for (const reducedGraphics of [false,true]) {
      const model=buildParkAccessRenderModel(adaptParkAccessSpatialPlan(),{reducedGraphics});
      const asphalt=model.geometries.asphalt!;
      const count=asphalt.index!.count;
      const sealed=closeMouth(asphalt)!;
      const cast = new Raycaster();
      cast.ray.origin.set(-46.186,1,27.55);
      cast.ray.direction.set(0,-1,0);
      const mesh=new Mesh(asphalt,new MeshBasicMaterial());
      try {
        expect(cast.intersectObject(mesh,false)).toHaveLength(0);
        mesh.geometry=sealed;
        expect(sealed.index!.count).toBe(count+3);
        expect(asphalt.index!.count).toBe(count);
        expect(sealed.attributes.position.array).toEqual(asphalt.attributes.position.array);
        expect(cast.intersectObject(mesh,false)[0].point.y).toBeCloseTo(ACCESS_JUNCTION.elevation,5);
      } finally {
        sealed.dispose();
        mesh.material.dispose();
        disposeParkAccessRenderModel(model);
      }
    }
    const curb=junctionEdge();
    expect(curb.geometry.attributes.position.count).toBeGreaterThan(90);
    expect(curb.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    curb.geometry.dispose();
    curb.material.dispose();
  });

  it('encaixa os beirais sem alterar as posições das quadras e orienta as fachadas pela rua',()=>{
    const tiles=unpack(pack,inflate(terrain),inflate(city));
    const kinds = Array(5).fill(0);
    let maxCos=0,minCos=0;
    for (const {district:g,level} of tiles) {
      expect(g.length%(DISTRICT_STRIDE*3)).toBe(0);
      if (level) expect(g.length).toBe(0);
      expect(g.every(Number.isFinite)).toBe(true);
      for(let i=0;i<g.length;i+=DISTRICT_STRIDE) {
        kinds[g[i+5]]++;
        if(g[i+5]===0) {
          minCos=Math.min(minCos,g[i+12]);
          maxCos=Math.max(maxCos,g[i+12]);
        }
      }
    }
    expect([minCos,maxCos]).toEqual([-1,1]);
    expect(kinds.every(v=>v>0)).toBe(true);
    expect(kinds[2]).toBe(kinds[3]);
    expect(kinds[3]).toBe(kinds[4]);
    expect(pack.summary.buildings.trimmed.every(b=>b.clearanceM>1.5)).toBe(true);
    expect(pack.summary.buildings.trimmed.some(b=>b.overlapM2>4.9)).toBe(true);
  });

  it('liga as quatro ruas à cota e à curva da Benvenuto sem cobrir a faixa nem alterar o bairro de origem',()=>{
    const cells=buildLateralResidentialRenderPlan();
    const original=createResidentialGround(cells.flatMap(c=>c.surfaces));
    const p=original.attributes.position;
    const detail=joinStreets(original);
    const district=new Mesh(detail);
    const shoulder=verge();
    const cast=new Raycaster();
    cast.ray.direction.set(0,-1,0);
    let joined=0;
    for(let i=0;i<p.count;i++) {
      const road=detail.attributes.position;
      if (Math.abs(road.getY(i)-ACCESS_JUNCTION.elevation)>1e-6) continue;
      expect(road.getX(i)).toBe(p.getX(i));
      expect(road.getZ(i)).toBeCloseTo(southEdge(p.getX(i)),5);
      expect((p.getY(i)-road.getY(i))/.15).toBeCloseTo(.27,5);
      joined++;
    }
    expect(joined).toBe(8);
    for(const m of LATERAL_DISTRICT_STREET_MOUTHS) {
      for(const k of [.05,.5,.95]) {
        const x=m.roadMinX+k*(m.roadMaxX-m.roadMinX);
        cast.ray.origin.set(x,2,southEdge(x)+.003);
        expect(cast.intersectObject(shoulder,false)).toHaveLength(0);
        expect(cast.intersectObject(district,false)[0]?.point.y).toBeCloseTo(ACCESS_JUNCTION.elevation,4);
      }
    }
    original.dispose();
    detail.dispose();
    shoulder.geometry.dispose();
    shoulder.material.dispose();
    if(!Array.isArray(district.material)) district.material.dispose();
  });

  it('recolhe apenas as oito pontas de meio-fio e restaura todas as matrizes',()=>{
    const scene=new Scene();
    const district=new Object3D(), item=new Object3D();
    district.name='lateral-residential-district';
    scene.add(district);
    const items=buildLateralResidentialRenderPlan().flatMap(cell=>cell.batches.masonry);
    const material=new MeshBasicMaterial({name:'district-masonry'});
    const mesh=new InstancedMesh(undefined,material,items.length);
    district.add(mesh);
    items.forEach(({position,rotation,scale},i)=>{
      item.position.fromArray(position);
      item.rotation.set(...rotation);
      item.scale.fromArray(scale);
      item.updateMatrix();
      mesh.setMatrixAt(i,item.matrix);
    });
    const input=mesh.instanceMatrix.array.slice();
    const show=streetReturns(scene);
    show(true);
    const moved=items.filter((v,i)=>input[16*i+14]!==mesh.instanceMatrix.array[16*i+14]);
    expect(moved).toHaveLength(8);
    for (const curb of moved) {
      expect(curb.id).toMatch(/^district-.+-curb-/);
      mesh.getMatrixAt(items.indexOf(curb),item.matrix);
      const t=item.matrix.elements;
      expect(t[14]-Math.abs(t[2])*.5).toBeCloseTo(walkEdge(t[12]),5);
      expect(t[14]+Math.abs(t[2])*.5).toBeCloseTo(curb.position[2]+curb.scale[0]*.5,5);
    }
    show(false);
    expect(mesh.instanceMatrix.array).toEqual(input);
    mesh.geometry.dispose();
    mesh.dispose();
    material.dispose();
  });

  it('apoia a pintura da Benvenuto na pista unificada sem escrever no modelo comum',()=>{
    const model=buildParkAccessRenderModel(adaptParkAccessSpatialPlan());
    const {asphalt,whiteMarkings,yellowMarkings}=model.geometries;
    const material=new MeshBasicMaterial();
    const deck=new Mesh(asphalt!,material);
    const probe=new Raycaster();
    probe.ray.direction.set(0,-1,0);
    try {
      for (const original of [whiteMarkings!,yellowMarkings!]) {
        const old = original.attributes.position.array.slice();
        const paint = paintAtGrade(original);
        expect(original.attributes.position.array).toEqual(old);
        const p=paint.attributes.position;
        for (let i=0;i<p.count;i++) {
          probe.ray.origin.set(p.getX(i),2,p.getZ(i));
          const hit=probe.intersectObject(deck,false)[0];
          expect(hit?.point.y).toBeCloseTo(ACCESS_JUNCTION.elevation,5);
          expect((p.getY(i)-hit.point.y)/.15).toBeCloseTo(.003,5);
        }
        paint.dispose();
      }
    } finally {
      material.dispose();
      disposeParkAccessRenderModel(model);
    }
  });

  it('mantém a serrapilheira sobre o solo de apoio sem cobrir o passeio',()=>{
    const { woodlandPath }=PARK_ACCESS_SPATIAL_PLAN;
    const [x,z,w,h]=woodlandBounds;
    const seen = new Set<number>();
    for(const [a,b] of woodlandPath.centerline) expect(leafFloor(a,b)).toBeUndefined();
    for(let a=x;a<x+w;a+=.087) for(let b=z;b<z+h;b+=.081) {
      const y=leafFloor(a,b);
      if(y!==undefined) seen.add(y);
    }
    expect([...seen].sort()).toEqual([.025,.031,.032]);
    expect(leafFloor(x-1,z-1)).toBeUndefined();
  });

  it('conserva a caixa das floreiras e a continuidade do pecíolo, lâmina e nervura',()=>{
    const planter=plantedBed();
    planter.computeBoundingBox();
    expect(planter.boundingBox!.min.toArray()).toEqual([-.5,-.5,-.5]);
    expect(planter.boundingBox!.max.toArray()).toEqual([.5,.5,.5]);
    planter.dispose();
    for(const palm of [true,false]) {
      const {geometry,material}=gardenLeaf(palm);
      const {position,normal,uv,color}=geometry.attributes;
      expect([normal.count,uv.count,color.count]).toEqual([position.count,position.count,position.count]);
      expect(Object.values(geometry.attributes).every(a=>a.array.every(Number.isFinite))).toBe(true);
      expect(geometry.index!.array.every(i=>i<position.count)).toBe(true);
      if (!palm) {
        geometry.computeBoundingBox();
        expect(geometry.boundingBox!.min.y).toBeLessThan(-.7);
        expect(geometry.boundingBox!.max.y).toBeGreaterThan(.28);
      }
      geometry.dispose();
      material.dispose();
    }
  });

  it('troca só o topo da copa e preserva localização, identidade e silhueta das faces verticais',()=>{
    const make=instanceTemplates();
    const data=new Float32Array([1,2,3,4,5,6,7,8]);
    const close=make(data,false,true), far=make(data,false,false);
    for(const family of [close,far]) {
      expect(family.instanceCount).toBe(1);
      expect(family.attributes.place.getX(0)).toBe(1);
      expect(family.attributes.form.getW(0)).toBe(8);
    }
    const nearby=close.attributes.position, remote=far.attributes.position;
    expect(nearby.array.slice(0,54)).toEqual(remote.array.slice(0,54));
    expect(new Set(Array.from({length:nearby.count-18},(_,i)=>nearby.getY(i+18))).size).toBe(3);
    expect(new Set(Array.from({length:remote.count-18},(_,i)=>remote.getY(i+18))).size).toBe(1);
    close.dispose();
    far.dispose();
  });

  it('faz o retorno da soleira somente dentro da pegada oficial da respectiva plataforma',()=>{
    for(const id of ['B3','B4','B5']) {
      const scene=new Scene();
      const shell=new Object3D();
      shell.name='architecture-2026:'+id;
      scene.add(shell);
      expect(pavementReturns(scene)).toBeUndefined();
      const ring=OFFICIAL_EXTERIOR_ENTITIES.find(e=>e.publicIdentifier===id)!.geometry.coordinates[0];
      const left=Math.min(...ring.map(([x])=>x)),right=Math.max(...ring.map(([x])=>x));
      const front=Math.min(...ring.map(([,z])=>z));
      const geo=new BoxGeometry(right-left-.2,.03,.8);
      const mat=new MeshBasicMaterial();
      const slab=new InstancedMesh(geo,mat,1);
      slab.name='pavilion-finish:platform';
      shell.add(slab);
      shell.position.set((left+right)/2,0,front+.5);
      const returns=pavementReturns(scene)!;
      returns.geometry.computeBoundingBox();
      const box=returns.geometry.boundingBox!;
      expect(box.min.x).toBeCloseTo(left,5);
      expect(box.max.x).toBeCloseTo(right,5);
      expect(box.min.z).toBeCloseTo(front,5);
      expect(box.max.y).toBeCloseTo(PAVILION_COURTYARD.elevation,5);
      expect(box.max.z).toBeLessThan(front+1.01);
      const caster = new Raycaster();
      caster.ray.origin.set((left+right)/2,1,front+.04);
      caster.ray.direction.set(0,-1,0);
      expect(caster.intersectObject(returns,false)).toHaveLength(0);
      shell.position.z+=.5;
      expect(pavementReturns(scene)).toBeUndefined();
      returns.geometry.dispose();
      returns.material.dispose();
      mat.dispose();
      geo.dispose();
      slab.dispose();
    }
  });
});

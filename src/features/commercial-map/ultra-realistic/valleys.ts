import {
  Group, HalfFloatType, Mesh, NoToneMapping, Scene, Sphere, Vector3, Vector4, WebGLRenderTarget,
  type ShaderMaterial, type Texture,
} from 'three';
import { checked, type LandscapeManifest } from './package';
import { surface, gridIndex } from './regionalGeometry';
import { checkDevice, transferFence } from './textures';
import type { Request } from './runtime';

const cells=128, side=cells+1, step=36, size=cells*step;
type Block={x:number;z:number;terrain:Float32Array};

// The outer lines advance in exact 1/256 m increments to represent each
// eighth of the 1/32 m parent grid without a new vertical rounding error.
export function* valleyBlocks(data:LandscapeManifest,bytes:ArrayBuffer):Generator<Block> {
  let offset=0;
  const count=side*side;
  for(const [left,top,right,end] of data.horizon.valleys.bounds) {
    for(let z=top;z<end;z+=size) for(let x=left;x<right;x+=size) {
      const initial=new DataView(bytes,offset,side*4);
      offset+=side*4;
      const delta=new Int16Array(bytes,offset,cells*side);
      offset+=delta.byteLength;
      const normal=new Int8Array(bytes,offset,count*2);
      offset+=normal.length;
      const terrain=new Float32Array(count*8);
      for(let i=0;i<side;i++) {
        let height=initial.getInt32(4*i,true);
        for(let j=0;j<side;j++) {
          const k=i*side+j;
          if(j)height+=delta[i*cells+j-1];
          terrain[k*8]=j*step-size*.5;
          terrain[k*8+1]=height/256+data.ground;
          terrain[k*8+2]=i*step-size*.5;
          terrain[k*8+3]=normal[k*2]/127;
          terrain[k*8+4]=1;
          terrain[k*8+5]=normal[k*2+1]/127;
          terrain[k*8+6]=j/cells;
          terrain[k*8+7]=i/cells;
        }
      }
      yield {x:x+size*.5,z:z+size*.5,terrain};
    }
  }
  if(offset!==bytes.byteLength)throw new Error('Dimensão do vale incompatível');
}

export function valleyDetail(req:Request,data:LandscapeManifest,land:ShaderMaterial,
  charts:Vector4[],nextFrame:()=>Promise<void>, detail:()=>Texture) {
  const group=new Group();
  const gl=req.get().gl;
  const {signal}=req;
  const tiles:{sphere:Sphere;terrain:Mesh}[]=[];
  let bytes=0, requested=false, failed=false, ready=false;
  let target:WebGLRenderTarget | undefined;

  function release() {
    target?.dispose();
    target=undefined;
    for(const tile of tiles) tile.terrain.geometry.dispose();
    group.clear();
    tiles.length=0;
    bytes=0;
  }
  function prepare(mesh:Mesh) {
    const stage=new Scene();
    const old=gl.getRenderTarget(),face=gl.getActiveCubeFace(),level=gl.getActiveMipmapLevel();
    const {autoUpdate,needsUpdate}=gl.shadowMap;
    const tone=gl.toneMapping;
    try {
      gl.shadowMap.autoUpdate=gl.shadowMap.needsUpdate=false;
      gl.toneMapping=NoToneMapping;
      gl.setRenderTarget(target!);
      mesh.geometry.setDrawRange(0,3);
      stage.add(mesh);
      gl.render(stage,req.get().camera);
    } finally {
      mesh.removeFromParent();
      mesh.geometry.setDrawRange(0,Infinity);
      gl.setRenderTarget(old,face,level);
      gl.toneMapping=tone;
      gl.shadowMap.autoUpdate=autoUpdate;
      gl.shadowMap.needsUpdate=needsUpdate;
    }
  }
  async function load() {
    const asset=data.horizon.valleys;
    const input=await checked(asset,signal);
    const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'));
    const raw=await new Response(stream).arrayBuffer();
    signal.throwIfAborted();
    if(raw.byteLength!==asset.unpacked)throw new Error('Relevo incompleto');
    const index=gridIndex(cells);
    bytes=index.array.byteLength;
    target=new WebGLRenderTarget(1,1,{type:HalfFloatType});
    for(const tile of valleyBlocks(data,raw)) {
      await nextFrame();
      signal.throwIfAborted();
      const mesh=new Mesh(surface(tile,index),land);
      mesh.position.set(tile.x*data.scale,0,tile.z*data.scale);
      mesh.scale.setScalar(data.scale);
      mesh.updateMatrix();
      mesh.matrixAutoUpdate=false;
      mesh.renderOrder=-20;
      mesh.name='Vale do Uruguai • '+tile.x+'/'+tile.z;
      mesh.frustumCulled=false;
      mesh.raycast=()=>undefined;
      const block=new Vector4(tile.x,tile.z,size,-1);
      const radius=Math.max(Math.abs(tile.x),Math.abs(tile.z))+size*.5;
      const level=data.levels.findIndex(limit=>radius<=limit);
      const parent=charts[Math.min(level+1,charts.length-1)];
      const sphere=new Sphere(new Vector3().copy(mesh.position),(size*.708+120)*data.scale);
      tiles.push({sphere,terrain:mesh});
      mesh.onBeforeRender=()=>{
        land.uniforms.block.value=block;
        land.uniforms.chart.value=charts[level];
        land.uniforms.parent.value=parent;
        land.uniforms.detailWeight.value=0;
        land.uniforms.detail.value=detail();
        land.uniformsNeedUpdate=true;
      };
      bytes+=tile.terrain.byteLength;
      prepare(mesh);
    }
    // One transaction for all nine children. Even after a successful transfer
    // the coarse parent stays until every vertex and index buffer is resident.
    const fence=transferFence(gl);
    try { while(!fence.ready())await nextFrame(); }
    finally { fence.dispose(); }
    checkDevice(gl);
    signal.throwIfAborted();
    target.dispose();
    target=undefined;
    tiles.forEach(tile=>group.add(tile.terrain));
    ready=true;
    land.uniforms.precise.value=1;
    if(!document.hidden&&req.view().presenting) req.get().invalidate();
  }
  return {
    group, tiles,
    ready:()=>ready,
    request() {
      if(requested||signal.aborted) return;
      requested=true;
      void load().catch(()=>{
        release();
        if(!signal.aborted) {
          failed=true;
          console.warn('Mapa • mantendo o relevo regional no vale do Uruguai');
        }
      });
    },
    stats:()=>({ valleyTiles:ready?tiles.length:0,valleyBytes:bytes,valleyFallback:failed }),
    dispose() {
      group.removeFromParent();
      release();
    },
  };
}

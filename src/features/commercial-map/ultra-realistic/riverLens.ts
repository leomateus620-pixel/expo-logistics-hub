import {
  Color, Frustum, Group, HalfFloatType, Matrix4, Mesh, NoToneMapping, PerspectiveCamera, PlaneGeometry,
  Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget,
  type Sphere,
} from 'three';
import { estimateBytes, upload } from './textures';
import type { valleyDetail } from './valleys';
import { bitmap, type LandscapeManifest } from './package';
import { riparian } from './riparian';
import type { Texture } from 'three';
import type { Request } from './runtime';
import type { RegionalLight } from './regionalLight';

// The line of sight through both the source DSM and the final triangulation
// is narrow. These are viewing directions, not coordinates of a ferry, a
// national boundary or an assertion that the whole channel can be seen.
const directions = [
  { bearing:334.2, distance:41000, y:-341, min:327, max:336, low:445 },
  { bearing:291.9, distance:45400, y:-382, min:285, max:294, low:630 },
] as const;

type Block = { terrain: Mesh; sphere: Sphere };
export function riverLens(req:Request, light:RegionalLight, blocks:Block[], data:LandscapeManifest, scale:number, optics:{value:Vector4}, valleys:ReturnType<typeof valleyDetail>, woods:ShaderMaterial, nextFrame:()=>Promise<void>) {
  const { gl }=req.get();
  const { axes, horizon }=data;
  let chart:Texture | undefined;
  let grove:Awaited<ReturnType<typeof riparian>> | undefined;
  let attempted=false, unavailable=false;
  const [width,height]=horizon.optics.pixels;
  const small=gl.capabilities.maxTextureSize<height;
  function refresh() {
    dirty=true;
    if(!req.signal.aborted && req.view().presenting&&!document.hidden) req.get().invalidate();
  }
  async function shoreline() {
    attempted=true;
    try {
      // At most one optical asset in flight in parallel with the valley.
      // Until the new texture is usable the standard river stays visible.
      const image=await bitmap(horizon.optics,req.signal,small);
      try {
        await nextFrame();
        req.signal.throwIfAborted();
      } catch (error) {
        image.close();
        throw error;
      }
      chart=upload(gl,image,true);
      refresh();
      const result=await riparian(data,req.signal,woods,nextFrame);
      if(req.signal.aborted) { result.dispose();return; }
      grove=result;
      refresh();
    } catch {
      if(!req.signal.aborted) {
        unavailable=true;
        console.warn('Mapa • mantendo a última resolução disponível na luneta');
        refresh();
      }
    }
  }
  const group=new Group();
  group.name='Luneta • Rio Uruguai';
  group.renderOrder=100000;
  group.visible=false;
  const windowRect=new Vector4();
  const blit=new ShaderMaterial({
    name:'Rio • óptica',
    uniforms:{ box:{value:windowRect}, dimensions:{value:new Vector2()}, capture:{value:null} },
    transparent:true, depthTest:false, depthWrite:false,
    vertexShader:`varying vec2 coord;
    uniform vec4 box;
    void main(){
      coord=uv;
      gl_Position=vec4(box.xy+uv*box.zw,0.,1.);
    }`,
    fragmentShader:`varying vec2 coord;
    uniform sampler2D capture;
    uniform vec2 dimensions;
    void main(){
      vec2 corners = max(vec2(0.),vec2(14.) - min(coord,1.-coord)*dimensions);
      float alpha = 1.-smoothstep(13.5,14.,length(corners));
      gl_FragColor=vec4(texture2D(capture,coord).rgb,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const plane=new Mesh(new PlaneGeometry(),blit);
  plane.raycast=()=>undefined;
  plane.frustumCulled=false;
  plane.renderOrder=group.renderOrder;
  group.add(plane);
  const camera=new PerspectiveCamera();
  const source=new Scene();
  source.matrixWorldAutoUpdate=false;
  const background=new Color();
  source.background=background;
  const frustum=new Frustum();
  const crop=new Matrix4();
  const at=new Vector3();
  const last=new Matrix4();
  const previous=new Matrix4();
  let timer=0;
  let target:WebGLRenderTarget | undefined;
  let station:typeof directions[number] | undefined;
  let settled=false;
  let dirty=true;
  let sky='';
  let count=0;
  let frame:HTMLElement | undefined;
  let readout:HTMLElement | undefined;
  const observer=new ResizeObserver(()=>{
    dirty=true;
    if (!req.signal.aborted && req.view().presenting) req.get().invalidate();
  });
  function hide() {
    clearTimeout(timer);
    group.visible=settled=false;
    if(frame&&!frame.hidden)frame.hidden=true;
    station=undefined;
  }
  function update() {
    const base=req.get().camera;
    if (!station || !frame || !readout || !(base instanceof PerspectiveCamera)) return;
    if (!last.equals(base.matrixWorldInverse) || !previous.equals(base.projectionMatrix)) {
      last.copy(base.matrixWorldInverse);
      previous.copy(base.projectionMatrix);
      group.visible=settled=false;
      frame.hidden=true;
      clearTimeout(timer);
      // Never recapture during orbit or schedule a continuous render loop.
      timer=window.setTimeout(()=>{
        if (req.signal.aborted) return;
        dirty=settled=true;
        if (req.view().presenting && !document.hidden) req.get().invalidate();
      },180);
    }
    if (!settled) return;
    valleys.request();
    if (!attempted) void shoreline();
    const u=light.uniforms;
    const terrain=blocks[0].terrain.material;
    const conditions=[Number(req.view().treesVisible), Array.isArray(terrain) ? 0 : terrain.version, Number(valleys.ready()),u.ultraNight.value,u.ultraRain.value,u.ultraEnergy.value,u.ultraTwilight.value.x,
      u.ultraSun.value.x,u.ultraSun.value.y].map(v=>Math.round(40*v)).join(',');
    if (!dirty && sky===conditions) return;
    dirty=false;
    sky=conditions;
    const az=station.bearing*Math.PI/180;
    const r=station.distance*scale;
    const east=Math.sin(az)*r, north=Math.cos(az)*r;
    at.set(east*axes[0][0]+north*axes[1][0],station.y*scale,east*axes[0][1]+north*axes[1][1]).project(base);
    if (Math.abs(at.x)>.86 || Math.abs(at.y)>.92) {
      group.visible=false;
      frame.hidden=true;
      return;
    }
    frame.hidden=false;
    const rect=frame.getBoundingClientRect();
    if (!rect.width || !rect.height) { group.visible=false;return; }
    const screen=gl.domElement.getBoundingClientRect();
    const w=rect.width,h=rect.height;
    windowRect.set(2*(rect.left-screen.left)/screen.width-1,
      1-2*(rect.bottom-screen.top)/screen.height,2*w/screen.width,2*h/screen.height);
    // Off-axis crop of this very camera. Neither its pose, its controls nor
    // the ordinary projection are written. The magnification is in CSS pixels.
    const zoom=Math.max(5,Math.round(15200/(.5*screen.height*base.projectionMatrix.elements[5])));
    const sx=zoom*screen.width/w, sy=zoom*screen.height/h;
    camera.copy(base,false);
    crop.set(sx,0,0,-sx*at.x, 0,sy,0,-sy*at.y, 0,0,1,0, 0,0,0,1);
    camera.projectionMatrix.premultiply(crop);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    frustum.setFromProjectionMatrix(crop.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    frustum.planes[4].constant+=18000;
    background.copy(u.ultraHorizon.value).lerp(u.ultraClockHorizon.value,u.ultraTwilight.value.x)
      .lerp(u.ultraNightHorizon.value,u.ultraNight.value);
    const old=gl.getRenderTarget(),face=gl.getActiveCubeFace(),level=gl.getActiveMipmapLevel();
    const tone=gl.toneMapping, { autoUpdate,needsUpdate }=gl.shadowMap;
    try {
      target??=new WebGLRenderTarget(Math.ceil(w*2),Math.ceil(h*2),{type:HalfFloatType});
      target.setSize(Math.ceil(w*2),Math.ceil(h*2));
      for(const {sphere,terrain} of valleys.ready()?[...blocks,...valleys.tiles]:blocks) {
        if (!terrain.visible || !frustum.intersectsSphere(sphere)) continue;
        terrain.updateWorldMatrix(true,false);
        source.children.push(terrain);
      }
      gl.setRenderTarget(target);
      gl.toneMapping=NoToneMapping;
      gl.shadowMap.autoUpdate=gl.shadowMap.needsUpdate=false;
      if(chart) {
        const strip=directions.indexOf(station);
        optics.value.set(
          Math.sin(az)*axes[0][0]+Math.cos(az)*axes[1][0],
          Math.sin(az)*axes[0][1]+Math.cos(az)*axes[1][1],
          strip+1,horizon.optics.start
        );
        if(grove && valleys.ready() && req.view().treesVisible) source.children.push(grove.meshes[strip]);
      }
      gl.render(source,camera);
      blit.uniforms.dimensions.value.set(w,h);
      blit.uniforms.capture.value=target.texture;
      readout.textContent=`Luneta · ${Math.round(station.bearing)}° · ${zoom}×`;
      group.visible=true;
      count++;
    } finally {
      optics.value.set(0,0,0,0);
      source.children.length=0;
      gl.toneMapping=tone;
      gl.shadowMap.autoUpdate=autoUpdate;
      gl.shadowMap.needsUpdate=needsUpdate;
      gl.setRenderTarget(old,face,level);
    }
  }
  return {
    group, update,
    chart() { return optics.value.z>0 ? chart : undefined; },
    attach(element:HTMLElement, text:HTMLElement) {
      frame=element;
      readout=text;
      observer.observe(element);
    },
    aim(azimuth?:number) {
      const eye=req.get().camera.position.y/scale;
      const stationForView=azimuth===undefined||req.get().size.height<480||req.view().tier==='LOW'
        ? undefined : directions.find(d=>d.min<=azimuth && d.max>=azimuth && eye>=d.low);
      if (!stationForView) { hide(); return; }
      if(stationForView!==station) { station=stationForView;last.identity(); }
    },
    stats:()=>({
      lensFrames:count, banks:grove?.meshes.length ?? 0, lensFallback:unavailable,
      lensBytes:(target?target.width*target.height*12:0)+(chart?estimateBytes(width,height)/(small?4:1):0)+(grove?.storage ?? 0),
    }),
    dispose() {
      hide();
      observer.disconnect();
      grove?.dispose();
      chart?.dispose();
      target?.dispose();
      plane.geometry.dispose();
      blit.dispose();
      group.clear();
    },
  };
}
export type RiverLens = ReturnType<typeof riverLens>;

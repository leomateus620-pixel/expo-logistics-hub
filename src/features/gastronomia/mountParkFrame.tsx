import {Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {Canvas,useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {CommercialParkScene} from '@/features/commercial-map/components/canvas/CommercialMapCanvas';
import {resolveGastronomyMarkerAnchor} from '@/features/commercial-map/components/canvas/gastronomyMarkerAnchor';
import {ParkAppearanceContext} from '@/features/commercial-map/state/parkAppearance';
import {useCommercialMapStore} from '@/features/commercial-map/state/useCommercialMapStore';
import {resolveStrategicLandmarkKind} from '@/features/commercial-map/utils/landmarks';
import {COMMERCIAL_MAP_ENVIRONMENT_CONFIG} from '@/features/commercial-map/data/commercialMapEnvironment';
import {MAP_REFERENCE_WIDTH,MAP_REFERENCE_HEIGHT} from '@/features/commercial-map/constants';
import {readCommercialMapDeviceCapabilityHints} from '@/features/commercial-map/utils/adaptiveQualityRuntime';
import {frameChannel,type PreviewFrame,type ScenePayload} from './parkFrameMessages';

const allowedOrigin=window.location.origin;
const send=(type:string,payload?:PreviewFrame)=>window.parent.postMessage({channel:frameChannel,type,payload},allowedOrigin);
const ids=new Set<string>();

function StillFrame({entities,points}:ScenePayload) {
  const {camera,gl,scene,size,advance}=useThree();
  useLayoutEffect(()=>{
    if(!size.width||!size.height)return;
    const lens=camera as THREE.OrthographicCamera;
    const ratio=size.width/size.height;
    // Same park-only, north-up bounds and uniform scale as the official footprint.
    const visibleHeight=Math.max(MAP_REFERENCE_HEIGHT,MAP_REFERENCE_WIDTH/ratio);
    lens.left=-visibleHeight*ratio/2;lens.right=-lens.left;
    lens.top=visibleHeight/2;lens.bottom=-lens.top;lens.near=.1;lens.far=1500;lens.zoom=1;
    lens.position.set(0,180,0);lens.up.set(0,0,-1);lens.lookAt(0,0,0);
    lens.updateProjectionMatrix();lens.updateMatrixWorld(true);
    gl.toneMapping=THREE.ACESFilmicToneMapping;gl.toneMappingExposure=COMMERCIAL_MAP_ENVIRONMENT_CONFIG.toneMappingExposure;
    const models=new Map(entities.map(e=>[e.id,e]));
    const positions=points.map(p=>{
      const raw=p.marker;
      const structure=models.get(p.structure_id);
      const roof=structure?resolveGastronomyMarkerAnchor(structure):null;
      const v=Array.isArray(raw)&&raw.length===3&&raw.every(Number.isFinite)?new THREE.Vector3(raw[0],raw[1],raw[2]):
        roof?new THREE.Vector3(...roof):new THREE.Vector3(p.position[0],.1,p.position[1]);
      v.project(lens);
      return {id:p.id,x:(v.x+1)/2,y:(1-v.y)/2};
    });
    let job=0,disposed=false;
    function renderStill() {
      cancelAnimationFrame(job);
      job=requestAnimationFrame(()=>{
        if(disposed||gl.getContext().isContextLost())return;
        scene.updateMatrixWorld(true);
        advance(0,false);
        const payload={camera:[...lens.position.toArray(),...lens.quaternion.toArray(),lens.left,lens.right,lens.top,lens.bottom].map(n=>n.toFixed(5)).join(','),
          width:size.width,height:size.height,bufferWidth:gl.domElement.width,bufferHeight:gl.domElement.height,modelCount:entities.filter(e=>resolveStrategicLandmarkKind(e)).length,triangles:gl.info.render.triangles,positions};
        const canvas=gl.domElement;
        canvas.dataset.camera=payload.camera;
        canvas.dataset.structures=String(payload.modelCount);canvas.dataset.triangles=String(payload.triangles);
        send('rendered',payload);
      });
    }
    const lost=(event:Event)=>{event.preventDefault();send('lost')};
    gl.domElement.addEventListener('webglcontextlost',lost);
    gl.domElement.addEventListener('webglcontextrestored',renderStill);
    renderStill();
    return ()=>{disposed=true;cancelAnimationFrame(job);gl.domElement.removeEventListener('webglcontextlost',lost);gl.domElement.removeEventListener('webglcontextrestored',renderStill)};
  },[camera,gl,scene,size.width,size.height,advance,entities,points]);
  return null;
}

class FrameBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  override state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  override componentDidCatch(){send('unavailable')}
  override render(){return this.state.failed?null:this.props.children}
}

function FrameApp() {
  const [payload,setPayload]=useState<ScenePayload|null>(null);
  const [mount,setMount]=useState<HTMLElement|null>(null);
  const hints=useMemo(readCommercialMapDeviceCapabilityHints,[]);
  const constrained=(hints.deviceMemoryGb??8)<=4||(hints.hardwareConcurrency??8)<=4;
  useEffect(()=>{
    const receive=(e:MessageEvent)=>{
      if(e.origin!==allowedOrigin||e.source!==window.parent||e.data?.channel!==frameChannel||e.data?.type!=='scene')return;
      const current=e.data.payload as ScenePayload;
      if(!Array.isArray(current?.entities)||!Array.isArray(current.points))return;
      const host=window.parent.document.getElementById(e.data.hostId);
      if(!host||!host.hasAttribute('data-gastro-canvas-host'))return;
      setMount(host);setPayload(current);
    };
    window.addEventListener('message',receive);
    send('ready');
    return ()=>window.removeEventListener('message',receive);
  },[]);
  const ownRenderer=useCallback(({gl}:{gl:THREE.WebGLRenderer})=>{
    const host=gl.domElement.closest('[data-gastro-canvas-host]');
    let released=false;
    const release=()=>{
      if(released)return;
      released=true;
      host?.removeEventListener('gastro-park-release-context',release);
      window.removeEventListener('gastro-park-dispose',release);
      window.removeEventListener('pagehide',release);
      gl.forceContextLoss();
      gl.dispose();
    };
    host?.addEventListener('gastro-park-release-context',release);
    window.addEventListener('gastro-park-dispose',release);
    window.addEventListener('pagehide',release);
  },[]);
  const appearance=useCommercialMapStore(state=>state.appearance);
  const createRenderer=useCallback((defaults:{canvas:unknown})=>{
    const canvas=defaults.canvas as HTMLCanvasElement;
    const options={canvas,antialias:!constrained,alpha:false,powerPreference:'low-power' as const,preserveDrawingBuffer:true};
    try{return new THREE.WebGLRenderer(options)}
    catch(e){send('unavailable');throw e}
  },[constrained]);
  if(!payload||!mount)return null;
  return createPortal(<FrameBoundary><Canvas onCreated={ownRenderer} orthographic frameloop="never" dpr={constrained?1:[1,1.5]}
    gl={createRenderer}
    fallback={<span>WebGL indisponível</span>} shadows={{type:THREE.PCFShadowMap}} style={{width:'100%',height:'100%',pointerEvents:'none'}}>
      <Suspense fallback={null}><ParkAppearanceContext.Provider value={appearance}>
        <CommercialParkScene fixedOverview entities={payload.entities} lots={[]} calibration={null} matchingEntityIds={ids}
          filtersActive={false} renderQualityTier={constrained?'LOW':'MEDIUM'} technicalValidationAllowed={false}/>
        <StillFrame {...payload}/>
      </ParkAppearanceContext.Provider></Suspense>
  </Canvas></FrameBoundary>,mount);
}

export function mountParkFrame(target:HTMLElement) {
  if(window.parent===window)return;
  document.documentElement.style.cssText='background:#fff;overflow:hidden';
  document.body.style.cssText='margin:0;overflow:hidden';
  // This realm has no sale/session providers. Its private map store uses the
  // existing daytime renderer at the settled frame without starting a sunrise.
  useCommercialMapStore.setState({sunrisePhase:'complete',sunriseStartedAt:null,labelsVisible:false,treesVisible:true,
    referenceVisible:false,rainModeActive:false,nightModeActive:false,selectedEntityId:null,interiorEntityId:null});
  const root=createRoot(target);
  const dispose=()=>{
    window.removeEventListener('pagehide',dispose);window.removeEventListener('gastro-park-dispose',dispose);
    root.unmount();
  };
  window.addEventListener('pagehide',dispose);window.addEventListener('gastro-park-dispose',dispose);
  root.render(<FrameApp/>);
}

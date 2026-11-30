import {useCallback,useEffect,useLayoutEffect,useId,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,Utensils} from 'lucide-react';
import './parkFrame.css';
import type {MapEntity} from '@/features/commercial-map/types';
import type {LocatedPoint} from './dashboardMapData';
import {frameChannel,framePath,type PreviewFrame} from './parkFrameMessages';

interface Props {entities:MapEntity[];points:LocatedPoint[];onSelect:(ids:string[])=>void;selected:string[]}

export default function DashboardParkScene({entities,points,onSelect,selected}:Props) {
  const hostId=useId();
  const iframe=useRef<HTMLIFrameElement|null>(null);
  const [connected,setConnected]=useState(false);
  const [bounds,setBounds]=useState<{left:number;top:number;width:number;height:number;bufferWidth:number;bufferHeight:number;fits:boolean}|null>(null);
  const [status,setStatus]=useState<'loading'|'ready'|'lost'|'unavailable'>('loading');
  const [frame,setFrame]=useState<PreviewFrame|null>(null);
  const deliver=useCallback(()=>{
    iframe.current?.contentWindow?.postMessage({channel:frameChannel,type:'scene',hostId,payload:{entities,points}},window.location.origin);
  },[entities,points,hostId]);
  useLayoutEffect(()=>{
    const host=document.getElementById(hostId);
    const measure=()=>{
      const canvas=host?.querySelector('canvas');
      if(!host||!canvas){setBounds(null);return}
      const box=host.getBoundingClientRect(),actual=canvas.getBoundingClientRect(),left=actual.left-box.left,top=actual.top-box.top;
      const fits=actual.width>0&&actual.height>0&&Math.abs(left)<=1&&Math.abs(top)<=1&&Math.abs(actual.width-box.width)<=1&&Math.abs(actual.height-box.height)<=1;
      setBounds({left,top,width:actual.width,height:actual.height,bufferWidth:canvas.width,bufferHeight:canvas.height,fits});
    };
    const resize=new ResizeObserver(measure);
    const changes=new MutationObserver(measure);
    if(host){resize.observe(host);changes.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['width','height','style']})}
    const receive=(e:MessageEvent)=>{
      if(e.origin!==window.location.origin||e.source!==iframe.current?.contentWindow||e.data?.channel!==frameChannel)return;
      if(e.data.type==='ready')setConnected(true);
      if(e.data.type==='lost'||e.data.type==='unavailable')setStatus(e.data.type);
      if(e.data.type==='rendered'){measure();setStatus('ready');setFrame(e.data.payload)}
    };
    window.addEventListener('message',receive);
    const engine=iframe.current;
    return ()=>{
      resize.disconnect();changes.disconnect();
      window.removeEventListener('message',receive);
      // The host is still reachable when React removes the iframe portal first.
      host?.dispatchEvent(new Event('gastro-park-release-context'));
      engine?.contentWindow?.dispatchEvent(new Event('gastro-park-dispose'));
    };
  },[hostId]);
  useEffect(()=>{if(connected)deliver()},[connected,deliver]);
  const groups=useMemo(()=>{
    const result:{x:number;y:number;points:LocatedPoint[]}[]=[];
    if(!frame)return result;
    const byId=new Map(points.map(p=>[p.id,p]));
    const positions=[...frame.positions].sort((a,b)=>a.x-b.x||a.y-b.y||a.id.localeCompare(b.id));
    const single=selected.length===1?selected[0]:null;
    for(const pose of positions){
      if(pose.x<0||pose.x>1||pose.y<0||pose.y>1)continue;
      const point=byId.get(pose.id);if(!point)continue;
      const g=single===point.id?undefined:result.find(g=>g.points[0].id!==single&&Math.hypot((g.x-pose.x)*frame.width,(g.y-pose.y)*frame.height)<29);
      if(g)g.points.push(point);else result.push({x:pose.x,y:pose.y,points:[point]});
    }
    return result;
  },[frame,points,selected]);
  const aligned=frame&&bounds?.fits&&Math.abs(frame.width-bounds.width)<=1&&Math.abs(frame.height-bounds.height)<=1
    &&frame.bufferWidth===bounds.bufferWidth&&frame.bufferHeight===bounds.bufferHeight;
  return <div data-gastro-scene="3d" data-state={status==='ready'&&!aligned?'resizing':status} data-camera={frame?.camera} data-models={frame?.modelCount} data-triangles={frame?.triangles}
    className="gastro-model-stage relative isolate w-full overflow-hidden rounded-lg border" style={{aspectRatio:"120/90.545455"}} aria-label="Modelo 3D do parque com câmera fixa">
    <div id={hostId} data-gastro-canvas-host="" aria-hidden="true" className="pointer-events-none absolute inset-0"/>
    {createPortal(<iframe ref={iframe} src={framePath} title="Renderização da maquete do parque" tabIndex={-1} aria-hidden="true"
      style={{position:'fixed',left:-10000,top:0,width:1,height:1,visibility:'hidden',pointerEvents:'none',border:0}}/>,document.body)}
    {status!=='ready'&&<div role="status" className="absolute inset-0 grid place-content-center bg-card p-3 text-sm">
      {status==='unavailable'?'Modelo 3D indisponível neste dispositivo. Consulte os pontos pela lista.':
        status==='lost'?'Visualização 3D interrompida. Consulte os pontos pela lista.':'Carregando modelo 3D…'}
    </div>}
    {status==='ready'&&aligned&&<div data-gastro-marker-layer="" className="pointer-events-none absolute overflow-hidden"
      style={{left:bounds.left,top:bounds.top,width:bounds.width,height:bounds.height}}>{groups.map(g=>{
      const marked=g.points.some(p=>selected.includes(p.id));
      return <button type="button" key={g.points[0].id} className="gastro-model-marker pointer-events-auto absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-md"
        style={{left:100*g.x+'%',top:100*g.y+'%',zIndex:marked?2:1}} aria-pressed={marked}
        aria-label={[...new Set(g.points.map(p=>p.structure_name))].join(', ')+' · '+g.points.length+' ponto(s)'}
        onClick={()=>onSelect(g.points.map(p=>p.id))}>
        <span className="flex items-center rounded-md border bg-white px-1.5 py-1 text-xs font-bold shadow-sm">
          <Utensils size={15}/>{g.points.length>1&&g.points.length}{marked&&<Check size={12}/>}
        </span>
      </button>;
    })}</div>}
  </div>;
}

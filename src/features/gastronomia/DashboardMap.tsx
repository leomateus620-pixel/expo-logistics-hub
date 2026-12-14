import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Link, useLocation } from '@/lib/app-router';
import { ArrowUpRight, MapPinned } from 'lucide-react';
import { STATUS_CONFIG } from '@/features/commercial-map/constants';
import { FoodStructureIcon } from '@/features/commercial-map/components/commercial/FoodStructureIcon';
import type { MapEntity } from '@/features/commercial-map/types';
import { loadMapSnapshot, locatePoints } from './dashboardMapData';
import { gastroRpc, type MenuProps } from './shared';

const Scene=lazy(()=>import('./DashboardParkScene'));
const base='/comissoes/gastronomia';
const action='inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border bg-card px-2 text-sm font-semibold';

class SceneBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  override state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  override render(){return this.state.failed?<div role="status" className="rounded-lg border p-3">Modelo 3D indisponível neste dispositivo. Consulte os pontos pela lista.</div>:this.props.children}
}

export default function DashboardMap(props:MenuProps) {
  return <ParkMap key={props.userId+'/'+props.projectId} {...props}/>;
}

function ParkMap({projectId,userId,day,from,to}:MenuProps) {
  const location=useLocation();
  const client=useQueryClient();
  const key=['gastronomia',userId,projectId,'aerial-preview'];
  const lastRevision=useRef<string>(undefined);
  const revKey=[...key,'revision'];
  const allowed=Boolean(projectId&&userId);
  const revision=useQuery({queryKey:revKey,enabled:allowed,meta:{persist:false},refetchInterval:180000,
    refetchIntervalInBackground:false,refetchOnWindowFocus:'always',refetchOnReconnect:'always',retry:1,
    queryFn:async()=>{
      const {data,error}=await supabase.from('gastro_map_revisions' as never).select('revision').eq('project_id',projectId).maybeSingle();
      if(error)throw error;
      return String((data as {revision:number}|null)?.revision??0);
    }});
  const refreshTimer=useRef<ReturnType<typeof setTimeout>>(undefined);
  const refresh=useCallback(()=>{
    clearTimeout(refreshTimer.current);
    refreshTimer.current=setTimeout(()=>{void client.invalidateQueries({predicate:q=>q.queryKey[0]==='gastronomia'&&q.queryKey[1]===userId
      &&q.queryKey[2]===projectId&&q.queryKey[3]==='aerial-preview'&&q.queryKey[4]!=='revision'})},200);
  },[client,projectId,userId]);
  useEffect(()=>{
    if(revision.data===undefined)return;
    if(lastRevision.current!==undefined&&lastRevision.current!==revision.data)refresh();
    lastRevision.current=revision.data;
  },[revision.data,refresh]);
  useEffect(()=>{
    if(!allowed)return;
    const channel=supabase.channel('gastro-map-revision:'+userId+':'+projectId)
      .on('postgres_changes',{event:'*',schema:'public',table:'gastro_map_revisions',filter:'project_id=eq.'+projectId},payload=>{
        const next=(payload?.new as {revision?:number})?.revision;
        if(next!==undefined){
          if(String(next)===lastRevision.current)return;
          lastRevision.current=String(next);
          client.setQueryData(['gastronomia',userId,projectId,'aerial-preview','revision'],String(next));
        }
        refresh();
      }).subscribe(status=>{
        if(status==='SUBSCRIBED')void client.refetchQueries({queryKey:['gastronomia',userId,projectId,'aerial-preview','revision'],exact:true});
      });
    return ()=>{clearTimeout(refreshTimer.current);void supabase.removeChannel(channel)};
  },[allowed,userId,projectId,client,refresh]);
  const queryConfig={enabled:allowed,meta:{persist:false},staleTime:Infinity,refetchOnWindowFocus:false,refetchOnReconnect:false,retry:1};
  const snapshot=useQuery({...queryConfig,queryKey:key,queryFn:()=>loadMapSnapshot(projectId)});
  const model=useQuery({...queryConfig,queryKey:[...key,'estrutura-3d'],queryFn:()=>gastroRpc<{entities:MapEntity[]}>('gastro_map_scene',{p_project:projectId})});
  const [selected,setSelected]=useState<string[]>([]);
  const data=snapshot.isError?undefined:snapshot.data;
  const points=useMemo(()=>locatePoints(data?.points??[]),[data]);
  const selectedPoints=(data?.points??[]).filter(p=>selected.includes(p.id));
  const first=selectedPoints[0]?.id;
  const periodParams=new URLSearchParams(location.search);
  for(const key of [...periodParams.keys()]) if(!['dia','de','ate','periodo'].includes(key)) periodParams.delete(key);
  if(!periodParams.size&&day) periodParams.set('dia',day);
  if(!periodParams.size&&from&&to) {periodParams.set('de',from);periodParams.set('ate',to);periodParams.set('periodo','intervalo');}
  function ficha(id:string) {
    const params=new URLSearchParams(periodParams);params.set('ponto',id);params.set('acao','ficha');
    return base+'/locais?'+params;
  }
  return <section className="gastro-aerial-card grid min-w-0 gap-3 rounded-xl border bg-card p-3 sm:p-4" aria-label="Mapa dos pontos de alimentação">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="flex items-center gap-2 font-bold"><MapPinned size={20}/>Mapa dos pontos de alimentação</h2>
      <p className="text-sm text-muted-foreground">{data?data.points.length+' pontos de alimentação · câmera fixa':'Gastronomia'}</p></div>
      <Link className={action} to={base+'/mapa-comercial'+(first?'?lote='+encodeURIComponent(first):'')}>Abrir mapa 3D<ArrowUpRight size={16}/></Link>
    </header>
    {snapshot.isError?<div role="alert">Erro ao consultar o mapa. <button className={action} onClick={()=>void snapshot.refetch()}>Tentar novamente</button></div>:
      !data?<p role="status">Carregando pontos de alimentação…</p>:<div className="gastro-aerial-body">
      {model.isError?<div role="alert">Erro ao consultar o modelo 3D. <button className={action} onClick={()=>void model.refetch()}>Tentar novamente</button></div>:
        model.isPending?<p role="status">Carregando modelo 3D…</p>:
        !model.data?.entities.length?<p>Estruturas do parque indisponíveis.</p>:
        <SceneBoundary><Suspense fallback={<p role="status">Carregando modelo 3D…</p>}>
          <Scene entities={model.data.entities} points={points} selected={selected} onSelect={setSelected}/>
        </Suspense></SceneBoundary>}
        <div className="gastro-aerial-tools flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 max-w-full flex-1 gap-1 text-xs font-semibold">Localizar ponto
            <select className="min-h-11 w-full rounded-lg border bg-card px-2 text-sm" value={selectedPoints.length>1?'grupo':first??''}
              onChange={e=>setSelected(e.target.value?[e.target.value]:[])}>
              <option value="">Todos os pontos</option>
              {selectedPoints.length>1&&<option value="grupo" disabled>{selectedPoints.length} pontos selecionados</option>}
              {data.points.map(p=><option key={p.id} value={p.id}>{p.name.trim().localeCompare(p.structure_name.trim(),'pt-BR',{sensitivity:'base'})===0?p.name:p.structure_name+' · '+p.name}</option>)}
            </select>
          </label>
        </div>
        {!data.points.length&&<p className="gastro-aerial-list">Sem pontos de alimentação ativos.</p>}
        {selectedPoints.length>0&&<ul aria-label="Pontos selecionados" className="gastro-aerial-list divide-y rounded-lg border">{selectedPoints.map(p=>
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-2"><div className="min-w-0">
            <strong className="flex items-center gap-2"><FoodStructureIcon classification={p.structure_type} className="size-4"/>{p.name}</strong>
            <span className="text-xs">{p.structure_name} · posição atual · {points.find(l=>l.id===p.id)?.precision??'Localização a conferir'} · {STATUS_CONFIG[p.status as keyof typeof STATUS_CONFIG]?.label??'Situação a conferir'}</span></div>
            <Link className={action} to={ficha(p.id)}>Ficha do ponto<ArrowUpRight size={16}/></Link></li>)}</ul>}
      </div>}
  </section>;
}

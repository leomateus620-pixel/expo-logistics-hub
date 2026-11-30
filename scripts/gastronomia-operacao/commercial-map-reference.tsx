// Local visual QA entry. Mounts the real commercial renderer without the Gastronomia component.
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CommercialMapCanvas } from '@/features/commercial-map/components/canvas/CommercialMapCanvas';
import { useCommercialMapStore } from '@/features/commercial-map/state/useCommercialMapStore';
import type { MapEntity } from '@/features/commercial-map/types';
import '@/styles/tokens.css';
import '@/index.css';

async function render() {
  const project=new URLSearchParams(location.search).get('project');
  // Compare settled daytime with settled daytime. Camera and input stay those of the full map.
  useCommercialMapStore.setState({sunrisePhase:'complete',sunriseStartedAt:null,nightModeActive:false,rainModeActive:false,treesVisible:true,labelsVisible:false,referenceVisible:false});
  const call=await fetch('/__gastro_review/gastro_map_scene',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_project:project})});
  const payload=await call.json() as {data:{entities:MapEntity[]};error:{message:string}|null};
  if(payload.error)throw Error(payload.error.message);
  const size=new URLSearchParams(location.search);
  const width=Number(size.get('width'))||800,height=Number(size.get('height'))||600;
  createRoot(document.getElementById('reference')!).render(<QueryClientProvider client={new QueryClient()}><BrowserRouter>
    <div style={{width,height}}><CommercialMapCanvas entities={payload.data.entities} lots={[]} calibration={null}
      matchingEntityIds={new Set()} filtersActive={false}/></div>
  </BrowserRouter></QueryClientProvider>);
}
render().catch(error=>document.getElementById('reference')!.textContent=String(error));

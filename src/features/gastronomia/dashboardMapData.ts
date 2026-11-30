import { safeLotAnchor } from '@/features/commercial-map/utils/soldLotPresentation';
import type { Coordinate } from '@/features/commercial-map/types';
import { gastroRpc } from './shared';

export interface MapPoint {
  id:string; name:string; status:string; structure_id:string; structure_name:string; structure_type:string;
  marker:unknown; rings:Coordinate[][]|null;
}
export interface MapCalibration {
  reference:string|null; x:number; z:number; sx:number; sz:number; angle:number; status:string;
}
export interface MapSnapshot {points:MapPoint[];calibration:MapCalibration|null;consulted_at:string}
export type LocatedPoint=MapPoint & {position:Coordinate;precision:string};

export async function loadMapSnapshot(project:string):Promise<MapSnapshot> {
  const points:MapPoint[]=[];
  let page:MapSnapshot;
  do {
    page=await gastroRpc<MapSnapshot>('gastro_map_page',{p_project:project,p_offset:points.length,p_limit:100});
    points.push(...page.points);
  } while(page.points.length===100);
  return {...page,points};
}

export function locatePoints(points:MapPoint[]):LocatedPoint[] {
  const anchors=new Map<string,Coordinate|null>();
  const located:LocatedPoint[]=[];
  for(const point of points) {
    const marker=point.marker;
    if(Array.isArray(marker)&&marker.length===3&&marker.every(Number.isFinite)) {
      located.push({...point,position:[marker[0],marker[2]],precision:'Marcador individual'});
      continue;
    }
    if(!anchors.has(point.structure_id)) anchors.set(point.structure_id,safeLotAnchor(point.rings??[])?.point??null);
    const anchor=anchors.get(point.structure_id);
    if(anchor) located.push({...point,position:anchor,precision:marker==='structure-roof'?'Cobertura da estrutura':'Âncora da estrutura'});
  }
  return located;
}

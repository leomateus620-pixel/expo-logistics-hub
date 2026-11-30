import type { MapEntity } from '@/features/commercial-map/types';
import type { LocatedPoint } from './dashboardMapData';

export const framePath='/comissoes/gastronomia/maquete-3d';
export const frameChannel='gastronomia-park-preview-v1';
export interface ScenePayload {entities:MapEntity[];points:LocatedPoint[]}
export interface MarkerPosition {id:string;x:number;y:number}
export interface PreviewFrame {
  camera:string; positions:MarkerPosition[]; width:number;height:number;bufferWidth:number;bufferHeight:number;modelCount:number;triangles:number;
}

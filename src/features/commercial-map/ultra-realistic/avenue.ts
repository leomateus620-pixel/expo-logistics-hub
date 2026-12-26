import { PARK_ACCESS_SPATIAL_PLAN as plan } from '../data/parkAccessSpatialPlan';

const avenue = plan.roadSurfaces.find(road => road.id === 'benvenuto-four-lane-axis')!;
const { centerline } = avenue;
const south = avenue.polygon.slice(0,centerline.length);
const walk = plan.sidewalkSurfaces.find(s=>s.id==='benvenuto-south-sidewalk')!;
const inner = walk.polygon.slice(walk.centerline.length,-1).reverse();

function edge(line:typeof south,x:number) {
  const i = Math.max(1,line.findIndex(p=>p[0]>=x));
  const [a,b] = x>=line.at(-1)![0] ? line.slice(-2) : line.slice(i-1,i+1);
  return a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0]);
}

export function southEdge(x:number) { return edge(south,x); }
export function walkEdge(x:number) { return edge(inner,x); }

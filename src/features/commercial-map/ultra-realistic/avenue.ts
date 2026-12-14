import { BufferGeometry, Float32BufferAttribute } from 'three';
import { ACCESS_JUNCTION } from '../data/accessJunctionReconstruction';
import { PARK_ACCESS_SPATIAL_PLAN as plan } from '../data/parkAccessSpatialPlan';
import { PARK_ACCESS_INFRASTRUCTURE_PROFILE } from '../utils/parkAccessInfrastructure';

const avenue = plan.roadSurfaces.find(road => road.id === 'benvenuto-four-lane-axis')!;
const axis = plan.markingSegments.find(line => line.id === 'benvenuto-centerline')!;
const { centerline } = avenue;
const metres = .15;
type Vertex = { x:number; z:number; u:number; v:number };

function crossSection(x: number) {
  const next = centerline.findIndex(p => p[0] > x);
  const i = next < 0 ? centerline.length - 1 : Math.max(1, next);
  const [a,b] = centerline.slice(i - 1, i + 1);
  return a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
}

// Split at each bend, including a dash or a long edge spanning several bends.
// Keep the start, end, dash phase, stroke width and all parking separators.
function clip(ring: Vertex[], x: number, side: number) {
  const result: Vertex[] = [];
  let a = ring[ring.length - 1];
  for (const b of ring) {
    if ((a.x-x)*(b.x-x) < 0) {
      const t = (x-a.x)/(b.x-a.x);
      result.push({x, z:a.z+(b.z-a.z)*t, u:a.u+(b.u-a.u)*t, v:a.v+(b.v-a.v)*t});
    }
    if ((b.x-x)*side >= 0) result.push(b);
    a = b;
  }
  return result;
}

/** Paint alone follows the six authored stations of the avenue. Its five
 * legacy straight strokes were drawn above a previous road. The southern
 * edge crossed the grass between stations. No road, bay or lot is moved. */
export function paintAtGrade(source: BufferGeometry) {
  const { position:p, uv } = source.attributes;
  const index = source.getIndex();
  const face = (i:number) => index ? index.getX(i) : i;
  const vertices: number[] = [], coords: number[] = [];
  const y = ACCESS_JUNCTION.elevation + .003*metres;
  const slope = (axis.to[1]-axis.from[1]) / (axis.to[0]-axis.from[0]);
  function append(ring: Vertex[]) {
    for (let j=2;j<ring.length;j++) {
      for (const a of [ring[0],ring[j-1],ring[j]]) {
        vertices.push(a.x,y,a.z);
        coords.push(a.u,a.v);
      }
    }
  }
  for (let i=0; i<(index?.count ?? p.count); i+=3) {
    const lane = Math.abs(p.getY(face(i))-PARK_ACCESS_INFRASTRUCTURE_PROFILE.markingElevation) < 1e-6;
    let ring = [i,i+1,i+2].map(n => {
      const k = face(n), x = p.getX(k);
      return {x,z:p.getZ(k),u:uv.getX(k),v:uv.getY(k)};
    });
    if (!lane) { append(ring); continue; }
    for (const a of ring) {
      // Inset the two outer white lines a further 18 cm, clear of the gutter.
      const side = a.z-axis.from[1]-(a.x-axis.from[0])*slope;
      a.z = side - (Math.abs(side)>6*metres ? Math.sign(side)*.18*metres : 0);
    }
    function fit(corners: Vertex[]) {
      append(corners.map(v => ({...v,z:crossSection(v.x)+v.z})));
    }
    for (const [x] of centerline) if (ring.some(a=>a.x<x) && ring.some(a=>a.x>x)) {
      fit(clip(ring,x,-1));
      ring = clip(ring,x,1);
    }
    fit(ring);
  }
  const detail = new BufferGeometry();
  detail.setAttribute('position',new Float32BufferAttribute(vertices,3));
  detail.setAttribute('uv',new Float32BufferAttribute(coords,2));
  detail.computeVertexNormals();
  detail.computeBoundingSphere();
  detail.computeBoundingBox();
  return detail;
}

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

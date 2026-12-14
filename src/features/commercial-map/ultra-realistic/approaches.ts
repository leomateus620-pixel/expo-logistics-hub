import {
  BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  type Scene,
} from 'three';
import { LATERAL_DISTRICT_STREET_MOUTHS as mouths } from '../utils/lateralResidentialStreetIntegration';
import { LATERAL_RESIDENTIAL_RENDER_CONFIG } from '../utils/lateralResidentialGeometry';
import { PARK_ACCESS_SPATIAL_PLAN } from '../data/parkAccessSpatialPlan';
import { ACCESS_JUNCTION } from '../data/accessJunctionReconstruction';
import { southEdge, walkEdge } from './avenue';

const base = LATERAL_RESIDENTIAL_RENDER_CONFIG.groundElevation;
const street = base + .11*.15;
const pavement = base + .165*.15;
const walk = PARK_ACCESS_SPATIAL_PLAN.sidewalkSurfaces.find(s=>s.id==='benvenuto-south-sidewalk')!;
const bounds = walk.centerline;
const grade = ACCESS_JUNCTION.elevation;

function finalize(g: BufferGeometry) {
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// The five residential cells already encode the four transverse approaches.
// Their legacy height is 27 cm above the level of the reconstructed road.
// Bring the asphalt to the road edge and the sidewalks to the cut returns.
// The back of every strip remains at its original elevation.
export function joinStreets(source: BufferGeometry) {
  const geometry = source.clone();
  const p = geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), y=p.getY(i), z=p.getZ(i);
    if (z>southEdge(x) || !mouths.some(m=>x>=m.minX-.29 && x<=m.maxX+.29)) continue;
    if (Math.abs(y-street)<1e-5) p.setXYZ(i,x,grade,southEdge(x));
    if (Math.abs(y-pavement)<1e-5) p.setXYZ(i,x,walk.elevation,walkEdge(x));
  }
  return finalize(geometry);
}

// South curb boxes were standing on the top of the sidewalk and had an
// open underside. Keep their plan and joints, set the foot into the verge.
export function seatCurb(source: BufferGeometry) {
  const geometry = source.clone();
  const p = geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    if (x<bounds[0][0]-.05 || x>bounds.at(-1)![0]+.05 || z<walkEdge(x)-.05 || z>walkEdge(x)+.33) continue;
    if (Math.abs(y-walk.elevation)<1e-5) p.setY(i,grade-.012);
    if (Math.abs(y-walk.elevation-.043)<1e-5) p.setY(i,walk.elevation+.001);
  }
  return finalize(geometry);
}

/** Match just the unpickable curb beams of local streets, never the
 * district houses, their matrices, or the park's survey coordinates. */
export function streetReturns(scene:Scene) {
  const pieces: { mesh:InstancedMesh; index:number; original:Matrix4; graded:Matrix4 }[] = [];
  scene.getObjectByName('lateral-residential-district')?.traverse(mesh=>{
    if (!(mesh instanceof InstancedMesh) || mesh.material.name!=='district-masonry') return;
    for (let i=0;i<mesh.count;i++) {
      const original = new Matrix4();
      mesh.getMatrixAt(i,original);
      const t = original.elements;
      const x=t[12], z=t[14], length=Math.abs(t[2]);
      if (length<10 || Math.abs(t[5]-.22*.15)>.0001 || Math.abs(t[13]-(base+.16*.15))>.0001) continue;
      if (!mouths.some(m=>Math.min(Math.abs(x-m.roadMinX),Math.abs(x-m.roadMaxX))<.02)) continue;
      const start = walkEdge(x), end = z+length*.5;
      const graded = original.clone();
      graded.elements[2] = Math.sign(t[2])*(end-start);
      graded.elements[14] = (start+end)*.5;
      // Top follows the two sidewalk endpoints, foot stays below the road.
      graded.elements[13] = (pavement+walk.elevation)*.5-.017;
      graded.elements[5] = .037;
      graded.elements[1] = (pavement-walk.elevation)*Math.sign(t[2]);
      pieces.push({mesh,index:i,original,graded});
    }
  });
  let applied = false;
  return (show:boolean)=>{
    if (show===applied) return;
    for (const {mesh,index,original,graded} of pieces) {
      mesh.setMatrixAt(index,show?graded:original);
      mesh.instanceMatrix.needsUpdate = true;
    }
    applied = show;
  };
}

export function shoulderSpans() {
  const road = PARK_ACCESS_SPATIAL_PLAN.roadSurfaces.find(r=>r.id==='benvenuto-four-lane-axis')!;
  const stops = [...new Set([...road.polygon.slice(0,road.centerline.length),...walk.polygon]
    .map(v=>v[0]).concat(mouths.flatMap(m=>[m.roadMinX,m.roadMaxX])))
    ].filter(x=>x>=bounds[0][0] && x<=bounds.at(-1)![0]).sort((a,b)=>a-b);
  stops.unshift(bounds[0][0]);
  stops.push(bounds.at(-1)![0]);
  const gaps: [number,number][] = [];
  for(let i=1;i<stops.length;i++) {
    const a=stops[i-1], b=stops[i], mid=(a+b)*.5;
    if (b-a>.00001 && !mouths.some(m=>mid>=m.roadMinX && mid<=m.roadMaxX)) gaps.push([a,b]);
  }
  return gaps;
}

// A blade drawn on the strip uses the same crossfall as its support.
export function vergeHeight(f:number) {
  return grade+.002+(walk.elevation-.018-grade-.002)*f;
}

export function verge() {
  const positions:number[]=[], uv:number[]=[], colors:number[]=[];
  const roadColor = new Color('#78664b'), margin = new Color('#91a358'), shaded = new Color('#6a803f');
  for (const [a,b] of shoulderSpans()) {
    // Crossfall into the hard-packed shoulder, within the documented gap.
    const line = (x:number)=>{
      const z=southEdge(x), end=walkEdge(x);
      return [[grade-.001,z,roadColor],[vergeHeight(0),z+.037,margin],[vergeHeight(1),end,shaded]] as const;
    };
    for(let j=0;j<2;j++){
      for(const [x,k] of [[a,j],[a,j+1],[b,j],[b,j],[a,j+1],[b,j+1]]){
        const [y,z,color]=line(x)[k];
        positions.push(x,y,z);uv.push(x,z);colors.push(color.r,color.g,color.b);
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  const mesh=new Mesh(finalize(geometry),new MeshStandardMaterial({vertexColors:true,roughness:.94}));
  mesh.name='Benvenuto • margem sul';
  mesh.receiveShadow=true;
  mesh.raycast=()=>undefined;
  return mesh;
}

import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { ACCESS_JUNCTION } from '../data/accessJunctionReconstruction';
import { unionAccessPavement } from '../utils/accessJunctionGeometry';
import { PARK_ACCESS_INFRASTRUCTURE_INPUT as access } from '../utils/parkAccessSpatialPlanAdapter';

// The 48-segment union owns the complete top. A cross-section follows its
// exposed outer boundary only. Never span the median, turning lanes, A2
// forecourt or the open SE end of the territorial approach.
export function junctionEdge() {
  const pavement = unionAccessPavement(access.roadSurfaces.filter(s=>s.junctionUnion).map(s=>s.polygon),access.roundabouts);
  const { center, outerRadius, elevation } = ACCESS_JUNCTION;
  const shell = pavement.find(p=>p[0].some(([x,z])=>
    Math.abs(Math.hypot(x-center[0],z-center[1])-outerRadius)<.001))?.[0].slice(0,-1) ?? [];
  const length = shell.length;
  const taper = (v:number)=>Math.max(0,Math.min(1,v));
  const joints = shell.map(([x,z],i)=>{
    const before=shell[(i+length-1)%length], after=shell[(i+1)%length];
    const normal = (dx:number,dz:number) => {
      const l = Math.hypot(dx,dz)||1;
      return [dz/l,-dx/l];
    };
    const a=normal(x-before[0],z-before[1]), b=normal(after[0]-x,after[1]-z);
    const dx=a[0]+b[0], dz=a[1]+b[1];
    const m = 1/Math.max(.84,(dx*dx+dz*dz)*.5);
    const west=taper((x-center[0]+11)/3);
    const street = z<=center[1]+.4 ? taper((center[0]+5.6-x)/1.93)
      : taper((center[0]+3.3-x)/1.33);
    const width = street*west*taper((z-center[1]+6)/2)*taper((center[1]+6-z)/2);
    return {x,z,dx:m*dx*width,dz:m*dz*width,scale:width};
  });
  const pos:number[]=[],uv:number[]=[],rgb:number[]=[];
  const section = [
    [.000, -.002, '#49483e'], [.014, -.002, '#82796a'],
    [.016,  .017, '#a2a198'], [.021, .022, '#c8c5b9'],
    [.046,  .021, '#b7b6a9'], [.052, .016, '#8a8978'],
    [.057,  .009, '#69634f'], [.195, .005, '#968f79'],
    [.231, -.007, '#777351'], [.368, -.12, '#707d48'],
  ] as const;
  for (let i=0;i<length;i++) {
    const a=joints[i], b=joints[(i+1)%length];
    if (a.scale+b.scale===0) continue;
    const count=Math.max(1,Math.round(Math.hypot(b.x-a.x,b.z-a.z)/.34));
    for (let j=0;j<count;j++) {
      for (let k=0;k<section.length-1;k++) {
        for (const code of [0,1,3,0,3,2]) {
          const step=j+(code&1), q=step/count;
          const [d,h,tone]=section[k+(code>>1)];
          const x=a.x+(b.x-a.x)*q+(a.dx+(b.dx-a.dx)*q)*d;
          const z=a.z+(b.z-a.z)*q+(a.dz+(b.dz-a.dz)*q)*d;
          const y=elevation+Math.min(0,h)+Math.max(0,h)*(a.scale+(b.scale-a.scale)*q);
          const tint=new Color(tone).multiplyScalar(.955+.06*Math.sin((i*271+j*827)*.27));
          pos.push(x,y,z);
          rgb.push(tint.r,tint.g,tint.b);
          uv.push(x,z);
        }
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.87}));
  mesh.name='Tuparendi • borda da rótula';
  mesh.receiveShadow=true;
  mesh.raycast=()=>undefined;
  return mesh;
}

// The oblique mouth and the straight Benvenuto half-width terminate at
// the same centre but use different perpendiculars. Reuse the three original
// vertices around the sliver. No offset, duplicate plane or change to the
// authoritative junction, its walk data or the ordinary material.
export function closeMouth(source: BufferGeometry): BufferGeometry | undefined {
  const mouth = ACCESS_JUNCTION.approaches.find(a=>a.id==='benvenuto-roundabout-mouth');
  if (!mouth || !source.index) return;
  const [x,z] = mouth.points[mouth.points.length-1];
  const p = source.attributes.position;
  let tip = -1;
  const bank:number[]=[];
  for (let i=0;i<p.count;i++) {
    if (Math.abs(p.getX(i)-x)>.071 || Math.abs(p.getY(i)-ACCESS_JUNCTION.elevation)>.0002) continue;
    if (Math.abs(p.getZ(i)-z)<.002) tip=i;
    if (Math.abs(p.getZ(i)-z-.5*mouth.width)<.006) bank.push(i);
  }
  if (tip<0 || bank.length!==2) return;
  bank.sort((a,b)=>p.getX(a)-p.getX(b));
  const [left,right] = bank;
  if (p.getX(right)-p.getX(left)>.064) return;
  const result = source.clone();
  result.setIndex([...source.index.array,right,tip,left]);
  return result;
}

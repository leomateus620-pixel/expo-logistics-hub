// Close footprints use the original boundary, including re-entrant corners.
// Add the reveal of the eaves in the decoding worker. Do not transfer a
// second list of buildings or add anything to the application's picking BVH.
export const DISTRICT_STRIDE = 13;
const WING = 18;
const OVERHANG_M = 800;

interface Edge {
  x: number;
  z: number;
  y: number;
  dx: number;
  dz: number;
  length: number;
  overX: number;
  overZ: number;
}

// A change of roof plane can split a continuous wall. Keep the window grid
// in metres across that joint, including two halves of the same gable.
function contiguous(a: Edge, b: Edge) {
  return Math.abs(a.x+a.dx-b.x)<.05 && Math.abs(a.z+a.dz-b.z)<.05;
}

function aligned(a: Edge, b: Edge) {
  return contiguous(a,b) && a.dx*b.dx+a.dz*b.dz > .998*a.length*b.length;
}

function mitre(before: Edge, after: Edge, overhang: number) {
  const nx = before.dz/before.length+after.dz/after.length;
  const nz = -before.dx/before.length-after.dx/after.length;
  const scale = overhang/Math.max(.65,(nx*nx+nz*nz)*.5);
  after.overX = nx*scale;
  after.overZ = nz*scale;
}

export function decodeDistrict(view: DataView, start: number, buildings: Float32Array, x: number, z: number) {
  let end = start, vertices = 0;
  const near = (b: number) => Math.hypot(x+buildings[b],z+buildings[b+2])<=OVERHANG_M;
  for (let b=0;b<buildings.length;b+=13) {
    const walls = view.getUint16(end,true), roof = view.getUint16(end+2,true);
    if (walls%6 || roof%3 || !roof || !walls) throw new Error('Malha inválida');
    vertices += walls+roof+(near(b)?walls/6*WING:0);
    end += 4+(walls+roof)*10;
  }
  if (end>view.byteLength) throw new Error('Malha truncada');
  const data = new Float32Array(vertices*DISTRICT_STRIDE);
  let cursor = start, a = 0;
  const word = (offset: number) => view.getInt16(offset,true);
  const edges: Edge[] = [];

  for (let b=0;b<buildings.length;b+=13) {
    const walls = view.getUint16(cursor,true), roof = view.getUint16(cursor+2,true);
    cursor += 4;
    const ridge = buildings[b+6], soffit = ridge-buildings[b+7];
    const style = Math.floor(buildings[b+11]/64);
    const trim = near(b);
    const c = Math.cos(buildings[b+3]), s = Math.sin(buildings[b+3]);
    function vertex(px:number,py:number,pz:number,u:number,v:number,kind:number,span=0,depth=0) {
      data[a++] = px;
      data[a++] = py;
      data[a++] = pz;
      data[a++] = u;
      data[a++] = v;
      data[a++] = kind;
      data[a++] = soffit;
      for (let k=0;k<4;k++) data[a++] = buildings[b+8+k];
      data[a++] = span;
      data[a++] = depth;
    }

    const count = walls/6;
    edges.length = count;
    for (let i=0;i<count;i++) {
      const p=cursor+i*60+10;
      const dx=(word(p+10)-word(p))/32, dz=(word(p+14)-word(p+4))/32;
      edges[i] = { x:word(p)/32, z:word(p+4)/32, y:word(p+2)/32, dx,dz,
        length: Math.max(.001,Math.hypot(dx,dz)), overX:0,overZ:0 };
    }
    for (let i=0;i<count;) {
      const first=i;
      let length=edges[i++].length;
      while (i<count && aligned(edges[i-1],edges[i])) length+=edges[i++].length;
      let offset = 0;
      for (let k=first;k<i;k++) {
        const edge = edges[k];
        for (let j=0;j<6;j++,cursor+=10) {
          const u = offset+((j===2||j>=4)?edge.length:0);
          vertex(word(cursor)/32,word(cursor+2)/32,word(cursor+4)/32,u,word(cursor+8)/16,0,length,word(cursor+6)/16);
        }
        offset += edge.length;
      }
    }
    for (let i=0;i<roof;i++,cursor+=10) {
      const px=word(cursor)/32, pz=word(cursor+4)/32;
      const across = (pz-buildings[b+2])*c-(px-buildings[b])*s;
      vertex(px,word(cursor+2)/32,pz,word(cursor+6)/16,word(cursor+8)/16,1,ridge,across);
    }
    if (!trim) continue;

    const reach = Math.min(style===3?.095:style===2?.38:.32,buildings[b+5]*.062);
    // Each exterior and courtyard closes separately. Bevel sharp corners so
    // a clipped footprint cannot generate a spike crossing the next street.
    for (let i=0;i<count;) {
      const first=i;
      while (++i<count && contiguous(edges[i-1],edges[i])) mitre(edges[i-1],edges[i],reach);
      mitre(edges[i-1],edges[first],reach);
      for (let j=first;j<i;j++) {
        const l = edges[j], r = edges[j+1<i?j+1:first];
        function corner(right:boolean,outer:boolean,down:boolean,kind:number) {
          const point = right?r:l;
          const ox = outer ? point.overX : 0;
          const oz = outer ? point.overZ : 0;
          const dy = (down?-.13:.002)-(outer&&style!==3?.058:0);
          vertex(point.x+ox,point.y+dy,point.z+oz,right?l.length:0,down?0:1,kind,l.length);
        }
        // Outward winding on fascia, top and underside. All three surfaces
        // share the exact same endpoints so no daylight appears at the hip.
        for (const id of [0,1,3,0,3,2]) corner(!!(id&1),!!(id&2),false,2);
        for (const id of [0,2,3,0,3,1]) corner(!!(id&1),true,!(id&2),3);
        for (const id of [0,2,3,0,3,1]) corner(!!(id&1),!!(id&2),true,4);
      }
    }
  }
  if (cursor!==end || a!==data.length) throw new Error('Extensão dos beirais inválida');
  return { data, end };
}

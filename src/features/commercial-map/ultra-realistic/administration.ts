import { Color, Float32BufferAttribute, Vector3, type BufferGeometry, type Object3D } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import type { AdministrativeCenterEntranceLayout } from '../utils/administrativeCenterEntrance';
import { createInternalLeafLobe } from '../utils/internalTreeVisuals';
import { pilotRandom } from '../utils/vegetationPilot';

const vec = (x: number, y: number, z: number) => new Vector3(x, y, z);
type Section = (a: Vector3, b: Vector3, height: number, width: number, colour: string) => void;

// The entrance rotates with B11. Work in the same frame as the original
// canopy, platform and hedge. All dimensions below are illustrative.
export function entranceTrim(root: Object3D, metal: Section, masonry: Section, tube: Section) {
  const layout: AdministrativeCenterEntranceLayout | undefined = root.userData.entranceLayout;
  if (!layout) return;
  const { body, canopy, walkway, door, hedgeRows } = layout;
  root.updateWorldMatrix(true, false);
  const world = (v: Vector3) => v.applyMatrix4(root.matrixWorld);
  const paint = '#3b4140', sill = '#939186', dark = '#2d3232', bronze = '#8f8062';
  const beam = (a: Vector3, b: Vector3, h: number, w: number, c: string) => metal(world(a), world(b), h, w, c);
  const rail = (a: Vector3, b: Vector3, r: number, c: string) => tube(world(a), world(b), r, r, c);
  // Vertical and sloped members use a round section. The rectangular
  // courses are horizontal, with their cross-section in the Y axis.
  const x = door.x + .016;
  const z = door.centerZ;
  const hw = door.width * .5;
  const base = door.bottomY;
  const high = base + door.height;
  for (const y of [base+.014,high-.09,high]) {
    beam(vec(x,y,z-hw),vec(x,y,z+hw),.013,.014,paint);
  }
  for (const k of [-.65,0,.65]) {
    const v = z + hw*k;
    rail(vec(x,base,v),vec(x,high,v),.006,paint);
  }
  for (const side of [-1,1]) {
    const v = z + side*.023;
    rail(vec(x+.017,base+.11,v),vec(x+.017,base+.212,v),.0038,bronze);
    for (const y of [base+.114,base+.208]) {
      rail(vec(x,y,v),vec(x+.017,y,v),.0032,bronze);
    }
    const verge = z + side*(walkway.maxZ - walkway.minZ)*.5;
    const start = walkway.minX+.092;
    masonry(world(vec(start,.063,verge)), world(vec(walkway.maxX,.063,verge)), .019,.018,sill);
    // Painted edging and tactile strip on the covered path. No new road marking.
    beam(vec(start,.069,z+side*.012),vec(walkway.maxX,.069,z+side*.012),.0026,.021,'#c89a42');
    const v0 = canopy.minZ + (side>0 ? canopy.maxZ - canopy.minZ : 0);
    beam(vec(canopy.minX,canopy.eaveY-.012,v0),vec(canopy.maxX,canopy.eaveY-.012,v0),
      .021,.014,'#616968');
    for (let i=1;i<8;i++) {
      const t = i/8;
      const y = canopy.eaveY+(canopy.ridgeY-canopy.eaveY)*t-.013;
      const v1 = v0+(z-v0)*t;
      beam(vec(canopy.minX,y,v1),vec(canopy.maxX,y,v1),.008,.006,'#72766d');
    }
  }
  const n = Math.ceil((walkway.maxX-walkway.minX-.09)/.063);
  for (let j=1;j<n;j++) {
    const a = walkway.minX+.09 + j*(walkway.maxX-walkway.minX-.09)/n;
    masonry(world(vec(a,.0685,z-hw)),world(vec(a,.0685,z+hw)),.0015,.0016,'#69685d');
  }
  // Open steel flight visible on the right behind the garden in the
  // 30 Oct 2026 view. Keep its foot on the lawn, clear of the trunk.
  const floor = hedgeRows[0].elevation;
  const landing = canopy.eaveY + .052;
  const steps = Math.round((landing-floor)/.0265);
  const run = Math.min(.045,(canopy.maxX-body.endX-.24)/steps);
  const rise = (landing-floor)/steps;
  const inner = canopy.minZ-.078;
  const outer = Math.max(layout.lawn.minZ+.02,inner-.18);
  const stop = body.endX+.179;
  const tread = (i: number) => stop+(steps-i)*run;
  const level = (i: number) => floor+i*rise;
  for (let i=1;i<=steps;i++) {
    const dx = tread(i)+run*.5;
    beam(vec(dx,level(i),outer),vec(dx,level(i),inner),.006,run+.001,paint);
    beam(vec(dx+run*.48,level(i)-.004,outer),vec(dx+run*.48,level(i)-.004,inner),.009,.003,sill);
  }
  const dx = body.endX+.09;
  beam(vec(dx,landing,outer),vec(dx,landing,inner),.012,.18,paint);
  for (const v of [inner,outer]) {
    rail(vec(tread(0),floor,v),vec(stop,landing-.017,v),.011,dark);
    for (const h of [.077,.151]) {
      rail(vec(tread(0),floor+h,v),vec(stop,landing+h,v),.0045,paint);
      rail(vec(stop,landing+h,v),vec(body.endX,landing+h,v),.0045,paint);
    }
    for (let i=0;i<=steps;i++) {
      if (i%3===0 || i===steps) {
        rail(vec(tread(i),level(i)-.015,v),vec(tread(i),level(i)+.151,v),.004,paint);
      }
    }
    for (const end of [stop,body.endX+.015]) {
      rail(vec(end,floor,v),vec(end,landing,v),.011,paint);
    }
  }
}

// One clipped shrub per clump. The underlying row dimensions and walkway
// clearance are read from the same layout as the common quality profiles.
export function entranceHedge(layout: Pick<AdministrativeCenterEntranceLayout,'hedgeRows'>, step=.092) {
  const random = pilotRandom(118351);
  const source = createInternalLeafLobe(91,1.07);
  const lobes: BufferGeometry[] = [];
  for (const row of layout.hedgeRows) {
    const count = Math.ceil((row.maxX-row.minX)/step);
    const dx = (row.maxX-row.minX)/count;
    for (let i=0;i<count;i++) {
      const g = source.clone().rotateY(random()*6.28);
      g.computeBoundingBox();
      const box = g.boundingBox!;
      const mid = box.getCenter(new Vector3());
      const size = box.getSize(new Vector3());
      const height = row.height*(.9+.15*random());
      const z = (row.minZ+row.maxZ)*.5;
      g.translate(-mid.x,-mid.y,-mid.z);
      g.scale(dx*(i===0||i===count-1?1.1:1.48)/size.x,height/size.y,
        (row.maxZ-row.minZ)*(.75+.21*random())/size.z);
      g.translate(row.minX+(i+.5)*dx,row.elevation+height*.5,z+.012*(random()-.5));
      const p = g.getAttribute('position');
      const colour = new Float32Array(p.count*3);
      const tint = new Color(i%3 ? '#819947' : '#8a9f55');
      for (let j=0;j<p.count;j++) {
        const t = (p.getY(j)-row.elevation)/height;
        const f = .28 + .98*t;
        colour.set([tint.r*f,tint.g*f,tint.b*f],j*3);
      }
      g.setAttribute('color',new Float32BufferAttribute(colour,3));
      lobes.push(g);
    }
  }
  const result = mergeBufferGeometries(lobes, false)!;
  result.computeBoundingSphere();
  for (const part of lobes) part.dispose();
  source.dispose();
  return result;
}

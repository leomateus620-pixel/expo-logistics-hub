import {
  BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3,
  type Scene,
} from 'three';
import { buildParkAccessArchitectureModel } from '../utils/parkAccessArchitecture';
import { PARK_ACCESS_INFRASTRUCTURE_INPUT } from '../utils/parkAccessSpatialPlanAdapter';
import { PARK_ACCESS_SPATIAL_PLAN } from '../data/parkAccessSpatialPlan';
import { disposeInstancedMesh } from '../utils/instancedMeshDisposal';
import type { RegionalLight } from './regionalLight';
import { ignore } from './region';
import { streetReturns, verge } from './approaches';
import { pavementReturns } from './thresholds';
import { entranceTrim } from './administration';
import { junctionEdge } from './junction';

type Piece = { matrix: Matrix4; color: Color };
type Roof = { width: number; depth: number; matrix: Matrix4; id: string };

function roofPanels(scene: Scene) {
  const panels: Roof[] = [];
  scene.traverse(node => {
    if (node.name !== 'pavilion-finish:roof' || !(node instanceof InstancedMesh)) return;
    const id = node.parent?.name.split(':')[1];
    if (!id) return;
    node.updateWorldMatrix(true, false);
    for (let i = 0; i < node.count; i++) {
      const matrix = new Matrix4();
      node.getMatrixAt(i, matrix);
      matrix.premultiply(node.matrixWorld);
      const width = new Vector3().setFromMatrixColumn(matrix, 0).length();
      const depth = new Vector3().setFromMatrixColumn(matrix, 2).length();
      panels.push({ id, matrix, width, depth });
    }
  });
  return panels;
}

// Work directly from each as-rendered slope. There is no second plan and no
// assumption that the technical identifier is a commercial pavilion number.
export function architecture(scene: Scene, light: RegionalLight,
  lawn: (source: MeshStandardMaterial,kind?:number) => MeshStandardMaterial,
) {
  const group = new Group();
  group.name = 'Acabamento das coberturas e guias';
  group.raycast = ignore;
  const steel: Piece[] = [], pipes: Piece[] = [], curb: Piece[] = [];
  const up = new Vector3(0, 1, 0);
  const axis = new Vector3(1, 0, 0);
  const drains: Vector3[] = [];
  function span(bucket: Piece[], a: Vector3, b: Vector3, thickness: number, width: number, tone: string) {
    const delta = b.clone().sub(a);
    const length = delta.length();
    if (length < .0001) return;
    const center = a.clone().lerp(b, .5);
    const round = bucket === pipes;
    const rotation = new Quaternion().setFromUnitVectors(round ? up : axis, delta.normalize());
    const scale = round ? new Vector3(width, length, width) : new Vector3(length, thickness, width);
    bucket.push({ matrix: new Matrix4().compose(center, rotation, scale), color: new Color(tone) });
  }
  const administration = scene.getObjectByName('administrative-center-entrance:B11');
  if (administration) {
    entranceTrim(administration, span.bind(null, steel), span.bind(null, curb), span.bind(null, pipes));
  }
  const zinc = '#959f9b', dark = '#555e60', seam = '#666b65', glint = '#c6c9bd';
  for (const { id, matrix, width, depth } of roofPanels(scene)) {
    const p = (x: number, y: number, z: number) => new Vector3(x / width, 0, z / depth)
      .applyMatrix4(matrix).addScaledVector(up, y);
    const w = width * .5, d = depth * .5;
    const canopy = depth < 1.1;
    const back = -d - (canopy ? .008 : .108);
    const front = d + (canopy ? .035 : .018);
    // Hemmed edge and shadow gap. Avoid projecting into the neighbouring bay.
    const outer = canopy ? front : back;
    span(steel, p(-w,.006,outer), p(w,.006,outer), .028, .026, zinc);
    span(steel, p(-w,-.011,outer), p(w,-.011,outer), .008, .031, dark);
    span(steel, p(-w,.019,outer), p(w,.019,outer), .005, .032, glint);
    if (canopy) {
      if (id === 'B6' || id === 'B3') {
        // The photographed canopy reads as a dark soffit underneath.
        span(steel,p(-w,-.019,0),p(w,-.019,0),.014,depth*.966,'#393f42');
        const count = Math.ceil(width/.056);
        for (let i=0; i<count; i++) {
          const x=-w+(i+.5)*width/count;
          span(steel,p(x,-.03,-d),p(x,-.03,d),.011,.009,'#62676a');
        }
      }
      for (let i = 0; i < Math.ceil(width / .32); i++) {
        const x = -w + (i + .5) * width / Math.ceil(width / .32);
        span(steel, p(x,-.036,-d), p(x,-.036,d), .022, .012, dark);
      }
      continue;
    }
    span(steel, p(-w,-.01,-d-.048), p(w,-.01,-d-.048), .02, .11, dark);
    // Fold joints spaced in metres, along the pitch of the existing roof.
    const pitch = Math.round(depth / .165);
    for (let i = 1; i < pitch; i++) {
      const z = -d + i * depth / pitch;
      span(steel, p(-w,.014,z), p(w,.014,z), .0065, .0065, i%5 ? zinc : seam);
    }
    if (id === 'B1') continue; // Concealed behind the parapet in the reference.
    const x = p(w,0,0).y < p(-w,0,0).y ? w : -w;
    // Cover the exposed butt end of the two rake boards, once per ridge.
    if (x<0) {
      const nose = p(-x,.012,d+.057);
      span(steel,nose.clone().addScaledVector(up,-.042),nose.clone().addScaledVector(up,.013),.058,.042,dark);
      span(steel,p(-x,.024,back-.004),p(-x,.024,d+.072),.012,.06,zinc);
    }
    const edge = p(x,-.037,back);
    const opposite = p(x,-.037,d);
    span(steel, edge, opposite, .034, .039, dark);
    span(steel, p(x,-.02,back), p(x,-.02,d), .008, .046, zinc);
    if (drains.some(other => other.distanceToSquared(edge) < .025)) continue;
    drains.push(edge);
    // Short elbow, pipe sleeve and bracket collars. These are illustrative
    // flashings, never openings or additions to commercial floor area.
    const drop = p(.96*x,-.117,-d-.043);
    const foot = new Vector3(drop.x, .084, drop.z);
    if (drop.y <= foot.y) continue;
    span(pipes, edge, drop, 0, .013, zinc);
    span(pipes, drop, foot, 0, .012, zinc);
    span(pipes, foot, foot.clone().addScaledVector(up, .19), 0, .0155, dark);
    for (let y = .182; y < drop.y; y += .32) {
      const a = new Vector3(drop.x, y, drop.z);
      span(pipes, a, a.clone().addScaledVector(up, .011), 0, .016, dark);
      const b = p(.96*x,0,-d+.012);
      b.y = y;
      span(steel, a, b, .009, .013, dark);
    }
  }
  // Door and window reveals are constrained by the current facade panels.
  // Do not generate bays on the unobserved rear elevations.
  scene.traverse(node => {
    if (!(node instanceof InstancedMesh) || !node.parent?.name.startsWith('architecture-2026:')) return;
    const door = node.name === 'pavilion-finish:dark';
    if (!door && node.name !== 'pavilion-finish:glass') return;
    node.updateWorldMatrix(true,false);
    const matrix = new Matrix4();
    for (let i=0; i<node.count; i++) {
      node.getMatrixAt(i,matrix);
      matrix.premultiply(node.matrixWorld);
      const w = new Vector3().setFromMatrixColumn(matrix,0).length();
      const h = new Vector3().setFromMatrixColumn(matrix,1).length();
      const d = new Vector3().setFromMatrixColumn(matrix,2).length();
      if (w<.16 || h<.13 || d>w) continue;
      const p = (x:number,y:number,z:number) => new Vector3(x/w,y/h,.5+z/d).applyMatrix4(matrix);
      const x=w*.5, y=h*.5;
      if (!door) {
        // Recessed glass beds into a dark rubber gasket and a folded sill.
        for (const s of [-1,1]) {
          span(steel,p(-x,s*(y-.004),.003),p(x,s*(y-.004),.003),.009,.009,'#313c3d');
          span(steel,p(s*(x-.004),-y,.003),p(s*(x-.004),y,.003),.008,.008,'#414746');
        }
        span(steel,p(-x,-y-.004,.037),p(x,-y-.004,.037),.009,.073,'#75807d');
        span(steel,p(-x,-y-.012,.074),p(x,-y-.012,.074),.014,.006,'#60665f');
        continue;
      }
      // Folded track, meeting stiles and narrow handles. Rails end inside
      // the existing threshold. These meshes never participate in picking.
      span(steel,p(-x,y-.008,.014),p(x,y-.008,.014),.021,.034,'#41464a');
      span(steel,p(-x,y-.021,.026),p(x,y-.021,.026),.007,.017,'#878b89');
      span(steel,p(-x,-y+.006,.007),p(x,-y+.006,.007),.011,.021,'#4c4b49');
      for (const s of [-1,1]) {
        span(steel,p(.011*s,-y,.013),p(.011*s,y,.013),.011,.007,'#828684');
        const a=p(.031*s,-y+.129,.009), b=p(.031*s,-y+.174,.009);
        const c=p(.031*s,-y+.129,.033), e=p(.031*s,-y+.174,.033);
        span(pipes,a,c,0,.0032,dark);
        span(pipes,b,e,0,.0032,dark);
        span(pipes,c,e,0,.0034,zinc);
        for (const t of [.14,.49,.87]) {
          const v=h*t-y;
          span(steel,p((x-.059)*s,v,.014),p((x-.006)*s,v,.014),.011,.007,'#565b5c');
        }
      }
    }
  });
  // Supply the visible side down to grade, within the existing curb footprint.
  // Each step in the surveyed path remains a step. No new line across a gate.
  const path = PARK_ACCESS_SPATIAL_PLAN.benvenutoPavilionEdge.parkingCurb;
  for (let i = 1; i < path.length; i++) {
    const a = new Vector3(path[i - 1][0], -.029, path[i - 1][1]);
    const b = new Vector3(path[i][0], -.029, path[i][1]);
    const direction = b.clone().sub(a);
    const normal = direction.clone().normalize().cross(up);
    a.addScaledVector(normal,-.0375);
    b.addScaledVector(normal,-.0375);
    span(curb,a,b,.111,.073,'#918e85');
    const sections = Math.max(1,Math.round(direction.length()/.185));
    for (let j = 1; j < sections; j++) {
      const joint = a.clone().lerp(b,j/sections);
      joint.y = .057;
      span(curb,joint.clone().addScaledVector(normal,-.0378),joint.clone().addScaledVector(normal,.0378),.023,.0019,'#7c8079');
    }
  }
  // Resolve the control booths and the slab from the same gate recipe as
  // ParkAccessInfrastructure. In particular, bridge the visible gap between
  // the top of each column and the underside of the roof.
  const gateParts: Piece[] = [];
  const gate = buildParkAccessArchitectureModel(PARK_ACCESS_INFRASTRUCTURE_INPUT.gates.filter(g=>g.key==='gate3'),null);
  const canopy = gate.opaque.find(part=>part.featureId==='gate3:canopy');
  const bearing = canopy ? canopy.position[1]-canopy.scale[1]*.5 : 0;
  for (const part of [...gate.opaque,...gate.glass,...gate.metal]) {
    const {featureId:id, scale:[w,h,d]} = part;
    const matrix = new Matrix4().makeRotationFromQuaternion(new Quaternion(...part.quaternion))
      .setPosition(...part.position);
    function member(x:number,y:number,z:number,length:number,height:number,depth:number,tone:string) {
      const local = new Matrix4().makeScale(length,height,depth).setPosition(x,y,z);
      gateParts.push({matrix:local.premultiply(matrix),color:new Color(tone)});
    }
    if (id.includes(':front-window')) {
      for (const s of [-1,1]) {
        member(s*w*.5,0,d*.5,.014,h+.018,.023,'#343d43');
        member(0,s*h*.5,d*.5,w,.014,.018,'#495258');
      }
      member(0,0,d*.5,.01,h,.013,'#495258');
      member(0,-h*.56,d*.76,w+.055,.013,.066,zinc);
      member(0,-h*.625,d*1.51,w+.055,.012,.009,dark);
    } else if (id.includes(':outer-post') || id.includes(':booth-trim')) {
      const post = id.includes(':outer-post');
      const gap = bearing-part.position[1]-h*.5;
      if (gap>0) member(0,(h+gap)*.5,0,w*(post?.92:.18),gap+.002,d*.84,'#424c50');
      member(0,h*.5+gap-.008,0,w*(post?1.11:.26),.016,d*.96,'#313f46');
      if (post) {
        member(0,-h*.5+.057,0,w+.033,.021,d+.03,'#495152');
        for (const s of [-1,1]) member(s*(w*.5-.006),0,d*.5,.01,h-.007,.009,'#40484d');
      } else member(0,-h*.5,0,w+.004,.007,d+.006,'#59605e');
    } else if (part===canopy) {
      member(0,h*.5,0,w+.012,.014,d+.022,'#6b777c');
      member(0,h*.5-.011,d*.5,w+.012,.012,.012,'#3b494f');
      const bays = Math.round(w/.17);
      for(let i=0;i<=bays;i++) {
        const x=w*(i/bays-.5);
        member(x,0,d*.5,.005,h-.003,.007,'#283842');
        member(x,-h*.5,0,.011,.012,d,'#444b4d');
      }
    } else if (id.includes(':booth-')) {
      member(0,-h*.5+.062,0,w+.008,.041,d+.008,'#737a77');
      for (const s of [-1,1]) member(s*w*.5,0,d*.5,.021,h,.021,'#b5b5ab');
    }
  }
  function batch(parts: Piece[], pipe: boolean, metal: boolean) {
    const geometry = pipe ? new CylinderGeometry(1,1,1,10) : new BoxGeometry();
    const material = new MeshStandardMaterial({ roughness: metal ? .47 : .89, metalness: metal ? .51 : .02 });
    const mesh = new InstancedMesh(geometry,material,parts.length);
    mesh.raycast = ignore;
    mesh.castShadow = metal;
    mesh.receiveShadow = true;
    parts.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }
  // The district owns the frames at every quality. Reuse its count for
  // diagnostics without cloning every glass instance, including balustrades.
  let windows = 0;
  scene.getObjectByName('lateral-residential-district')?.traverse(node => {
    windows += node.userData.windowCount ?? 0;
  });
  const shoulder = verge();
  shoulder.material = lawn(shoulder.material);
  const approach = junctionEdge();
  approach.material = lawn(approach.material,1);
  group.add(shoulder,approach);
  const thresholds = pavementReturns(scene);
  if (thresholds) {
    const source = thresholds.material;
    thresholds.material = lawn(source,1);
    source.dispose();
    group.add(thresholds);
  }
  const grade = streetReturns(scene);
  const gateBatch = batch(gateParts,false,true);
  const batches = [batch(steel,false,true), batch(pipes,true,true), batch(curb,false,false),gateBatch];
  let source = scene.getObjectByName('park-access-architecture-opaque');
  return {
    group, grade, windows,
    count: steel.length + pipes.length + curb.length + gateParts.length,
    update() {
      const rain = light.uniforms.ultraRain.value;
      if (source && !source.parent) source = scene.getObjectByName('park-access-architecture-opaque');
      gateBatch.visible = Boolean(source?.visible && source.parent?.visible);
      gateBatch.material.roughness = batches[0].material.roughness = batches[1].material.roughness = .47 - .23 * rain;
      batches[2].material.roughness = .89 - .28 * rain;
    },
    dispose() {
      grade(false);
      group.removeFromParent();
      shoulder.geometry.dispose();
      shoulder.material.dispose();
      approach.geometry.dispose();
      approach.material.dispose();
      thresholds?.geometry.dispose();
      thresholds?.material.dispose();
      for (const mesh of batches) {
        disposeInstancedMesh(mesh);
        mesh.material.dispose();
        mesh.geometry.dispose();
      }
      group.clear();
    },
  };
}

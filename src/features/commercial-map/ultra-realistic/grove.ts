import {
  Color, CylinderGeometry, DoubleSide, Frustum, Group, InstancedMesh, Matrix4, MeshLambertMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion, Sphere, Vector3, type Texture,
} from 'three';
import { commercialArvoredoTreeVariation, commercialTreeSpecimenProfile } from '../data/commercialTreeSpecimens';
import type { CommercialMapTree } from '../data/commercialTrees';
import { commercialTreePresentationProfile } from '../components/canvas/CommercialTreeLayer';
import { commercialTreeWoodStructure } from '../utils/commercialTreeWoodStructure';
import { eventCenterForecourtTreeProfile } from '../utils/eventCenterForecourtTrees';
import {
  createInternalFoliageMaterial, createInternalLeafLobe, INTERNAL_TREE_TRUNK_RADIUS_FACTOR, isInternalParkVegetationPoint,
} from '../utils/internalTreeVisuals';
import { createCommercialTreeSurfaceResolver } from '../utils/treeLayer';
import { commercialMapFrameActivity } from '../utils/frameActivity';
import { disposeInstancedMesh } from '../utils/instancedMeshDisposal';
import { pilotHash, pilotRandom } from '../utils/vegetationPilot';
import type { Request } from './runtime';
import { ignore } from './region';
import { leafFloor } from './woodland';

const UP = new Vector3(0, 1, 0);
const MAX = 64;

// The base narrows inside the registered stem. The flare only emerges near
// the soil line, with continuous bark between the shallow lateral roots.
function rootCollar() {
  const shape = new CylinderGeometry(1, 1, 1, 24, 6, true);
  const v = shape.attributes.position;
  for (let i=0;i<v.count;i++) {
    const h = v.getY(i)+.5;
    const a = Math.atan2(v.getZ(i),v.getX(i));
    const radial = .87 + .18*(1-h) + (.6+.32*Math.cos(5*a+h)+.21*Math.cos(3*a-1.1))*Math.pow(1-h,3.8);
    v.setXYZ(i,v.getX(i)*radial,h,v.getZ(i)*radial);
  }
  shape.computeVertexNormals();
  return shape;
}
const limits = { LOW: 12, MEDIUM: 28, HIGH: 48, ULTRA: MAX };
type Stem = { matrix: Matrix4; color: Color };

function treeBounds(tree:CommercialMapTree,y:number) {
  const variation = commercialArvoredoTreeVariation(tree.id);
  const radius = tree.canopyRadius * (variation?.crown ?? 1);
  const h = (tree.trunkHeight + tree.crownHeight)*.5;
  const center = new Vector3(tree.position[0],y+h,tree.position[1]);
  return { tree,y, sphere:new Sphere(center,Math.hypot(radius,h)),radius,rank:0,active:false,litter:false };
}
type Crown = ReturnType<typeof treeBounds>;

function shoots({tree,y,radius}: Crown) {
  const random = pilotRandom(pilotHash(tree.id));
  const base = new Vector3(tree.position[0], y, tree.position[1]);
  const specimen = commercialTreeSpecimenProfile(tree.id);
  const variation = commercialArvoredoTreeVariation(tree.id);
  const inside = isInternalParkVegetationPoint(tree.position);
  const forecourt = eventCenterForecourtTreeProfile(tree);
  const trunk = tree.trunkRadius * (variation?.trunk ?? 1) * (inside ? INTERNAL_TREE_TRUNK_RADIUS_FACTOR : 1)
    * (forecourt?.trunkRadiusScale ?? 1);
  const roots: Stem[] = [];
  const grove = tree.area === 'PAVILIONS_1_14_GROVE' || tree.area === 'RUA_BRASIL_GROVE';
  const perimeter = !inside;
  const hue = tree.area === 'EXPORURAL' ? '#84a058' : tree.quadra === 'J' ? '#668849' : perimeter ? '#658352' : '#739346';
  const foliage: Stem[] = [], wood: Stem[] = [], litter: Stem[] = [];
  function limb(start: Vector3, end: Vector3, width: number) {
    const delta = end.clone().sub(start);
    const length = delta.length();
    if (length < .001) return;
    const matrix = new Matrix4().compose(start.clone().lerp(end, .5), new Quaternion().setFromUnitVectors(UP,delta.normalize()),
      new Vector3(width,length,width));
    wood.push({ matrix, color: new Color('#564233').multiplyScalar(.69+.48*random()) });
  }
  function spray(end: Vector3, size: number, force: number) {
    const matrix = new Matrix4().compose(end, new Quaternion().setFromAxisAngle(UP,random()*6.283),
      new Vector3(size, size*(.51+random()*.42), size*(.79+random()*.21)));
    foliage.push({ matrix, color: new Color(hue).multiplyScalar(force * (.72 + random() * .67)) });
  }
  if (specimen) {
    // Keep the leaning and low-fork trees. Sprays follow photographed tips
    // rather than superimposing a second upright trunk on the specimen.
    for (const arm of [...specimen.limbs, ...specimen.fineWood]) {
      const [x,h,z] = arm[arm.length-1];
      if (h < .38 || foliage.length >= 31) continue;
      const end = base.clone().add(new Vector3(x,h,z));
      spray(end,Math.min(radius*.21,.23),.98);
    }
  } else {
    const profile = commercialTreePresentationProfile(tree);
    const originals = forecourt?.wood ?? commercialTreeWoodStructure(tree);
    const branches = perimeter ? 5 : 6;
    for (let i = 0; i < branches; i++) {
      // Continue the two existing forks from their exact authored tips.
      const fork = inside ? originals.branches[i] : undefined;
      const az = fork ? profile.rotation + tree.visualVariant*.71 + i*Math.PI*.93
        : 2.39996*i + tree.visualVariant*.74 + random()*.62;
      const altitude = .17 + .49 * (i+.42*random()) / branches;
      const horizontal = radius*(.65-altitude*.33) * (forecourt?.crownScaleXZ ?? 1);
      const lower = forecourt?.crownLift ?? 0;
      const start = base.clone();
      if (fork) {
        const stride = tree.canopyRadius*.3*(forecourt?.branchSpreadScale ?? 1);
        start.add(new Vector3(Math.cos(az)*stride,fork.endY-.014,Math.sin(az)*stride));
      } else {
        start.y += originals.trunkHeight*(i === 2 ? .95 : .63+random()*.26);
      }
      const tip = base.clone().add(new Vector3(Math.cos(az)*horizontal,
        tree.trunkHeight + lower + altitude*tree.crownHeight*(forecourt?.crownScaleY ?? 1), Math.sin(az)*horizontal));
      const elbow = start.clone().lerp(tip,.47).add(new Vector3(radius*(random()-.5)*.16,0,radius*(random()-.5)*.16));
      limb(start,elbow,trunk*(fork ? .25 : .34));
      limb(elbow,tip,trunk*.16);
      for (const side of [-1,1]) {
        const phase = az + side*(.69+random()*.61);
        const b = tip.clone().add(new Vector3(Math.cos(phase)*radius*.19,tree.crownHeight*(.05+random()*.15),
          Math.sin(phase)*radius*.19));
        const joint = elbow.clone().lerp(tip,.43+random()*.42);
        limb(joint,b,trunk*.088);
        spray(b,radius*(.19+random()*.087),.9+altitude*.44);
        spray(joint.clone().lerp(b,.38),radius*.21,.75+altitude*.28);
      }
    }
    if (inside) {
      // The stock two forks part below the end of the stem. Carry one
      // tapering leader and a lateral shoot past that end into the crown.
      const angle = profile.rotation + tree.visualVariant*1.69;
      const along = new Vector3(Math.sin(angle),0,Math.cos(angle));
      const shoulder = base.clone().addScaledVector(UP,originals.trunkHeight*.957);
      const elbow = base.clone().addScaledVector(UP,originals.trunkHeight+tree.crownHeight*.118)
        .addScaledVector(along,Math.min(trunk*1.05,radius*.079));
      const high = Math.max(elbow.y+tree.crownHeight*.07,
        y+tree.trunkHeight+(forecourt?.crownLift ?? 0)+tree.crownHeight*.57);
      const top = elbow.clone().addScaledVector(along,radius*.137);
      top.y = high;
      const other = elbow.clone().addScaledVector(along,-radius*.212);
      other.y += tree.crownHeight*.19;
      limb(shoulder,elbow,trunk*.425);
      limb(elbow,top,trunk*.231);
      limb(elbow,other,trunk*.143);
      spray(top,radius*.22,1.04);
      spray(other,radius*.247,.94);
    }
    if (profile.contactPatchVisible && !tree.relatedLotId && inside) {
      const p = base.clone();
      p.y = tree.area === 'PAVILIONS_1_14_GROVE' ? .021 : y-.012;
      roots.push({
        matrix: new Matrix4().compose(p, new Quaternion().setFromAxisAngle(UP,profile.rotation),
          new Vector3(trunk*profile.trunkScaleX,trunk*2.2,trunk*profile.trunkScaleZ)),
        color: new Color('#574131').multiplyScalar(.68+.46*random()),
      });
    }
  }
  if (grove && !tree.relatedLotId && tree.placement !== 'STREET_EDGE' && tree.placement !== 'SIDEWALK_EDGE') {
    for (let i=0; i<44; i++) {
      const a = random()*Math.PI*2, r = radius*(.08+random()**1.27*.52);
      const x=base.x+r*Math.cos(a), z=base.z+r*Math.sin(a);
      const floor=leafFloor(x,z);
      if (floor === undefined) continue;
      const end = new Vector3(x,floor+.00054+random()*.00061,z);
      const matrix = new Matrix4().compose(end, new Quaternion().setFromAxisAngle(UP,a*4),
        new Vector3(.009+random()*.008,1,.014+random()*.018));
      litter.push({ matrix, color: new Color(i%3 ? '#89704a' : '#ac964a') });
    }
  }
  return { wood, foliage, litter, roots };
}

export function groveDetail(request: Request, atlas: Texture) {
  const group = new Group();
  group.raycast = ignore;
  group.name = 'Arborização • ramos de proximidade';
  const twigs = new InstancedMesh(new CylinderGeometry(.49,1,1,6,1,true),
    new MeshStandardMaterial({ roughness: .91 }), MAX*30);
  const roots = new InstancedMesh(rootCollar(),new MeshStandardMaterial({ roughness: .96 }),MAX);
  const leaf = createInternalFoliageMaterial(atlas);
  const time = { value: 0 };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const baseShader = leaf.onBeforeCompile;
  leaf.customProgramCacheKey = () => 'ultra-foliage-wind-v1';
  leaf.onBeforeCompile = (shader, renderer) => {
    baseShader.call(leaf, shader, renderer);
    shader.uniforms.branchTime = time;
    shader.vertexShader = 'uniform float branchTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
      float bend = dot(instanceMatrix[3].xz,vec2(.93,1.42));
      transformed.x += sin(branchTime*1.3+bend+transformed.z)*.033*max(0.,position.y+.51);
      #endif`);
  };
  const tips = new InstancedMesh(createInternalLeafLobe(12,.78),leaf,MAX*32);
  const litter = new InstancedMesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new MeshLambertMaterial({ side:DoubleSide, map:atlas, alphaTest:.38 }),MAX*44);
  const batches = [twigs,tips,litter,roots];
  for (const mesh of batches) {
    mesh.raycast = ignore;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.setColorAt(0,new Color());
    group.add(mesh);
  }
  const projector = new Matrix4(), frustum = new Frustum();
  const candidates: Crown[] = [];
  // Generate twigs only for visible tree crowns. The LRU holds at most
  // two full views and is discarded on any change to the survey or floor.
  const cache = new Map<Crown,ReturnType<typeof shoots>>();
  let previous: typeof candidates = [];
  let inventory: typeof candidates = [];
  let oldTrees: readonly CommercialMapTree[] | null = null;
  let oldSurfaces: ReturnType<Request['view']>['surfaces'] | null = null;
  function reconcile() {
    const { trees, surfaces } = request.view();
    if (oldTrees === trees && oldSurfaces === surfaces) return;
    const ground = createCommercialTreeSurfaceResolver(surfaces);
    inventory = trees.map(tree => treeBounds(tree,ground.groundElevation(tree)));
    cache.clear();
    oldTrees = trees;
    oldSurfaces = surfaces;
  }
  reconcile();
  return {
    group,
    update() {
      const { camera, size, gl, clock } = request.get();
      const { tier, treesVisible } = request.view();
      group.visible = treesVisible;
      if (!treesVisible) return;
      reconcile();
      if (!still && commercialMapFrameActivity(gl).requested) time.value = clock.elapsedTime;
      frustum.setFromProjectionMatrix(projector.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      candidates.length = 0;
      const focal = size.height * camera.projectionMatrix.elements[5] * .5;
      for (const tree of inventory) {
        const d = Math.max(.05,camera.position.distanceTo(tree.sphere.center)-tree.sphere.radius);
        const pixels = tree.radius*focal/d;
        if (pixels < (tree.active ? 18 : 24) || !frustum.intersectsSphere(tree.sphere)) continue;
        tree.rank = pixels * (tree.active ? 1.12 : 1);
        candidates.push(tree);
      }
      candidates.sort((a,b) => b.rank-a.rank);
      candidates.length = Math.min(limits[tier], candidates.length);
      const showLitter = (t:Crown) => t.rank > (t.litter ? 77 : 90);
      if (candidates.length === previous.length && candidates.every(t => t.active && t.litter === showLitter(t))) return;
      previous.forEach(t => { t.active = false; });
      batches.forEach(mesh => { mesh.count = 0; });
      function put(mesh: InstancedMesh, parts: Stem[]) {
        for (const part of parts) {
          mesh.setColorAt(mesh.count, part.color);
          mesh.setMatrixAt(mesh.count++, part.matrix);
        }
      }
      for (const tree of candidates) {
        tree.active = true;
        const parts = cache.get(tree) ?? shoots(tree);
        cache.delete(tree);
        cache.set(tree,parts);
        put(twigs,parts.wood);
        put(tips,parts.foliage);
        put(roots,parts.roots);
        tree.litter = showLitter(tree);
        if (tree.litter) put(litter,parts.litter);
      }
      for (const item of cache.keys()) {
        if (cache.size <= limits[tier]*2) break;
        cache.delete(item);
      }
      previous = candidates.slice();
      for (const mesh of batches) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    stats: () => ({ near:previous.length, trees:inventory.length, detailCache:cache.size, limbs:twigs.count, sprays:tips.count }),
    dispose() {
      group.removeFromParent();
      cache.clear();
      for (const mesh of batches) {
        disposeInstancedMesh(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      group.clear();
    },
  };
}

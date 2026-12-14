import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute,
  Group, InstancedMesh, Matrix4, MeshLambertMaterial, Vector3, type Camera,
} from 'three';
import type { CommercialMapTree } from '../data/commercialTrees';
import { PARK_ACCESS_SPATIAL_PLAN } from '../data/parkAccessSpatialPlan';
import { parkingContainsPoint } from '../utils/parkingGeometry';
import { pilotRandom } from '../utils/vegetationPilot';
import { shoulderSpans, vergeHeight } from './approaches';
import { southEdge, walkEdge } from './avenue';
import { disposeInstancedMesh } from '../utils/instancedMeshDisposal';
import { ignore } from './region';

const { woodlandPath, woodlandMass } = PARK_ACCESS_SPATIAL_PLAN;
const polyline = woodlandPath.centerline;
const verge = PARK_ACCESS_SPATIAL_PLAN.benvenutoPavilionEdge.transitionBands;

// Read the three support levels of parkAccessEnvironment. The trail surface
// itself must stay clear. Do not project litter over a lot or into the road.
export function leafFloor(x:number,z:number) {
  const point:[number,number] = [x,z];
  if (!parkingContainsPoint(point,woodlandMass.polygon)
      || parkingContainsPoint(point,woodlandPath.surfacePolygon)) return;
  if (parkingContainsPoint(point,woodlandPath.clearancePolygon)) return .032;
  for (const band of verge) {
    if (parkingContainsPoint(point,band.polygon)) return band.surface === 'LIGHT_GRASS' ? .031 : undefined;
  }
  return .025;
}
const scale = 42;
const xmin = Math.floor(Math.min(...woodlandMass.polygon.map(p => p[0]))) - 2;
const zmin = Math.floor(Math.min(...woodlandMass.polygon.map(p => p[1]))) - 2;
const width = Math.ceil(Math.max(...woodlandMass.polygon.map(p => p[0]))) - xmin + 2;
const height = Math.ceil(Math.max(...woodlandMass.polygon.map(p => p[1]))) - zmin + 2;
export const woodlandBounds = [xmin, zmin, width, height] as const;

// Red follows the centre line. Green and blue track the current inventory,
// so that switching trees off also removes the darkening below the crowns.
export function woodlandMask(trees: readonly CommercialMapTree[]) {
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const c = canvas.getContext('2d')!;
  c.fillStyle = 'black';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.scale(scale, scale);
  c.translate(-xmin, -zmin);
  c.beginPath();
  for (const [x,z] of polyline) c.lineTo(x,z);
  c.lineCap = c.lineJoin = 'round';
  for (let step = 15; step >= 1; step--) {
    c.strokeStyle = `rgb(${(16 - step) * 17},0,0)`;
    c.lineWidth = .246 + step * .032;
    c.stroke();
  }
  c.globalCompositeOperation = 'lighter';
  for (const { position: [x,z], canopyRadius: r, area } of trees) {
    if (area !== 'PAVILIONS_1_14_GROVE' && area !== 'RUA_BRASIL_GROVE') continue;
    const fill = c.createRadialGradient(x,z,0,x,z,r);
    fill.addColorStop(0,'#00ffff');
    fill.addColorStop(.135,'#00b4dd');
    fill.addColorStop(.31,'#003498');
    fill.addColorStop(.62,'#000042');
    fill.addColorStop(1,'#000000');
    c.fillStyle = fill;
    c.fillRect(x-r,z-r,2*r,2*r);
  }
  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}

// Narrow stands of blades confined to the two surveyed grass margins and
// the graded A3 verge. Distant clumps shrink into the surface before culling.
export function nearGrass() {
  const group = new Group();
  group.raycast = ignore;
  const random = pilotRandom(25062028);
  group.name = 'Gramado • margens da pista e clareira';
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const end = { value: 4 };
  material.customProgramCacheKey = () => 'ultra-verges-v1';
  material.onBeforeCompile = shader => {
    shader.uniforms.endOfBlades = end;
    shader.vertexShader = 'attribute float bladeHeight; uniform float endOfBlades;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      float rangeToStem = distance(cameraPosition,instanceMatrix[3].xyz);
      transformed.y -= bladeHeight*smoothstep(endOfBlades*.44,endOfBlades,rangeToStem);`);
    // Shade both sides as a translucent tuft with sky fill. Flat lit backs
    // turn into black specks when viewed through a backlit stand.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
      #include <normal_fragment_begin>
      normal = normalize(normal*.27 + mat3(viewMatrix)*vec3(0.,1.,0.));`);
  };
  // One fan of eleven inclined blades, shared by every cell. Only the
  // per-tuft transform and linear tint are unique. Cell culling precedes draw.
  const geometry = new BufferGeometry();
  const vertices:number[] = [], colors:number[] = [], heights:number[] = [];
  for (let i=0;i<11;i++) {
    const az = i*2.39996, dx=Math.sin(az), dz=Math.cos(az);
    const w=.031+.054*random(), r=.16+.62*random();
    const h=.51+.57*random(), x=dx*r, z=dz*r;
    vertices.push(x-dz*w,0,z+dx*w, x+dz*w,0,z-dx*w, x+dx*.34,h,z+dz*.34);
    heights.push(0,0,h);
    for (const v of [.54,.75,1.64]) colors.push(v,v,v*.97);
  }
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setAttribute('bladeHeight',new Float32BufferAttribute(heights,1));
  geometry.computeVertexNormals();
  const groups = new Map<number,number[]>();
  const meshes:InstancedMesh[] = [];
  const tone = new Color(), p = new Vector3();
  function tuft(x:number, y:number, z:number, h:number) {
    const key = Math.floor(x/2.6)*512 + Math.floor(z/2.6);
    let group = groups.get(key);
    if (!group) groups.set(key,group=[]);
    const seed = random();
    tone.set(seed<.064?'#bda964':seed<.48?'#84994a':'#61783a');
    tone.multiplyScalar(.81+random()*.47);
    group.push(x,y-.001,z, h,.012+random()*.014,random()*6.283, tone.r,tone.g,tone.b);
  }
  for (let i = 1; i < polyline.length; i++) {
    const [x,z] = polyline[i-1];
    const dx = polyline[i][0]-x, dz = polyline[i][1]-z;
    const len = Math.hypot(dx,dz);
    for (let j = 0; j < Math.ceil(len*398); j++) {
      const f = random(), side = random() < .5 ? 1 : -1, margin = random()**1.8;
      const offset = (.242 + margin*.198)*side/len;
      const sx = x + dx*f + dz*offset, sz = z + dz*f - dx*offset;
      if (!parkingContainsPoint([sx,sz],woodlandPath.clearancePolygon)
        || parkingContainsPoint([sx,sz],woodlandPath.surfacePolygon)) continue;
      tuft(sx,.031,sz,.007+margin*.019+random()*.006);
    }
  }
  const curb = PARK_ACCESS_SPATIAL_PLAN.benvenutoPavilionEdge.parkingCurb;
  const [x,z] = curb[curb.length-1];
  for (let i=0; i<1800; i++) {
    const dx = random()*1.54;
    const dz = .195 + (1.001+dx*.05)*(1-random()**1.8);
    tuft(x+.021+dx,.025,z+dz,.006+random()*.011);
  }
  for(const [a,b] of shoulderSpans()) {
    if (b-a<.071) continue;
    for(let i=0;i<(b-a)*442;i++) {
      const x=a+.033+random()*(b-a-.066);
      const start=southEdge(x)+.037, width=walkEdge(x)-start;
      if (width<.085) continue;
      const f=.034/width+random()*(1.-.068/width);
      tuft(x,vergeHeight(f),start+width*f,.005+(.004+.008*f)*random());
    }
  }
  const transform = new Matrix4();
  for (const values of groups.values()) {
    const mesh = new InstancedMesh(geometry,material,values.length/9);
    mesh.receiveShadow=true;
    mesh.raycast=ignore;
    for (let i=0;i<values.length;i+=9) {
      p.set(values[i+4],values[i+3],values[i+4]);
      transform.makeRotationY(values[i+5]).scale(p).setPosition(values[i],values[i+1],values[i+2]);
      mesh.setMatrixAt(i/9,transform);
      mesh.setColorAt(i/9,tone.fromArray(values,i+6));
    }
    mesh.computeBoundingSphere();
    group.add(mesh);
    meshes.push(mesh);
  }
  groups.clear();
  return {
    group,
    update(camera: Camera, reduced: boolean) {
      end.value = reduced ? 1.56 : 3.56;
      p.copy(camera.position);
      for (const mesh of meshes) mesh.visible = mesh.boundingSphere!.distanceToPoint(p) < end.value;
    },
    dispose() {
      group.removeFromParent();
      meshes.forEach(mesh=>disposeInstancedMesh(mesh));
      geometry.dispose();
      group.clear();
      material.dispose();
    },
  };
}

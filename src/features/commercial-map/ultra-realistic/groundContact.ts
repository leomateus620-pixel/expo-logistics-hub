import {
  DataTexture, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, RGFormat,
  Vector3, type Scene,
} from 'three';
import type { CommercialMapTree } from '../data/commercialTrees';
import type { AdministrativeCenterEntranceLayout } from '../utils/administrativeCenterEntrance';
import type { ParkView } from './runtime';

// Orthographic ambient occlusion at the foot of the park's actual walls,
// posts and trees. No directional shadows, land cover or new geometry.
// R = permanent contact, G = vegetation. Toggling trees needs no rebake.
const span = 128;
const labels = new Set([
  'pavilion-finish:wall','pavilion-finish:brick','pavilion-finish:trim','pavilion-finish:dark',
  'park-access-architecture-opaque','park-access-architecture-metal','c1-wall',
  'restaurant-frontage:bench-canopies','brigada-military-wing:wall',
]);

export function groundContact(scene: Scene, view: ParkView) {
  const width = view.tier === 'LOW' || view.tier === 'MEDIUM' ? 1024 : 2048;
  const height = width*3/4;
  const density = width/span;
  const pixels = new Uint8Array(width*height*2);
  const texture = new DataTexture(pixels,width,height,RGFormat);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.name = 'Contato no solo do parque';
  const matrix = new Matrix4();
  let inventory: readonly CommercialMapTree[] | undefined;

  function surface(x: number, z: number, radius: number, value: (dx: number,dz: number) => number, channel: 0 | 1) {
    const cx = x*density+width*.5-.5, cz = z*density+height*.5-.5;
    const r = Math.ceil(radius*density);
    const right = Math.min(width-1,cx+r), bottom = Math.min(height-1,cz+r);
    const left = Math.max(0,Math.ceil(cx-r));
    for (let i = Math.max(0,Math.ceil(cz-r)); i <= bottom; i++) {
      const dz = (i-cz)/density;
      for (let j=left; j<=right; j++) {
        const entry = (i*width+j)*2+channel;
        const occlusion = value((j-cx)/density,dz);
        if (occlusion>pixels[entry]) pixels[entry]=occlusion;
      }
    }
  }

  function wall() {
    const m = matrix.elements;
    const tall = Math.abs(m[5]);
    if (tall<.095 || m[13]-tall*.5>.21 || m[13]+tall*.5<.095) return;
    const w = Math.hypot(m[0],m[2]), d = Math.hypot(m[8],m[10]);
    if (w<.005 || d<.005 || w>18 || d>18) return;
    const ux = m[0]/w, uz = m[2]/w;
    const edge = Math.min(.51,.08+tall*.46);
    const above = Math.max(0,m[13]-tall*.5-.11);
    const factor = Math.min(1,tall*2.9) * (1-above*7);
    surface(m[12],m[14],Math.hypot(w,d)*.5+edge,(x,z) => {
      const dx = Math.max(0,Math.abs(x*ux+z*uz)-w*.5);
      const dz = Math.max(0,Math.abs(z*ux-x*uz)-d*.5);
      const dd = dx*dx+dz*dz;
      if (dd>=edge*edge) return 0;
      const a = Math.sqrt(dd);
      const spread = 1-a/edge;
      return factor*(124*spread*spread+131*Math.max(0,1-a/.092));
    },0);
  }

  function update(trees: readonly CommercialMapTree[]) {
    if (trees===inventory) return;
    inventory=trees;
    pixels.fill(0);
    scene.traverse(node=>{
      if (node instanceof InstancedMesh && node.name==='restaurant-frontage:plant-beds') {
        node.updateWorldMatrix(true,false);
        for (let i=0;i<node.count;i++) {
          node.getMatrixAt(i,matrix);
          const m=matrix.premultiply(node.matrixWorld).elements;
          const a=Math.abs(m[0])*.5,b=Math.abs(m[10])*.5;
          surface(m[12],m[14],Math.max(a,b)+.11,(dx,dz)=>{
            const gap=Math.hypot(Math.max(0,Math.abs(dx)-a),Math.max(0,Math.abs(dz)-b));
            return 181*Math.max(0,1-gap/.103)**2;
          },0);
        }
      }
      if (node instanceof InstancedMesh && node.name==='postes-infraestrutura-eletrica') {
        node.updateWorldMatrix(true,false);
        for (let i=0;i<node.count;i++) {
          node.getMatrixAt(i,matrix);
          const m=matrix.premultiply(node.matrixWorld).elements;
          const radius=Math.hypot(m[0],m[2]);
          if (!radius || m[13]-.5*Math.abs(m[5])>.15) continue;
          const reach=radius+.16;
          // The green channel is masked by the trees / electrical layer.
          surface(m[12],m[14],reach,(x,z)=>{
            const edge=Math.max(0,Math.hypot(x,z)-radius);
            return 221*Math.max(0,1-edge/.154)**2;
          },1);
        }
      }
      if (!(node instanceof Mesh) || node.geometry.type!=='BoxGeometry') return;
      if (!labels.has(node.name) && node.material.name!=='landmark-wall'
        && node.material.name!=='administration-plinth' && node.parent?.name!=='amusement-park') return;
      node.updateWorldMatrix(true,false);
      if (node instanceof InstancedMesh) {
        for (let i=0;i<node.count;i++) {
          node.getMatrixAt(i,matrix);
          matrix.premultiply(node.matrixWorld);
          wall();
        }
      } else {
        matrix.copy(node.matrixWorld);
        wall();
      }
    });
    const entry = scene.getObjectByName('administrative-center-entrance:B11');
    const layout: AdministrativeCenterEntranceLayout | undefined = entry?.userData.entranceLayout;
    if (entry && layout) {
      entry.updateWorldMatrix(true,false);
      const world = (x:number,z:number) => new Vector3(x,0,z).applyMatrix4(entry.matrixWorld);
      const area = (start:number,end:number,z:number,half:number,reach:number,strength:number,channel:0|1) => {
        const p=world(start,z), q=world(end,z);
        const length = p.distanceTo(q);
        const center=p.clone().lerp(q,.5), axis=q.sub(p).normalize();
        surface(center.x,center.z,length*.5+half+reach,(dx,dz)=>{
          const d=Math.max(0,Math.abs(dx*axis.x+dz*axis.z)-length*.5);
          const v=Math.max(0,Math.abs(dx*axis.z-dz*axis.x)-half);
          return strength*Math.max(0,1-(d*d+v*v)/(reach*reach))**2;
        },channel);
      };
      const { canopy,tree } = layout;
      area(canopy.minX,canopy.maxX,(canopy.minZ+canopy.maxZ)*.5,.31,.28,75,0);
      for (const [x,z] of layout.posts) {
        const p=world(x,z);
        surface(p.x,p.z,.096,(dx,dz)=>208*Math.max(0,1-12*Math.hypot(dx,dz)),0);
      }
      for (const h of layout.hedgeRows) area(h.minX,h.maxX,(h.minZ+h.maxZ)*.5,.05,.121,208,1);
      const stem=world(tree.x,tree.z);
      surface(stem.x,stem.z,tree.crownRadius,(dx,dz)=> {
        const d=Math.hypot(dx,dz);
        return 142*Math.max(0,1-d/(tree.trunkRadius*4))+110*Math.max(0,1-d/tree.crownRadius);
      },1);
    }
    for (const tree of trees) {
      const [x,z] = tree.position;
      const trunk = tree.trunkRadius;
      const radius = tree.canopyRadius*1.13;
      surface(x,z,radius,(dx,dz)=>{
        const d = Math.sqrt(dx*dx+dz*dz);
        const flare = Math.max(0,1-Math.max(0,d-trunk*.58)/(trunk*2.1));
        const canopy = Math.max(0,1-d/radius);
        return 127*flare*flare+128*canopy;
      },1);
    }
    texture.needsUpdate=true;
  }
  update(view.trees);
  return { texture, bytes:Math.ceil(pixels.byteLength*4/3), update };
}

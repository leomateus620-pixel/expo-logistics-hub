import { Box3, BoxGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type Scene } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { OFFICIAL_EXTERIOR_ENTITIES } from '../data/officialExterior2026';
import { PAVILION_COURTYARD } from '../data/pavilionCourtyard';

// The surveyed hardscape stops at each footprint. The actual shell is
// recessed inside that footprint. Only fill this reveal, down to its footing.
// B1 and B6 already have dedicated landings and a ramp with their own grade.
export function pavementReturns(scene: Scene) {
  const surface = scene.getObjectByName('park-access-sidewalks') as Mesh | undefined;
  const top = PAVILION_COURTYARD.elevation;
  const bottom = PAVILION_COURTYARD.roadElevation-.022;
  const pieces: BoxGeometry[] = [];
  function slab(x: number, z: number, right: number, far: number, y=top) {
    if (right-x < .001 || far-z < .001) return;
    const b = new BoxGeometry(right-x,y-bottom,far-z);
    pieces.push(b.translate((right+x)*.5,(y+bottom)*.5,(far+z)*.5));
  }
  // The public surface is an open horizontal polygon. Return each outer
  // edge down to the existing road without covering the tree pits or moving
  // a single top vertex. polygon-clipping gives CCW exteriors in plan XZ.
  if (surface) for (const [ring] of PAVILION_COURTYARD.hardscape) {
    for (let i=1; i<ring.length; i++) {
      const [x,z]=ring[i-1], [u,v]=ring[i];
      const dx=u-x, dz=v-z, length=Math.hypot(dx,dz);
      if (length<.001) continue;
      const height=top-bottom-.00025;
      const skin=new BoxGeometry(length,height,.012);
      skin.rotateY(-Math.atan2(dz,dx));
      const inset=.0061/length;
      pieces.push(skin.translate((x+u)*.5-dz*inset,bottom+height*.5,(z+v)*.5+dx*inset));
    }
  }
  for (const id of ['B3','B4','B5']) {
    const ring = OFFICIAL_EXTERIOR_ENTITIES.find(e => e.publicIdentifier===id)?.geometry.coordinates[0];
    const parent = scene.getObjectByName('architecture-2026:'+id);
    const platform = parent?.getObjectByName('pavilion-finish:platform');
    if (!ring || !(platform instanceof InstancedMesh) || platform.count!==1) continue;
    const xs = ring.map(([x])=>x), zs = ring.map(([,z])=>z);
    const left = Math.min(...xs), right = Math.max(...xs), street = Math.min(...zs);
    const matrix = new Matrix4();
    platform.updateWorldMatrix(true,false);
    platform.getMatrixAt(0,matrix);
    platform.geometry.computeBoundingBox();
    const box = new Box3().copy(platform.geometry.boundingBox!).applyMatrix4(matrix.premultiply(platform.matrixWorld));
    const setback = box.min.z-street;
    if (setback<.001 || setback>.28 || box.min.x<left || box.max.x>right) continue;
    slab(left,street,right,box.min.z);
    // The P12 west return follows the concrete court down to Benvenuto.
    // P8 and P13 only meet that court across the mouth of the front bay.
    const far = id==='B3' ? box.max.z : Math.min(box.max.z,street+1);
    slab(left,box.min.z,box.min.x,far);
    slab(box.max.x,box.min.z,right,Math.min(far,street+1));
  }
  if (!pieces.length) return;
  const geo = mergeBufferGeometries(pieces,false)!;
  pieces.forEach(g=>g.dispose());
  geo.computeBoundingSphere();
  const original = surface?.material;
  const mat = original instanceof MeshStandardMaterial ? original.clone()
    : new MeshStandardMaterial({color:'#aaaa9e',roughness:.89});
  const mesh = new Mesh(geo,mat);
  mesh.name = 'Pátio • encontros de soleira';
  mesh.raycast = () => undefined;
  mesh.receiveShadow = true;
  return mesh;
}

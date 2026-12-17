import { BoxGeometry, Mesh, MeshStandardMaterial, type Scene } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { PAVILION_COURTYARD } from '../data/pavilionCourtyard';

// The architecture batches now own the threshold strips in every profile.
// Only the vertical edge of the public sidewalk is specific to Ultra.
export function pavementReturns(scene: Scene) {
  const surface = scene.getObjectByName('park-access-sidewalks') as Mesh | undefined;
  const top = PAVILION_COURTYARD.elevation;
  const bottom = PAVILION_COURTYARD.roadElevation-.022;
  const pieces: BoxGeometry[] = [];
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

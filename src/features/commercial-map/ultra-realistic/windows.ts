import {
  BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Vector3,
  type Object3D, type Scene,
} from 'three';
import { disposeInstancedMesh } from '../utils/instancedMeshDisposal';
import { ignore } from './region';

// These are finish pieces, never new openings. The local illustrator's
// actual pane owns centre, yaw, width, height and the near/far visibility.
export function windowTrim(scene: Scene) {
  const group = new Group();
  group.name = 'Esquadrias • vizinhança da avenida';
  const profile = new BoxGeometry();
  const coating = new MeshStandardMaterial({ roughness:.57, metalness:.19 });
  const matrix = new Matrix4(), world = new Matrix4(), axis = new Vector3();
  const batches: { source: InstancedMesh; frame: InstancedMesh }[] = [];
  let windows = 0;
  function add(source: InstancedMesh) {
    source.updateWorldMatrix(true,false);
    const frame = new InstancedMesh(profile,coating,source.count*6);
    frame.receiveShadow = true;
    frame.raycast = ignore;
    frame.count = 0;
    const trim = new Color(), sill = new Color('#b3aca0');
    for (let i=0; i<source.count; i++) {
      source.getMatrixAt(i,world);
      world.premultiply(source.matrixWorld);
      const x = axis.setFromMatrixColumn(world,0).length();
      const z = axis.setFromMatrixColumn(world,2).length();
      const h = axis.setFromMatrixColumn(world,1).length();
      const w = Math.max(x,z), d = Math.min(x,z);
      if (w<.08 || h<.08 || d<=0 || d>.023) continue;
      const across = x>z;
      function bar(u:number,v:number,wide:number,tall:number,deep:number,tone=trim) {
        const dx = across ? wide : deep, dz = across ? deep : wide;
        matrix.makeScale(dx/x,tall/h,dz/z);
        matrix.setPosition(across ? u/x : 0,v/h,across ? 0 : u/z);
        frame.setMatrixAt(frame.count,matrix.premultiply(world));
        frame.setColorAt(frame.count++,tone);
      }
      // Deterministic finish shared by all panes in the same short span
      // of wall. No use of a sales id, address or customer information.
      const tint = Math.sin(Math.floor(world.elements[12]/1.8)*39.11+Math.floor(world.elements[14]/1.8)*13.55);
      trim.set(tint>.45?'#c4c4b9':tint<-.51?'#50443a':'#374040');
      for (const s of [-1,1]) {
        bar(0,s*h*.5,w+.018,.009,d+.014);
        bar(s*w*.5,0,.009,h,d+.014);
      }
      bar(0,-h*.5-.008,w+.034,.007,d+.042,sill);
      if(w>.145) bar(0,0,.006,h-.005,d+.006);
      windows++;
    }
    frame.computeBoundingSphere();
    group.add(frame);
    batches.push({source,frame});
  }
  scene.getObjectByName('lateral-residential-district')?.traverse(node=>{
    if (node instanceof InstancedMesh && node.material.name==='district-glass') add(node);
  });
  return {
    group, windows,
    update(rain:number) {
      coating.roughness = .57-rain*.21;
      for (const {source,frame} of batches) {
        let node:Object3D|null = source;
        while (node && node !== scene && node.visible) node=node.parent;
        frame.visible = node===scene;
      }
    },
    dispose() {
      for (const {frame} of batches) disposeInstancedMesh(frame);
      profile.dispose();
      coating.dispose();
      group.clear();
    },
  };
}

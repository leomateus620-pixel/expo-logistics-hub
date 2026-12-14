import {
  BufferAttribute, BufferGeometry, Color, InstancedBufferGeometry, InstancedMesh, Light, Mesh, NoToneMapping, Scene, type Object3D, type WebGLRenderTarget,
} from 'three';
import { transferFence } from './textures';
import type { Request } from './runtime';

// Never upload or write through an inactive common geometry. Each ordinary
// vertex attribute needs just three elements to exercise its actual format.
function triangle(source:BufferGeometry) {
  const result = new BufferGeometry();
  for (const [name,attribute] of Object.entries(source.attributes)) {
    const {itemSize,normalized} = attribute;
    result.setAttribute(name,new BufferAttribute(attribute.array.slice(0,itemSize*3),itemSize,normalized));
  }
  return result;
}

/**
 * On Metal a linked GLSL program can still spend hundreds of ms waiting for
 * its first native pipeline. Prime one triangle per distinct material program
 * on the HDR path while the park and the download stay live. Never submit the
 * map itself, its shadows, effects or the drawing buffer here.
 */
export async function primeHdr(req:Request, meshes:Object3D[], target:WebGLRenderTarget, nextFrame:()=>Promise<void>, depthStage?:Scene) {
  const { gl } = req.get();
  const scene = depthStage ?? req.get().scene;
  const stage = new Scene();
  stage.matrixWorldAutoUpdate = false;
  stage.fog = scene.fog;
  stage.environment = scene.environment;
  const variants = new Map<unknown,Mesh>();
  for (const mesh of meshes) {
    if (!(mesh instanceof Mesh) || Array.isArray(mesh.material)) continue;
    const {currentProgram} = gl.properties.get(mesh.material) as {currentProgram?:object};
    if (currentProgram) variants.set(currentProgram,mesh);
  }
  const queue = [...variants.values()];
  function draw(batch: Mesh[]) {
    const previous = gl.getRenderTarget(), face = gl.getActiveCubeFace(), level = gl.getActiveMipmapLevel();
    const tone = gl.toneMapping, {autoUpdate,needsUpdate} = gl.shadowMap;
    const scratch: BufferGeometry[] = [];
    const restore = new Map<BufferGeometry,{start:number;count:number}>();
    try {
      gl.setRenderTarget(target);
      gl.toneMapping = NoToneMapping;
      gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
      scene.traverseVisible(obj => { if (obj instanceof Light) stage.children.push(obj); });
      for (const source of batch) {
        const { material } = source;
        // Regional attributes are interleaved per block, already exclusively
        // owned and disposed by this activation. Match the exact layout.
        let geometry = source.geometry;
        if (geometry instanceof InstancedBufferGeometry || 'isInterleavedBufferAttribute' in geometry.attributes.position) {
          if (!restore.has(geometry)) restore.set(geometry,{ ...geometry.drawRange });
          geometry.setDrawRange(0,3);
        } else {
          geometry = triangle(geometry);
          scratch.push(geometry);
        }
        const mesh = source instanceof InstancedMesh ? new InstancedMesh(geometry,material,1) : new Mesh(geometry,material);
        if (mesh instanceof InstancedMesh && source instanceof InstancedMesh && source.instanceColor) {
          mesh.setColorAt(0,new Color());
        }
        mesh.frustumCulled = false;
        mesh.receiveShadow = source.receiveShadow;
        stage.children.push(mesh);
      }
      gl.render(stage,req.get().camera);
    } finally {
      gl.shadowMap.autoUpdate = autoUpdate;
      gl.shadowMap.needsUpdate = needsUpdate;
      gl.toneMapping = tone;
      gl.setRenderTarget(previous,face,level);
      restore.forEach(({start,count},geometry) => geometry.setDrawRange(start,count));
      stage.children.forEach(m => { if (m instanceof InstancedMesh) m.dispose(); });
      scratch.forEach(g=>g.dispose());
      stage.children.length = 0;
    }
  }
  await nextFrame();
  // A second one-pixel draw is cheap when the driver already knows both
  // layouts. Under sustained back pressure never queue another batch.
  const size = req.view().tier === 'HIGH' || req.view().tier === 'ULTRA' ? 2 : 1;
  for (let i=0; i<queue.length; i+=size) {
    draw(queue.slice(i,i+size));
    const fence = transferFence(gl);
    try {
      do { await nextFrame(); } while (!fence.ready());
    } finally {
      fence.dispose();
    }
  }
}

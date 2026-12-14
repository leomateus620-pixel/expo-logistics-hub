import { primeHdr } from './pipeline';
import { ACESFilmicToneMapping, Group, HalfFloatType, NoToneMapping, WebGLRenderTarget, type Object3D, type Scene } from 'three';
import { compileCommercialMapPrograms } from '../utils/sceneShaderWarmup';
import { readLatestCommercialMapRenderHealth } from '../utils/renderingHealth';
import type { Request } from './runtime';

// Three r170 keys programs on output colour space AND tone mapping. Compiling
// against the default framebuffer alone misses the composer's linear shaders.
// Inspect the actual last presented path including a fallback on this device.
// One offscreen pixel, matching the post stack, has its own lifetime.
export async function preparePrograms(req: Request, stages: Object3D[], nextFrame: () => Promise<void>, depthStage?: Scene) {
  const { get, signal } = req;
  const { gl, scene } = get();
  const context = gl.getContext();
  const linear = new WebGLRenderTarget(1, 1, { type:HalfFloatType });
  const batch = new Group();
  const path = () => Boolean(depthStage) || readLatestCommercialMapRenderHealth(gl.domElement)?.path === 'post';
  function submit(post: boolean) {
    const previous = gl.getRenderTarget(), face = gl.getActiveCubeFace(), level = gl.getActiveMipmapLevel();
    const tone = gl.toneMapping;
    try {
      gl.setRenderTarget(post ? linear : null);
      gl.toneMapping = post ? NoToneMapping : ACESFilmicToneMapping;
      return compileCommercialMapPrograms(gl,batch,get().camera,depthStage ?? scene,signal,undefined,program => {
        if (!context.getProgramParameter(program,context.LINK_STATUS)) {
          throw new Error(context.getProgramInfoLog(program) || 'Programa incompatível');
        }
      });
    } finally {
      // Submission is synchronous, linking is asynchronous. Restore the
      // renderer before yielding to any gesture, light update or cancellation.
      gl.toneMapping = tone;
      gl.setRenderTarget(previous,face,level);
    }
  }
  try {
    const objects: Object3D[] = [];
    const unique = new Set<unknown>();
    for (const stage of stages) stage.traverse(node => {
      // Regional tiles with the same shader share identical vertex layouts.
      // The local stage already separates its instanced/colour variants.
      if (!('material' in node) || unique.has(node.material)) return;
      objects.push(node);
      unique.add(node.material);
    });
    // Submit short slices while the last common frame is still usable.
    // A tier change during preparation may require the other output variant.
    const prepared = new Set<boolean>();
    while (!prepared.has(path())) {
      const post = path();
      const pending: Promise<void>[] = [];
      for (let i=0; i<objects.length; i+=32) {
        await nextFrame();
        batch.children = objects.slice(i,i+32);
        const linked = submit(post);
        // Collect every rejection, including abort during a later frame.
        linked.catch(() => undefined);
        pending.push(linked);
      }
      await Promise.all(pending);
      if (post) await primeHdr(req,objects,linear,nextFrame,depthStage);
      prepared.add(post);
    }
    return () => prepared.has(path());
  } finally {
    batch.children = [];
    linear.dispose();
  }
}

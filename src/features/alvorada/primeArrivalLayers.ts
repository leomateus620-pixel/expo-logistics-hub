import {
  Vector4,
  type Camera,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";

/**
 * compileAsync links programs, but drivers can defer pipeline creation and
 * texture uploads until the first draw. Submit the hidden rocket, cloud
 * corridor and dawn once, behind the preparation screen. Scissoring on the
 * real framebuffer retains its format, sample count and output color space.
 */
export function primeArrivalLayers(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
) {
  const active: Object3D[] = [];
  const hidden: Object3D[] = [];
  const culled: Object3D[] = [];
  scene.traverseVisible((object) => {
    // Exclude active draws, especially the globe and its presentation callback.
    if ("material" in object) active.push(object);
  });
  scene.traverse((object) => {
    if (!object.visible) hidden.push(object);
    if (object.frustumCulled) culled.push(object);
  });
  if (hidden.length === 0) return;

  const scissor = gl.getScissor(new Vector4());
  const test = gl.getScissorTest();
  try {
    for (const object of hidden) object.visible = true;
    for (const object of active) object.visible = false;
    for (const object of culled) object.frustumCulled = false;
    gl.setScissor(0, 0, 1, 1);
    gl.setScissorTest(true);
    gl.render(scene, camera);
  } finally {
    for (const object of hidden) object.visible = false;
    for (const object of active) object.visible = true;
    for (const object of culled) object.frustumCulled = true;
    gl.setScissor(scissor);
    gl.setScissorTest(test);
  }
}

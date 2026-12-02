import { Matrix4, type Material, type SpriteMaterial } from 'three';

export const lotSurfaceDepthBias = {
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -2,
} as const;

/** Keep upright artwork at the depth of its supporting cadastral plane.
 * A normal billboard has constant eye depth: on an inclined view the ground
 * then occludes exactly its lower half. Other buildings still occlude this ink. */
export function applyGroundMarkerDepth(material: Material, sprite = false) {
  const inverse = new Matrix4();
  const compile = material.onBeforeCompile, render = material.onBeforeRender;
  const key = material.customProgramCacheKey.bind(material)();
  material.onBeforeRender = function(renderer, scene, camera, ...rest) {
    render.call(this, renderer, scene, camera, ...rest);
    inverse.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  };
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.groundMarkerInverse = { value: inverse };
    const slot = sprite ? 'gl_Position = projectionMatrix * mvPosition;' : '#include <project_vertex>';
    const anchor = sprite ? 'modelMatrix[3]' : 'modelMatrix * instanceMatrix[3]';
    const offset = sprite ? '' : `
      float markScale = length((modelMatrix * instanceMatrix)[0].xyz);
      gl_Position.xy = markCenter.xy + markScale * vec2(position.x * projectionMatrix[0][0], -position.z * projectionMatrix[1][1]);
      gl_Position.w = markCenter.w;
      // Preserve the relief layering of the original check and lock.
      worldAnchor.y += position.y * markScale;
    `;
    shader.vertexShader = 'uniform mat4 groundMarkerInverse;\n' + shader.vertexShader.replace(slot, slot + `
      vec4 worldAnchor = ${anchor};
      vec4 markCenter = projectionMatrix * viewMatrix * worldAnchor;
      ${offset}
      float y = worldAnchor.y;
      vec4 plane = vec4(0., 1., 0., -y) * groundMarkerInverse;
      if (abs(plane.z) > 1.e-7) {
        gl_Position.z = -(dot(plane.xy, gl_Position.xy) + plane.w * gl_Position.w) / plane.z;
      }
    `);
  };
  material.customProgramCacheKey = () => key + ':upright-ground-' + (sprite ? 'sprite' : 'mesh');
  material.needsUpdate = true;
}

export const groundSprite = (material: SpriteMaterial) => {
  // Match the slope bias of the lot below the ink. Two depth units resolve
  // equality at distant zooms while closer buildings still occlude the sprite.
  material.setValues({ ...lotSurfaceDepthBias, polygonOffsetUnits: lotSurfaceDepthBias.polygonOffsetUnits - 2 });
  applyGroundMarkerDepth(material, true);
  return material;
};

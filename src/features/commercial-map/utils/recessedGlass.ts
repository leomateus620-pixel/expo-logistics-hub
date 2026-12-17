import type * as THREE from "three";

export const REVEAL_PROGRAM_SUFFIX = "|glass-reveal-r170-v2";

/** Recessed glass uses the same filtered environment as the roof. The reveal
 * occludes indirect light only, so removing the shell or the sun leaves no
 * baked shadow. The unit boxes use each pane’s actual width and height. */
export function installRecessedGlass(glass: THREE.MeshStandardMaterial) {
  if (glass.userData.architecturalReveal) return;
  glass.userData.architecturalReveal = true;
  const upstream = glass.onBeforeCompile;
  const key = glass.customProgramCacheKey();
  glass.onBeforeCompile = function (shader, renderer) {
    upstream.call(this, shader, renderer);
    shader.vertexShader =
      "varying vec4 vPaneDistance;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        `
      #include <uv_vertex>
      vPaneDistance = vec4(0.0);
      #ifdef USE_INSTANCING
        float width = abs(normal.x) > .5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
        vPaneDistance = vec4(uv, vec2(width, length(instanceMatrix[1].xyz)));
      #endif`,
      );
    shader.fragmentShader =
      "varying vec4 vPaneDistance;\n" +
      shader.fragmentShader.replace(
        "#include <aomap_fragment>",
        `
      #include <aomap_fragment>
      // In r170 only the vertex stage receives USE_INSTANCING. A zero
      // width leaves ordinary (non-instanced) glass untouched.
      if (vPaneDistance.z > 0.0) {
        vec2 edge = (.5 - abs(vPaneDistance.xy - .5)) * vPaneDistance.zw;
        float shade = smoothstep(.0, .03, min(edge.x, edge.y));
        reflectedLight.indirectDiffuse *= mix(.52, .90, shade);
        reflectedLight.indirectSpecular *= mix(.84, 1.65, shade);
      }`,
      );
  };
  glass.customProgramCacheKey = () => key + REVEAL_PROGRAM_SUFFIX;
  glass.needsUpdate = true;
}

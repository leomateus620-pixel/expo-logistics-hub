import { Matrix4, type MeshStandardMaterial } from "three";
import type { CommercialRainRuntime } from "../../../utils/rainRuntime";

// In B12's own metres. Both LODs use the same projecting awning and recessed
// doorway. Only the surfaces inside those two volumes receive the warm light.
// In particular, the sign, glass, visitors and commercial artwork are excluded.
const receivers = new Set([
  "sideWall",
  "soffit",
  "warmInterior",
  "concrete",
  "frame",
]);
const entranceLight = /* glsl */ `
  if (b12Evening > 0.) {
    vec3 worldPoint = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 localPoint = (b12WorldToEntrance * vec4(worldPoint, 1.)).xyz;
    vec3 porch = (localPoint - vec3(-3.49, 2.08, 6.85)) * vec3(1.29, .92, 1.76);
    vec3 lobby = (localPoint - vec3(.0, 1.95, 2.1)) * vec3(.48, .69, .61);
    float energy = 3.5 * exp(-dot(porch, porch)) + .63 * exp(-dot(lobby, lobby));
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .48, .107) * energy * b12Evening;
  }
`;

export function createEntranceLight(atmosphere: CommercialRainRuntime) {
  const transform = new Matrix4();
  const inverse = { value: new Matrix4() };
  return {
    place(world: Matrix4) {
      if (transform.equals(world)) return;
      inverse.value.copy(transform.copy(world)).invert();
    },
    apply(surface: string, material: MeshStandardMaterial) {
      if (!receivers.has(surface)) return;
      const upstream = material.onBeforeCompile;
      const previous = material.customProgramCacheKey();
      material.customProgramCacheKey = () => previous + "|b12-entrance-v1";
      material.onBeforeCompile = (shader, renderer) => {
        upstream.call(material, shader, renderer);
        shader.uniforms.b12WorldToEntrance = inverse;
        shader.uniforms.b12Evening = atmosphere.dusk;
        shader.fragmentShader =
          "uniform mat4 b12WorldToEntrance;\nuniform float b12Evening;\n" +
          shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\n" + entranceLight,
          );
      };
    },
  };
}

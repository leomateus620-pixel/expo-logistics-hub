import type { MeshStandardMaterial } from "three";
import type { CommercialRainRuntime } from "../../utils/rainRuntime";
import { sunsetAxis } from "./duskSky";

// A rough, broad reflection of the mauve sky and a grazing copper edge.
// Use the perturbed sheet normal after filtering the individual corrugations.
export const duskRoof = /* glsl */ `
  vec3 duskReflection(vec3 viewNormal, vec3 toEye) {
    vec3 ray = reflect(-normalize(toEye),viewNormal) * mat3(viewMatrix);
    float grazing = pow(max(0.,1. - abs(dot(normalize(toEye),viewNormal))), 2.);
    float glow = pow(max(0.,dot(ray.xz,${sunsetAxis})), 5.);
    vec3 air = mix(vec3(.044,.029,.052),vec3(.152,.069,.069),glow);
    return air * (.22 + grazing * .98) * smoothstep(-.52,.30,ray.y);
  }
`;

// The common profile keeps the original metric zinc map. Ultra replaces its
// normal generator with its own filtered ribs and calls the same reflection.
export function installCanopyLight(
  material: MeshStandardMaterial,
  atmosphere: CommercialRainRuntime,
) {
  const upstream = material.onBeforeCompile;
  const previous = material.customProgramCacheKey();
  material.customProgramCacheKey = () => previous + "|canopy-dusk-v1";
  material.onBeforeCompile = (shader, renderer) => {
    upstream.call(material, shader, renderer);
    shader.uniforms.canopyDusk = atmosphere.dusk;
    shader.fragmentShader =
      "uniform float canopyDusk;\n" +
      duskRoof +
      shader.fragmentShader.replace(
        "#include <lights_physical_fragment>",
        `
        if (canopyDusk > 0.) {
          float ribs = 1.;
          #ifdef USE_BUMPMAP
            float ridge = vBumpMapUv.x * 40.;
            ribs += sin(6.2831853*ridge) * .34 * (1.-smoothstep(.13,.46,fwidth(ridge)));
          #endif
          totalEmissiveRadiance += canopyDusk * duskReflection(normal,vViewPosition) * ribs;
        }
        #include <lights_physical_fragment>`,
      );
  };
}

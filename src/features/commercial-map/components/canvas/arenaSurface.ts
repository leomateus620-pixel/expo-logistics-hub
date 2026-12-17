import type { MeshStandardMaterial } from "three";
import { EXPORURAL_MAP_UNITS_PER_METER } from "../../data/exporuralReference2026";
import { applyParkSurfaceDetail } from "./parkSurfaceMaterial";

// Estimated modules. Use a single program for the folded sheet, the flush
// fascia panels, the scored terrace and its continuous tactile guide.
// No alpha overlays or secondary decal geometry at the slab boundaries.
const profiles = {
  terrace: [1.5, 1.5, 0.29, 0],
  fascia: [1.2, 1.2, 0.22, 0],
  sheet: [0.16, 0.16, 0, 0.102],
  tactile: [0.06, 0.06, 0, 0.21],
} as const;

export function arenaSurface(
  material: MeshStandardMaterial,
  kind: keyof typeof profiles,
  reduced: boolean,
) {
  if (reduced) return material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.arenaProfile = { value: profiles[kind] };
    const varying = "varying vec2 arenaMetres;\n";
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      {
        vec4 point = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          point = instanceMatrix * point;
        #endif
        // Instances are in one world frame. The two roof planes slope
        // across X, with corrugations running down the slope at constant Z.
        vec3 p = (modelMatrix * point).xyz / ${EXPORURAL_MAP_UNITS_PER_METER};
        arenaMetres = abs(normal.y) > .5 ? p.xz : vec2(abs(normal.x) > .5 ? p.z : p.x, p.y);
      }
      #include <project_vertex>
    `,
      );
    shader.fragmentShader =
      varying +
      "uniform vec4 arenaProfile;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      {
        vec2 cell = arenaMetres / arenaProfile.xy;
        vec2 w = fwidth(cell);
        vec2 fade = 1. - smoothstep(vec2(.15), vec2(.56), w);
        vec2 edge = abs(fract(cell + .5) - .5);
        vec2 joint = (1. - smoothstep(vec2(.001), vec2(.006) + w, edge)) * fade;
        // Conserve coverage as joints shrink below a pixel.
        joint *= min(vec2(1.), vec2(.009) / max(w, vec2(.0001)));
        float seam = max(joint.x, joint.y);
        float ribs = arenaProfile.x < .1 ? cos(cell.x*6.2831853)*fade.x : cos(cell.y*6.2831853)*fade.y;
        diffuseColor.rgb *= 1. - arenaProfile.z * seam + arenaProfile.w * ribs;
      }
    `,
      );
  };
  material.customProgramCacheKey = () => "arena-built-surface-1";
  return applyParkSurfaceDetail(
    material,
    kind === "terrace" || kind === "tactile" ? "concrete" : "roof",
  );
}

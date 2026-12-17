import * as THREE from "three";
import { LATERAL_DISTRICT_METERS_TO_WORLD as M } from "../data/lateralResidentialDistrict";
import type {
  ResidentialInstance,
  ResidentialSurface,
} from "./lateralResidentialGeometry";

// The masonry batch carries these three finishes at both display distances.
// One byte per instance keeps the choice independent of paint and dimensions.
// A cell owns its small box so its attribute cannot leak into the next street.
export function createResidentialElevationGeometry(
  instances: readonly ResidentialInstance[],
) {
  const tags = Uint8Array.from(instances, ({ id }) =>
    id.endsWith("-entry-door") ? 1 : id.endsWith("-garage-shutter") ? 2 : 0,
  );
  const box = new THREE.BoxGeometry();
  box.setAttribute("entrance", new THREE.InstancedBufferAttribute(tags, 1));
  return box;
}

type Shader = Parameters<THREE.MeshStandardMaterial["onBeforeCompile"]>[0];

// Local metres follow the actual return of the wall, including along X.
// A wooden leaf has framed boards. Each half of a steel gate is made up of
// vertical folded slats between the existing horizontal rails.
export function installWallFinish(material: THREE.MeshStandardMaterial) {
  material.customProgramCacheKey = () => "district-elevation-v2";
  material.onBeforeCompile = (shader) => {
    const varyings = "varying vec4 wallFace; varying vec2 leafSize;\n";
    shader.vertexShader =
      "attribute float entrance;\n" +
      varyings +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        `
      #include <uv_vertex>
      {
        vec3 sizeM = vec3(1.);
        #ifdef USE_INSTANCING
          sizeM = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz),
                       length(instanceMatrix[2].xyz)) / ${M};
        #endif
        vec3 p = (position + .5) * sizeM;
        bool onX = abs(normal.x) > .5;
        wallFace = vec4(onX ? p.z : p.x, p.y, sizeM.y-p.y, 1.-abs(normal.y));
        leafSize = vec2(onX ? sizeM.z : sizeM.x, entrance);
      }
    `,
      );
    shader.fragmentShader =
      varyings +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      {
        vec2 pixelM = fwidth(wallFace.xy);
        float foot = 1.-smoothstep(.01,.45,wallFace.y);
        if (leafSize.y > .5 && leafSize.x > .5 && wallFace.w > .5) {
          float steel = step(1.5,leafSize.y);
          float width = leafSize.x;
          float edge = min(wallFace.x,width-wallFace.x);
          float ends = min(wallFace.y,wallFace.z);
          float rebate = min(edge-.084,ends-.122);
          float aa = max(pixelM.x,pixelM.y);
          float field = smoothstep(-aa-.002,aa+.002,rebate);
          float rim = 1.-smoothstep(.002,.014+aa,abs(rebate));
          float pitch = mix(.306,.087,steel);
          float board = mix(wallFace.y-.122,wallFace.x,steel)/pitch;
          float footprint = mix(pixelM.y,pixelM.x,steel)/pitch;
          float phase = fract(board+.5)-.5;
          float seam = 1.-smoothstep(.003/pitch,.009/pitch+footprint,abs(phase));
          float bevel = smoothstep(.018,.068,abs(phase))*(1.-smoothstep(.068,.135,abs(phase)));
          float visible = 1.-smoothstep(.12,.6,footprint);
          float shade = fract(floor(board)*.754877666)-.5;
          float relief = .105*shade + .15*bevel - .46*seam;
          float reflectance = 1. + visible*relief*mix(field,1.,steel);
          reflectance *= 1.+.115*field-.42*rim*(1.-smoothstep(.011,.075,aa));
          diffuseColor.rgb *= reflectance*(1.-.24*foot);
        } else {
          vec2 grid = wallFace.xy * 36.;
          float fade = 1.-smoothstep(.28,1.,36.*max(pixelM.x,pixelM.y));
          vec3 h = fract(floor(grid.xyx)*.1031);
          h += dot(h,h.yzx+33.33);
          float grit = fract((h.x+h.y)*h.z)-.5;
          float soffit = 1.-smoothstep(0.,.34,wallFace.z);
          float fullHeight = smoothstep(.75,1.25,wallFace.y+wallFace.z);
          diffuseColor.rgb *= 1.+wallFace.w*(.115*fade*grit - fullHeight*(.31*foot+.16*soffit));
        }
      }
    `,
      );
  };
}

// Signed cross-track distance, travel along the paving, full width, in metres.
// The district bends along the avenue. Give both sides the same number of
// courses, even when the two transformed edges are not exactly parallel.
export function setPavingCoordinates(
  geometry: THREE.BufferGeometry,
  surface: ResidentialSurface,
) {
  const position = geometry.attributes.position;
  const metres = new THREE.BufferAttribute(
    new Float32Array(position.count * 3),
    3,
  );
  geometry.setAttribute("districtPath", metres);
  if (!surface.travel) return;

  const corners = surface.polygon;
  const across = surface.travel === "depth" ? 1 : 3;
  const along = 4 - across;
  const span = (a: number, b: number) =>
    Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]) /
    M;
  const width = 0.5 * (span(0, across) + span(along, 2));
  const length = 0.5 * (span(0, along) + span(across, 2));
  // ShapeGeometry can reverse the four corners during triangulation.
  for (let i = 0; i < position.count; ++i) {
    const x = position.getX(i),
      z = position.getZ(i);
    const index = corners.findIndex(
      ([u, v]) => Math.fround(u) === x && Math.fround(v) === z,
    );
    if (index < 0) continue;
    metres.setXYZ(
      i,
      (index === 2 || index === across ? 0.5 : -0.5) * width,
      index === 2 || index === along ? length : 0,
      width,
    );
  }
}

// Apply the same joints to the base material and to the Ultra replacement.
// Exactly one ground surface. Nothing drawn above the lawn or under the gate.
export const PAVING_PROGRAM_KEY = "residential-paths-v1";
export function applyPavingFinish(shader: Shader) {
  const varying = "varying vec3 vPathM;\n";
  shader.vertexShader =
    "attribute vec3 districtPath;\n" +
    varying +
    shader.vertexShader.replace(
      "#include <uv_vertex>",
      `
      #include <uv_vertex>
      vPathM = districtPath;
    `,
    );
  shader.fragmentShader =
    varying +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
    #include <color_fragment>
    {
      vec2 pixelM = fwidth(vPathM.xy);
      if (vPathM.z > .0) {
        float vehicle = step(2.28,vPathM.z);
        float edge = vPathM.z*.5-abs(vPathM.x);
        float stride = mix(.85,1.48,vehicle);
        float end = abs(fract(vPathM.y/stride+.5)-.5)*stride;
        float crossJoint = (1.-smoothstep(.003,.012+pixelM.y,end))*(1.-smoothstep(.018,.16,pixelM.y));
        float longJoint = (1.-smoothstep(.003,.011+pixelM.x,abs(vPathM.x)))*(1.-smoothstep(.018,.16,pixelM.x));
        float wheels = 1.-smoothstep(.043,.24+pixelM.x,abs(abs(vPathM.x)-.74));
        float border = 1.-smoothstep(.0,.115+pixelM.x,edge);
        float shade = fract(floor(vPathM.y/stride)*.618034)-.5;
        float joints = max(crossJoint,vehicle*longJoint);
        diffuseColor.rgb *= 1. + .055*shade*(1.-smoothstep(.10,.5,pixelM.y))
          - .42*joints - (.22*border+.14*vehicle*wheels)*(1.-smoothstep(.06,.33,pixelM.x));
      }
    }
  `,
    );
}

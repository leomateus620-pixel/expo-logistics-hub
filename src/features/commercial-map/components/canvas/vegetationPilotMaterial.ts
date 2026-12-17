import * as THREE from "three";
import { pilotRandom } from "../../utils/vegetationPilot";

/** One 256-square atlas, sixteen small leaves, baked vein/edge relief. Generated once per layer. */
export function createPilotLeafAtlas() {
  const size = 256,
    data = new Uint8Array(size * size * 4),
    random = pilotRandom(933);
  const leaves = Array.from({ length: 16 }, (_, i) => {
    const row = Math.floor(i / 2),
      side = i % 2 === 0 ? -1 : 1;
    return {
      x: 0.5 + side * (0.16 + random() * 0.07),
      y: 0.1 + row * 0.106 + (random() - 0.5) * 0.026,
      a: side * (0.45 + random() * 0.35),
      length: 0.125 + random() * 0.035,
      width: 0.075 + random() * 0.018,
      tone: 0.8 + random() * 0.18,
    };
  });
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        o = (y * size + x) * 4;
      let alpha = 0,
        shade = 0.85;
      for (const l of leaves) {
        const dx = u - l.x,
          dy = v - l.y,
          c = Math.cos(l.a),
          s = Math.sin(l.a);
        const along = (dx * c + dy * s) / l.length,
          across = (-dx * s + dy * c) / l.width;
        const contour = Math.pow(Math.abs(along), 1.5) + across * across;
        if (contour < 1) {
          alpha = THREE.MathUtils.clamp((1 - contour) * 18, 0, 1);
          const vein = Math.exp(-Math.abs(across) * 44);
          const lateral =
            Math.pow(
              Math.max(0, Math.cos(along * 48 + Math.abs(across) * 16)),
              14,
            ) * 0.055;
          shade =
            l.tone *
            (0.76 +
              0.21 * (1 - across * 0.5) -
              0.12 * contour +
              vein * 0.11 -
              lateral);
          break;
        }
      }
      if (
        Math.abs(u - (0.5 + Math.sin(v * 4) * 0.016)) < 0.006 &&
        v > 0.04 &&
        v < 0.95
      ) {
        alpha = 1;
        shade = 0.62;
      }
      // Green edge dilation into transparent texels avoids black mip halos.
      data[o] = Math.round(245 * shade);
      data[o + 1] = Math.round(255 * shade);
      data[o + 2] = Math.round(212 * shade);
      data[o + 3] = Math.round(alpha * 255);
    }
  const t = new THREE.DataTexture(data, size, size);
  t.colorSpace = THREE.SRGBColorSpace;
  // Preserve cutout coverage in the mip chain, including the last texel. Otherwise
  // averaged alpha drops below the clip threshold and entire distant crowns vanish.
  const coverage =
    Array.from({ length: size * size }, (_, i) => data[i * 4 + 3]).filter(
      (a) => a >= 82,
    ).length /
    (size * size);
  const mipmaps = [{ data, width: size, height: size }];
  let previous = data,
    width = size;
  while (width > 1) {
    const nextWidth = width / 2,
      next = new Uint8Array(nextWidth * nextWidth * 4);
    for (let y = 0; y < nextWidth; y++)
      for (let x = 0; x < nextWidth; x++)
        for (let c = 0; c < 4; c++) {
          next[(y * nextWidth + x) * 4 + c] =
            (previous[(y * 2 * width + x * 2) * 4 + c] +
              previous[(y * 2 * width + x * 2 + 1) * 4 + c] +
              previous[((y * 2 + 1) * width + x * 2) * 4 + c] +
              previous[((y * 2 + 1) * width + x * 2 + 1) * 4 + c]) /
            4;
        }
    const alphas = Array.from(
      { length: nextWidth * nextWidth },
      (_, i) => next[i * 4 + 3],
    ).sort((a, b) => b - a);
    const cutoff = alphas[Math.max(0, Math.ceil(alphas.length * coverage) - 1)];
    const scale = 90 / Math.max(1, cutoff);
    for (let i = 3; i < next.length; i += 4)
      next[i] = Math.min(255, next[i] * scale);
    mipmaps.push({ data: next, width: nextWidth, height: nextWidth });
    previous = next;
    width = nextWidth;
  }
  t.mipmaps = mipmaps;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.name = "pilot-sixteen-leaf-twig-atlas";
  return t;
}

/** Private material hooks; never mutate a shared terrain/foliage material or ShaderChunk. */
export function createPilotFoliageMaterial(
  detail = false,
  grass = false,
  atlas: THREE.Texture | null = null,
) {
  const material = new THREE.MeshStandardMaterial({
    name: grass
      ? "pilot-grass"
      : detail
        ? "pilot-leaf-detail"
        : "pilot-leaf-core",
    vertexColors: true,
    roughness: grass ? 0.91 : 0.72,
    metalness: 0,
    side: THREE.DoubleSide,
    map: atlas,
    alphaTest: atlas ? 0.32 : 0,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
      varying vec3 vPilotViewNormal;
      ${detail ? "attribute vec3 pilotLeafCenter;" : ""}`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <defaultnormal_vertex>",
      `#include <defaultnormal_vertex>
      vPilotViewNormal = normalize(transformedNormal);`,
    );
    if (detail || grass)
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      vec4 pilotCenter = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.);
      float pilotFade = 1. - smoothstep(${grass ? "10., 28." : "14., 38."},distance(cameraPosition,pilotCenter.xyz));
      ${grass ? "transformed.y *= pilotFade;" : "transformed = mix(pilotLeafCenter,transformed,pilotFade);"}`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
      varying vec3 vPilotViewNormal;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      // Thin-leaf back lighting tracks the existing sun and its intensity, including night.
      #if NUM_DIR_LIGHTS > 0
        float pilotBack = pow(max(0.,dot(normalize(vViewPosition),-directionalLights[0].direction)),3.);
        float pilotWrap = 0.3 + 0.7 * max(0.,dot(normalize(vPilotViewNormal),directionalLights[0].direction));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * pilotBack * pilotWrap * ${grass ? "0.035" : "0.065"};
      #endif`,
    );
  };
  material.customProgramCacheKey = () =>
    `pilot-foliage-r170-v1-${detail}-${grass}`;
  return material;
}

export const BARK_PROGRAM_CACHE_KEY = "pilot-bark-r170-v2";
export function createPilotBarkMaterial() {
  const material = new THREE.MeshStandardMaterial({
    name: "pilot-bark",
    vertexColors: true,
    roughness: 0.96,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vPilotBark;",
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvPilotBark=position;",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vPilotBark;",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      float barkDistance = length(vViewPosition);
      float barkDetail = 1.-smoothstep(8.,30.,barkDistance);
      // Attenuate each band before its phase changes by pi in one pixel.
      float barkPhase = dot(vPilotBark.xz, vec2(71., 53.)) + 1.4*sin(vPilotBark.y*14.+vPilotBark.z*8.);
      float barkFine = dot(vPilotBark, vec3(267., 89., 337.));
      float barkFurrow = (smoothstep(.1,.93,sin(barkPhase))-.32)*(1.-smoothstep(.75,3.,fwidth(barkPhase)));
      float barkGrain = sin(barkFine)*(1.-smoothstep(1.,3.,fwidth(barkFine)));
      diffuseColor.rgb *= mix(1.,0.96+barkFurrow*0.25+barkGrain*0.065,barkDetail);
      diffuseColor.rgb *= 0.72+0.28*smoothstep(0.,0.36,vPilotBark.y);`,
    );
  };
  material.customProgramCacheKey = () => BARK_PROGRAM_CACHE_KEY;
  return material;
}

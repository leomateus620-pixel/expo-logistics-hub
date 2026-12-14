import { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { resolvePavilionArchitecturePalette, type PavilionArchitecturePalette, type PavilionArchitectureMaterialKey } from '../../../data/pavilionArchitecturePalettes';
import type { CommercialPavilionMaterials } from '../CommercialPavilion';

const BACKGROUND = new THREE.Color('#dfe8de');
export const PAVILION_SURFACE_TILE_SIZE = 0.6; // 4 metres in the map's 0.15 unit/m scale.
export const PAVILION_SURFACE_PROGRAM_KEY = 'pavilion-architecture-local-uv-r170-v3';
type Surface = 'paint' | 'brick' | 'zinc' | 'siding';
type Textures = Record<Surface, THREE.CanvasTexture | null>;
let sharedTextures: Textures | null = null;
let textureOwners = 0;
const colorTileScales = new WeakMap<THREE.Material, THREE.Uniform<number>>();

// The optional exterior finish follows LOD changes without cloning the map
// or replacing the lifecycle owned by retainPavilionFinish.
export function pavilionColorScale(material: THREE.Material) {
  return colorTileScales.get(material)?.value ?? 1;
}

function noise(x: number, y: number) {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/** Neutral shared tiles: the material supplies the building's actual colour. */
export function createPavilionArchitectureTexture(surface: Surface): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const size = surface === 'brick' ? 512 : 256;
  canvas.width = size; canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const pixels = context.createImageData(size, size);
  // Every brick in a course reuses the same cross-section. Cache those
  // authored shades once per course, and the zinc ridge once per column.
  const brickWidth = size / 18;
  const brickHeight = size / 60;
  const brickShades = new Uint8ClampedArray(Math.ceil(brickWidth));
  const ribs = surface === 'zinc' ? Float64Array.from({ length: size },
    (_, x) => 231 + Math.sin(x * Math.PI * 2 / (size / 40)) * 13) : null;
  let previousCourse = -1;
  for (let y = 0; y < size; y++) {
    const course = Math.floor(y / brickHeight);
    if (surface === 'brick' && course !== previousCourse) {
      for (let i = 0; i < brickShades.length; i++) brickShades[i] = 225 + noise(i, course) * 20;
      previousCourse = course;
    }
    for (let x = 0; x < size; x++) {
      let shade: number;
      if (surface === 'brick') {
        const column = (x + (course % 2) * size / 36) % brickWidth;
        shade = y % brickHeight < .8 || column < .8 ? 174 : brickShades[Math.floor(column)];
      } else if (ribs) {
        shade = ribs[x] + (noise(x, y) - .5) * 5;
      } else if (surface === 'siding') {
        shade = y % (size / 28) < 1.5 ? 175 : 241 + (noise(x, y) - .5) * 5;
      } else {
        shade = 242 + (noise(x, y) - .5) * 9;
      }
      const i = (y * size + x) * 4;
      pixels.data[i] = shade; pixels.data[i + 1] = shade; pixels.data[i + 2] = shade; pixels.data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.name = `pavilion-2026-shared-${surface}`;
  return texture;
}

export function acquirePavilionArchitectureTextures(): Textures {
  if (!sharedTextures) sharedTextures = {
    paint: createPavilionArchitectureTexture('paint'), brick: createPavilionArchitectureTexture('brick'),
    zinc: createPavilionArchitectureTexture('zinc'), siding: createPavilionArchitectureTexture('siding'),
  };
  textureOwners++;
  return sharedTextures;
}

export function releasePavilionArchitectureTextures() {
  if (textureOwners <= 0) return;
  if (--textureOwners === 0) {
    Object.values(sharedTextures ?? {}).forEach(texture => texture?.dispose());
    sharedTextures = null;
  }
}

/** Instanced boxes use facade-local metric UVs: small and large bays share one brick scale. */
export function installPavilionMetricUV(material: THREE.MeshStandardMaterial, roof = false, acrossX = false) {
  if (material.userData.pavilionMetricUV) return;
  material.userData.pavilionMetricUV = true;
  const colorTileScale = new THREE.Uniform(1);
  colorTileScales.set(material, colorTileScale);
  const upstream = material.onBeforeCompile;
  const upstreamKey = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    upstream.call(this, shader, renderer);
    shader.uniforms.pavilionColorTileScale = colorTileScale;
    shader.vertexShader = 'uniform float pavilionColorTileScale;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec3 pavilionPosition = position;
      vec3 pavilionNormal = normal;
      #ifdef USE_INSTANCING
        pavilionPosition = (instanceMatrix * vec4(position, 1.0)).xyz;
        pavilionNormal = normalize(mat3(instanceMatrix) * normal);
      #endif
      vec3 pavilionAxis = abs(pavilionNormal);
      vec2 pavilionUv = pavilionAxis.y > max(pavilionAxis.x, pavilionAxis.z)
        ? pavilionPosition.${roof && !acrossX ? 'zx' : 'xz'} : (pavilionAxis.x > pavilionAxis.z ? pavilionPosition.zy : pavilionPosition.xy);
      pavilionUv /= ${PAVILION_SURFACE_TILE_SIZE.toFixed(3)};
      #ifdef USE_MAP
        vMapUv = pavilionUv * pavilionColorTileScale;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv = pavilionUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = pavilionUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = pavilionUv;
      #endif
    `);
    if (roof) {
      // The relief always spans four metres, even after the optional colour
      // texture arrives. Suppress frequencies smaller than two screen pixels.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          #ifdef USE_BUMPMAP
            float sheet = vBumpMapUv.x * 4.0;
            float footprint = max(fwidth(sheet), 0.00001);
            float panel = fract(sin(floor(sheet) * 42.31 + 1.7) * 318.37) - 0.5;
            float lap = 1.0 - smoothstep(0.0, 0.012 + footprint, min(fract(sheet), 1.0 - fract(sheet)));
            float panelWeight = 1.0 - smoothstep(0.10, 0.45, footprint);
            float ribs = 1.0 - smoothstep(0.022, 0.052, footprint);
            roughnessFactor = clamp(roughnessFactor + panel * 0.13 * panelWeight, 0.32, 1.0);
            diffuseColor.rgb *= 1.0 + (panel * 0.085 - lap * 0.16) * panelWeight;
          #endif`)
        .replace('#include <normal_fragment_maps>', `
          vec3 sheetNormal = normal;
          #include <normal_fragment_maps>
          #ifdef USE_BUMPMAP
            normal = normalize(mix(sheetNormal, normal, ribs));
          #endif`);
    }
  };
  material.customProgramCacheKey = () => `${upstreamKey}|${PAVILION_SURFACE_PROGRAM_KEY}|${roof ? acrossX ? 'roof-x' : 'roof' : 'facade'}`;
  material.needsUpdate = true;
}

/** Recessed glass uses the same filtered environment as the roof. The reveal
 * occludes indirect light only, so removing the shell or the sun leaves no
 * baked shadow. All panes use the unit boxes from ArchitectureInstances. */
function installRecessedGlass(glass: THREE.MeshStandardMaterial) {
  if (glass.userData.pavilionReveal) return;
  glass.userData.pavilionReveal = true;
  const upstream = glass.onBeforeCompile;
  const key = glass.customProgramCacheKey();
  glass.onBeforeCompile = function(shader, renderer) {
    upstream.call(this, shader, renderer);
    shader.vertexShader = 'varying vec4 vPaneDistance;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vPaneDistance = vec4(0.0);
      #ifdef USE_INSTANCING
        float width = abs(normal.x) > .5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
        vPaneDistance = vec4(uv, vec2(width, length(instanceMatrix[1].xyz)));
      #endif`);
    shader.fragmentShader = 'varying vec4 vPaneDistance;\n' + shader.fragmentShader.replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      // In r170 only the vertex stage receives USE_INSTANCING. A zero
      // width leaves ordinary (non-instanced) glass untouched.
      if (vPaneDistance.z > 0.0) {
        vec2 edge = (.5 - abs(vPaneDistance.xy - .5)) * vPaneDistance.zw;
        float shade = smoothstep(.0, .03, min(edge.x, edge.y));
        reflectedLight.indirectDiffuse *= mix(.52, .90, shade);
        reflectedLight.indirectSpecular *= mix(.84, 1.65, shade);
      }`);
  };
  glass.customProgramCacheKey = () => key + '|pavilion-glass-reveal-r170-v2';
  glass.needsUpdate = true;
}

/** The prepared cover sheet and the original 4 m bump tile share a ridge axis. */
export function setPavilionColorTileWidth(material: THREE.Material, metres: number) {
  const scale = colorTileScales.get(material);
  if (scale) scale.value = PAVILION_SURFACE_TILE_SIZE / (metres * 0.15);
}

type Finish = Pick<THREE.MeshStandardMaterial, 'map' | 'bumpMap' | 'bumpScale' | 'roughness' | 'metalness'>;
type Layer = Partial<Finish> & { tileMetres?: number };
const finishes = new WeakMap<THREE.MeshStandardMaterial, { base: Finish; layers: Set<Layer> }>();

/** A shell and its detail pass can unmount in either order. Rebuild from the
 * original owner instead of restoring a snapshot from a retired consumer. */
export function retainPavilionFinish(material: THREE.MeshStandardMaterial, layer: Layer) {
  const { map, bumpMap, bumpScale, roughness, metalness } = material;
  const entry = finishes.get(material) ?? { base: { map, bumpMap, bumpScale, roughness, metalness }, layers: new Set<Layer>() };
  finishes.set(material, entry);
  const apply = () => {
    const finish: Layer = { ...entry.base };
    for (const active of entry.layers) Object.assign(finish, active);
    const { tileMetres = 4, ...values } = finish;
    const recompile = Boolean(material.map) !== Boolean(values.map) || Boolean(material.bumpMap) !== Boolean(values.bumpMap);
    Object.assign(material, values);
    setPavilionColorTileWidth(material, tileMetres);
    if (recompile) material.needsUpdate = true;
  };
  entry.layers.add(layer);
  apply();
  return () => {
    if (!entry.layers.delete(layer)) return;
    apply();
    if (!entry.layers.size) finishes.delete(material);
  };
}

/** Commercial state lives on the existing outline/emissive; it does not recolour brick or graphite. */
export function applyPavilionMaterialPresentation(
  materials: Partial<Record<PavilionArchitectureMaterialKey, THREE.MeshStandardMaterial>>,
  palette: PavilionArchitecturePalette,
  state: { toneDown: number; selected: boolean; hovered: boolean },
) {
  for (const key of Object.keys(materials) as PavilionArchitectureMaterialKey[]) {
    const item = materials[key];
    if (!item || !palette[key]) continue;
    const base = new THREE.Color(palette[key]);
    item.color.copy(base).lerp(BACKGROUND, THREE.MathUtils.clamp(state.toneDown, 0, 0.9) * 0.82);
    item.emissive.copy(base);
    item.emissiveIntensity = state.selected ? 0.04 : state.hovered ? 0.012 : 0;
  }
}

/** Owns only the two extra materials. Landmark owner keeps ownership of the base set. */
export function usePavilionArchitectureMaterials<T extends CommercialPavilionMaterials>(
  id: string, fallback: T, state: { toneDown: number; selected: boolean; hovered: boolean },
): T & { brick?: THREE.MeshStandardMaterial; cladding?: THREE.MeshStandardMaterial } {
  const palette = resolvePavilionArchitecturePalette(id);
  const extras = useMemo(() => palette ? {
    brick: new THREE.MeshStandardMaterial({ color: palette.brick, roughness: 0.95 }),
    cladding: new THREE.MeshStandardMaterial({ color: palette.cladding, roughness: 0.7, metalness: id === 'B4' ? 0.06 : 0.18 }),
  } : null, [id, palette]);
  const result = useMemo(() => extras ? { ...fallback, ...extras } : fallback, [extras, fallback]);

  useLayoutEffect(() => {
    if (!extras) return;
    installRecessedGlass(fallback.glass);
    const textures = acquirePavilionArchitectureTextures();
    const targets: [THREE.MeshStandardMaterial, THREE.CanvasTexture | null, boolean][] = [
      [fallback.wall, textures.paint, false], [fallback.roof, textures.zinc, true],
      [fallback.dark, textures.zinc, false], [fallback.platform, textures.paint, false],
      [extras.brick, textures.brick, true], [extras.cladding, id === 'B4' ? textures.siding : textures.zinc, true],
    ];
    const releases = targets.map(([item, texture, colour]) => {
      // P5's gable runs across Z. Other roofs use Z for the transverse axis.
      installPavilionMetricUV(item, item === fallback.roof, item === fallback.roof && id === 'B8');
      return retainPavilionFinish(item, {
        ...(colour ? { map: texture } : {}), bumpMap: texture, bumpScale: item === extras.brick ? .0012 : .0007,
      });
    });
    return () => {
      releases.forEach(release => release());
      releasePavilionArchitectureTextures();
    };
  }, [extras, fallback, id]);

  useEffect(() => {
    if (extras && palette) applyPavilionMaterialPresentation(extras, palette, state);
  }, [extras, palette, state.hovered, state.selected, state.toneDown]);
  useEffect(() => () => { if (extras) Object.values(extras).forEach(item => item.dispose()); }, [extras]);
  return result;
}

import { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { resolvePavilionArchitecturePalette, type PavilionArchitecturePalette, type PavilionArchitectureMaterialKey } from '../../../data/pavilionArchitecturePalettes';
import type { CommercialPavilionMaterials } from '../CommercialPavilion';

const BACKGROUND = new THREE.Color('#dfe8de');
export const PAVILION_SURFACE_TILE_SIZE = 0.6; // 4 metres in the map's 0.15 unit/m scale.
export const PAVILION_SURFACE_PROGRAM_KEY = 'pavilion-architecture-local-uv-r170-v2';
type Surface = 'paint' | 'brick' | 'zinc' | 'siding';
type Textures = Record<Surface, THREE.CanvasTexture | null>;
let sharedTextures: Textures | null = null;
let textureOwners = 0;
const colorTileScales = new WeakMap<THREE.Material, THREE.Uniform<number>>();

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
export function installPavilionMetricUV(material: THREE.MeshStandardMaterial, roof = false) {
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
        ? pavilionPosition.${roof ? 'zx' : 'xz'} : (pavilionAxis.x > pavilionAxis.z ? pavilionPosition.zy : pavilionPosition.xy);
      pavilionUv /= ${PAVILION_SURFACE_TILE_SIZE.toFixed(3)};
      #ifdef USE_MAP
        vMapUv = pavilionUv * pavilionColorTileScale;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv = pavilionUv;
      #endif
    `);
  };
  material.customProgramCacheKey = () => `${upstreamKey}|${PAVILION_SURFACE_PROGRAM_KEY}|${roof ? 'roof' : 'facade'}`;
  material.needsUpdate = true;
}

/** The prepared cover sheet and the original 4 m bump tile share a ridge axis. */
export function setPavilionColorTileWidth(material: THREE.Material, metres: number) {
  const scale = colorTileScales.get(material);
  if (scale) scale.value = PAVILION_SURFACE_TILE_SIZE / (metres * 0.15);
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
    const textures = acquirePavilionArchitectureTextures();
    const targets: [THREE.MeshStandardMaterial, THREE.CanvasTexture | null, boolean][] = [
      [fallback.wall, textures.paint, false], [fallback.roof, textures.zinc, true],
      [fallback.dark, textures.zinc, false], [fallback.platform, textures.paint, false],
      [extras.brick, textures.brick, true], [extras.cladding, id === 'B4' ? textures.siding : textures.zinc, true],
    ];
    const previous = targets.map(([item]) => ({ item, map: item.map, bumpMap: item.bumpMap, bumpScale: item.bumpScale }));
    targets.forEach(([item, texture, colour]) => {
      if (colour) item.map = texture;
      item.bumpMap = texture;
      item.bumpScale = item === extras.brick ? 0.0012 : 0.0007;
      // P5's gable runs across Z. Its roof ribs need X for the transverse
      // texture coordinate. The other roofs use Z, and the facades stay vertical.
      installPavilionMetricUV(item, item === fallback.roof && id !== 'B8');
      item.needsUpdate = true;
    });
    return () => {
      previous.forEach(({ item, map, bumpMap, bumpScale }) => {
        item.map = map; item.bumpMap = bumpMap; item.bumpScale = bumpScale; item.needsUpdate = true;
      });
      releasePavilionArchitectureTextures();
    };
  }, [extras, fallback, id]);

  useEffect(() => {
    if (extras && palette) applyPavilionMaterialPresentation(extras, palette, state);
  }, [extras, palette, state.hovered, state.selected, state.toneDown]);
  useEffect(() => () => { if (extras) Object.values(extras).forEach(item => item.dispose()); }, [extras]);
  return result;
}

import { useParkAppearance } from '../../state/parkAppearance';
import { eventCenterForecourtTreeProfile } from '../../utils/eventCenterForecourtTrees';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  projectedCommercialMapShadowDirection,
  projectedCommercialMapShadowRotation,
} from '../../data/commercialMapEnvironment';
import type { CommercialMapTree, CommercialTreeSpeciesGroup } from '../../data/commercialTrees';
import { commercialArvoredoTreeVariation, partitionCommercialTreeSpecimens } from '../../data/commercialTreeSpecimens';
import type { MapEntity } from '../../types';
import {
  COMMERCIAL_TREE_BRANCHES,
  COMMERCIAL_TREE_CANOPY_LOBES,
  COMMERCIAL_TREE_REDUCED_CANOPY_LOBES,
  createCommercialTreeSurfaceResolver,
  type CommercialTreeSurfaceResolver,
} from '../../utils/treeLayer';
import { measureCommercialMapSync } from '../../utils/performanceDiagnostics';
import {
  buildVegetationLodSelectionPlan,
  createVegetationLodController,
  resolveVegetationLodTier,
  vegetationLodDistanceToAnchor,
  type VegetationLodTier,
} from '../../utils/vegetationLod';
import type { CommercialMapQualityTier } from '../../utils/viewport';
import { resolveCommercialMapContentPolicy, resolveCommercialMapExecutionPolicy } from '../../utils/executionPolicy';
import { applyParkSurfaceDetail } from './parkSurfaceMaterial';
import { isVegetationPilotEnabled, isVegetationPilotTree } from '../../utils/vegetationPilot';
import { VegetationPilotTreeLayer } from './VegetationPilotTreeLayer';
import { VegetationPilotGroundLayer } from './VegetationPilotGroundLayer';
import { createInternalFoliageMaterial, createInternalLeafLobe, createInternalTrunkGeometry, internalTreeCrownCastsShadow, isInternalParkVegetationPoint, INTERNAL_TREE_TRUNK_RADIUS_FACTOR } from '../../utils/internalTreeVisuals';
import { createPilotBarkMaterial } from './vegetationPilotMaterial';
import { commercialTreeWoodStructure } from '../../utils/commercialTreeWoodStructure';
import { CommercialTreeSpecimens } from './CommercialTreeSpecimens';

const NO_RAYCAST = () => undefined;
const SHADOW_OPACITY = 0.105;
const CONTACT_PATCH_OPACITY = 0.52;
const UNIT_Y = new THREE.Vector3(0, 1, 0);
const SUNRISE_SHADOW_DIRECTION = projectedCommercialMapShadowDirection();
const SUNRISE_SHADOW_ROTATION = projectedCommercialMapShadowRotation();
/**
 * Every LOD tier keeps 100% of the canonical inventory. A tree may lose its
 * branches with distance, but a tree is never removed: that pop is the one
 * artefact this presentation forbids. Full graphics keeps the real shadow
 * caster and the ground-contact patch at every distance so the overview
 * (Anexo 2 look) still reads volume. Reduced/mobile swaps the caster for
 * the cheap instanced footprint.
 */
const COMMERCIAL_TREE_LOD_DENSITY = Object.freeze({ near: 1, mid: 1, far: 1 });
const COMMERCIAL_TREE_LOD_TRANSITION_RATE = 7;

interface CommercialTreeLodSceneMetrics {
  anchor: Readonly<{ x: number; y: number; z: number }>;
  diagonal: number;
}

interface CommercialTreeLodInstanceCounts {
  trees: number;
  trunks: number;
  branches: number;
  crowns: number;
  shadows: number;
  contactPatches: number;
  castsDynamicShadows: boolean;
}

// Renderer-free tests verify that the canonical near tier is a complete set.
// eslint-disable-next-line react-refresh/only-export-components
export function resolveCommercialTreeLodSceneMetrics(
  trees: readonly Pick<CommercialMapTree, 'position' | 'canopyRadius'>[],
): CommercialTreeLodSceneMetrics {
  if (trees.length === 0) return { anchor: { x: 0, y: 0, z: 0 }, diagonal: 1 };
  let minimumX = Number.POSITIVE_INFINITY;
  let maximumX = Number.NEGATIVE_INFINITY;
  let minimumZ = Number.POSITIVE_INFINITY;
  let maximumZ = Number.NEGATIVE_INFINITY;
  trees.forEach((tree) => {
    minimumX = Math.min(minimumX, tree.position[0] - tree.canopyRadius);
    maximumX = Math.max(maximumX, tree.position[0] + tree.canopyRadius);
    minimumZ = Math.min(minimumZ, tree.position[1] - tree.canopyRadius);
    maximumZ = Math.max(maximumZ, tree.position[1] + tree.canopyRadius);
  });
  return {
    anchor: {
      x: (minimumX + maximumX) / 2,
      y: 0,
      z: (minimumZ + maximumZ) / 2,
    },
    diagonal: Math.max(1, Math.hypot(maximumX - minimumX, maximumZ - minimumZ)),
  };
}

// eslint-disable-next-line react-refresh/only-export-components
export function resolveCommercialTreeLodInstanceCounts(
  countByTier: Readonly<Record<VegetationLodTier, number>>,
  tier: VegetationLodTier,
  lobeCount: number,
  _legacyReducedGraphics: boolean,
): CommercialTreeLodInstanceCounts {
  const reducedGraphics = false;
  // The full inventory is the near prefix; lower tiers never shrink it.
  const trees = Math.max(countByTier.near, countByTier[tier]);
  // Branches are the first detail to go: reduced sheds them past near, full
  // graphics keep them until the whole park is a distant object.
  const branchTrees = reducedGraphics
    ? tier === 'near' ? trees : 0
    : tier === 'far' ? 0 : trees;
  // Real shadow-map casting stays on at every distance in full graphics so
  // the default overview still shows pavilion/tree PCF contact. Reduced and
  // mobile keep the single cheap instanced footprint instead.
  const castsDynamicShadows = !reducedGraphics;
  const shadowTrees = castsDynamicShadows ? 0 : trees;
  const contactPatchTrees = reducedGraphics ? 0 : trees;
  return {
    trees,
    trunks: trees,
    branches: branchTrees * COMMERCIAL_TREE_BRANCHES,
    crowns: trees * Math.max(1, Math.floor(lobeCount)),
    shadows: shadowTrees,
    contactPatches: contactPatchTrees,
    castsDynamicShadows,
  };
}

// Renderer-free QA imports these pure presentation contracts without mounting WebGL.
// eslint-disable-next-line react-refresh/only-export-components
export const COMMERCIAL_TREE_PRESENTATION_DRAW_CALLS = {
  fullGraphics: 5,
  reducedGraphics: 5,
  fullGraphicsShadowPass: 3,
  reducedGraphicsShadowPass: 3,
} as const;

// The reference-driven A/B inventory is one additional instanced batch set;
// legacy trees keep their existing meshes, palette and presentation unchanged.
// eslint-disable-next-line react-refresh/only-export-components
export const QUADRAS_AB_TREE_PRESENTATION_DRAW_CALLS = {
  fullGraphics: 5,
  reducedGraphics: 5,
  fullGraphicsShadowPass: 3,
  reducedGraphicsShadowPass: 3,
} as const;

type TreePalettes = Readonly<Record<CommercialTreeSpeciesGroup, readonly [string, string, string, string]>>;

const QUADRAS_AB_FOLIAGE_PALETTES: TreePalettes = {
  MATURE_BROADLEAF: ['#3e603c', '#4c6c42', '#597849', '#678553'],
  OPEN_CANOPY: ['#46653e', '#547347', '#62804e', '#718d58'],
  ORNAMENTAL_COMPACT: ['#405f3a', '#4c6c42', '#587849', '#668451'],
  FLOWERING_ORNAMENTAL: ['#4b613f', '#825d70', '#96697c', '#a67586'],
};

const QUADRAS_AB_TRUNK_PALETTES: Record<CommercialTreeSpeciesGroup, readonly [string, string]> = {
  MATURE_BROADLEAF: ['#4b392b', '#5d4533'],
  OPEN_CANOPY: ['#503c2d', '#654b37'],
  ORNAMENTAL_COMPACT: ['#483529', '#594130'],
  FLOWERING_ORNAMENTAL: ['#49362a', '#5b4332'],
};

// eslint-disable-next-line react-refresh/only-export-components
export const COMMERCIAL_TREE_FOLIAGE_PALETTES: TreePalettes = {
  MATURE_BROADLEAF: ['#81a878', '#8db585', '#9ac292', '#a7cd9f'],
  OPEN_CANOPY: ['#86ad7d', '#93b98a', '#a0c697', '#aed2a4'],
  ORNAMENTAL_COMPACT: ['#7ea474', '#8ab081', '#97bc8e', '#a4c99b'],
  FLOWERING_ORNAMENTAL: ['#839b78', '#aa7284', '#bd7f91', '#cc8e9e'],
};

// eslint-disable-next-line react-refresh/only-export-components
export const PERIMETER_TREE_FOLIAGE_PALETTES: TreePalettes = {
  MATURE_BROADLEAF: ['#5e8244', '#71954e', '#83a454', '#96b15b'],
  OPEN_CANOPY: ['#628742', '#7a9949', '#8aa84f', '#a0b65a'],
  ORNAMENTAL_COMPACT: ['#597e48', '#698f4b', '#7d9f52', '#8daa59'],
  FLOWERING_ORNAMENTAL: ['#668447', '#78954e', '#899f55', '#97aa5d'],
};

const TRUNK_PALETTES: Record<CommercialTreeSpeciesGroup, readonly [string, string]> = {
  MATURE_BROADLEAF: ['#75553b', '#886646'],
  OPEN_CANOPY: ['#7c5c40', '#916c4b'],
  ORNAMENTAL_COMPACT: ['#705138', '#835f42'],
  FLOWERING_ORNAMENTAL: ['#6d4e37', '#805d40'],
};

const CONTACT_PATCH_PALETTE = ['#586345', '#62684a', '#6b6648', '#70634a'] as const;

/** Deterministic 0..1 jitter so every tree keeps a stable, unique silhouette. */
function lobeNoise(seed: number, salt: number) {
  const value = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** Stable visual seed: source IDs/positions stay canonical while presentation varies per tree. */
// eslint-disable-next-line react-refresh/only-export-components
export function commercialTreePresentationSeed(
  tree: Pick<CommercialMapTree, 'id' | 'position' | 'visualVariant'>,
) {
  const identity = `${tree.id}|${tree.position[0].toFixed(4)}|${tree.position[1].toFixed(4)}|${tree.visualVariant}`;
  let hash = 2166136261;
  for (let index = 0; index < identity.length; index += 1) {
    hash ^= identity.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

// eslint-disable-next-line react-refresh/only-export-components
export function commercialTreePresentationProfile(
  tree: Pick<CommercialMapTree, 'id' | 'position' | 'visualVariant' | 'canopyRadius' | 'placement'>,
) {
  const seed = commercialTreePresentationSeed(tree);
  const noiseSeed = seed * 997 + tree.visualVariant * 13.7 + 1;
  const contactPatchVisible = tree.placement !== 'STREET_EDGE'
    && tree.placement !== 'SIDEWALK_EDGE'
    && tree.placement !== 'PARKING_EDGE';
  return {
    seed,
    rotation: lobeNoise(noiseSeed, 2.1) * Math.PI * 2,
    trunkScaleX: 0.9 + lobeNoise(noiseSeed, 3.7) * 0.2,
    trunkScaleZ: 0.9 + lobeNoise(noiseSeed, 4.9) * 0.2,
    crownScaleX: 0.9 + lobeNoise(noiseSeed, 6.3) * 0.22,
    crownScaleZ: 0.9 + lobeNoise(noiseSeed, 7.7) * 0.22,
    crownLift: (lobeNoise(noiseSeed, 9.1) - 0.5) * tree.canopyRadius * 0.08,
    contactPatchVisible,
    contactScaleX: contactPatchVisible
      ? tree.canopyRadius * (0.42 + lobeNoise(noiseSeed, 10.7) * 0.16)
      : 0,
    contactScaleZ: contactPatchVisible
      ? tree.canopyRadius * (0.34 + lobeNoise(noiseSeed, 12.3) * 0.14)
      : 0,
    contactRotation: lobeNoise(noiseSeed, 14.1) * Math.PI * 2,
    contactColor: CONTACT_PATCH_PALETTE[
      Math.floor(lobeNoise(noiseSeed, 15.9) * CONTACT_PATCH_PALETTE.length)
        % CONTACT_PATCH_PALETTE.length
    ],
  } as const;
}

export function createCrownGeometry(reducedGraphics: boolean, referenceQuadras = false) {
  const sourceGeometry = new THREE.IcosahedronGeometry(1, referenceQuadras ? 2 : reducedGraphics ? 0 : 1);
  // IcosahedronGeometry is non-indexed. Welding positions before recomputing
  // normals gives A/B smooth, coherent foliage instead of faceted dark solids.
  if (referenceQuadras) {
    sourceGeometry.deleteAttribute('normal');
    sourceGeometry.deleteAttribute('uv');
  }
  const geometry = referenceQuadras ? mergeVertices(sourceGeometry, 1e-5) : sourceGeometry;
  if (referenceQuadras) sourceGeometry.dispose();
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const vector = new THREE.Vector3();
  for (let index = 0; index < positions.count; index += 1) {
    vector.fromBufferAttribute(positions, index);
    // Stronger, multi-frequency perturbation breaks the "solid ball" reading
    // and gives each lobe a leafy, irregular contour.
    const irregularity = referenceQuadras
      ? 1
        + Math.sin(vector.x * 7.3 + vector.y * 4.1) * 0.085
        + Math.cos(vector.z * 8.9 - vector.y * 5.2) * 0.075
        + Math.sin(vector.x * 17.4 + vector.z * 13.7) * 0.038
      : 1
        + Math.sin(vector.x * 6.7 + vector.y * 4.1) * 0.115
        + Math.cos(vector.z * 7.9 - vector.y * 3.2) * 0.095
        + Math.sin(vector.x * 13.4 + vector.z * 11.7) * 0.055;
    const verticalTaper = 0.86 + Math.max(0, vector.y) * 0.12;
    positions.setXYZ(
      index,
      vector.x * irregularity,
      vector.y * irregularity * verticalTaper,
      vector.z * (1 + (irregularity - 1) * 0.86),
    );
  }
  if (referenceQuadras) {
    let maximumHorizontalRadius = 0;
    for (let index = 0; index < positions.count; index += 1) {
      maximumHorizontalRadius = Math.max(maximumHorizontalRadius, Math.hypot(positions.getX(index), positions.getZ(index)));
    }
    for (let index = 0; index < positions.count; index += 1) {
      positions.setXYZ(index, positions.getX(index) / maximumHorizontalRadius, positions.getY(index), positions.getZ(index) / maximumHorizontalRadius);
    }
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function createSoftShadowTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const normalizedX = ((x + 0.5) / size) * 2 - 1;
      const normalizedY = ((y + 0.5) / size) * 2 - 1;
      const angle = Math.atan2(normalizedY, normalizedX);
      const edgeVariation = 1
        + Math.sin(angle * 3 + 0.7) * 0.09
        + Math.cos(angle * 5 - 0.35) * 0.055
        + Math.sin(normalizedX * 11.3 + normalizedY * 8.7) * 0.025;
      const stretchedDistance = Math.hypot(normalizedX * 0.94, normalizedY * 1.08) / edgeVariation;
      const mottling = 0.9
        + Math.sin(normalizedX * 17.1 + normalizedY * 9.3) * 0.045
        + Math.cos(normalizedY * 15.7 - normalizedX * 6.1) * 0.035;
      const alpha = stretchedDistance >= 1
        ? 0
        : Math.pow(1 - stretchedDistance, 1.72) * mottling;
      const offset = (y * size + x) * 4;
      data[offset] = 30;
      data[offset + 1] = 42;
      data[offset + 2] = 31;
      data[offset + 3] = Math.round(THREE.MathUtils.clamp(alpha, 0, 1) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.name = 'sombra-suave-arvores-comerciais';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createIrregularContactPatchGeometry() {
  const geometry = new THREE.CircleGeometry(1, 12);
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let index = 1; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const angle = Math.atan2(y, x);
    const radius = 0.86
      + Math.sin(angle * 3 + 0.4) * 0.08
      + Math.cos(angle * 5 - 0.9) * 0.055
      + Math.sin(angle * 7 + 1.2) * 0.025;
    positions.setXY(index, x * radius, y * radius);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createTreeMaterials(
  shadowTexture: THREE.Texture,
  {
    referenceQuadras = false,
    reducedGraphics = false,
    internalPark = false,
    leafAtlas = null,
  }: {
    referenceQuadras?: boolean;
    reducedGraphics?: boolean;
    internalPark?: boolean;
    leafAtlas?: THREE.Texture | null;
  } = {},
) {
  const trunk = internalPark || leafAtlas
    ? createPilotBarkMaterial()
    : new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.96,
      metalness: 0,
      transparent: true,
      emissive: '#261b13',
      emissiveIntensity: 0.08,
    });
  // These instanced trunks already get their complete pigment from instanceColor.
  trunk.vertexColors = false;
  if (!internalPark && !leafAtlas) applyParkSurfaceDetail(trunk, 'volume', reducedGraphics);
  return {
    trunk,
    crown: leafAtlas ? createInternalFoliageMaterial(leafAtlas) : new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0,
      transparent: true,
      // A small green bounce keeps shaded crowns readable without flattening
      // the directional-light response or making the foliage self-lit.
      emissive: referenceQuadras ? '#354629' : '#416946',
      emissiveIntensity: referenceQuadras ? 0.075 : 0.3,
    }),
    contactPatch: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: CONTACT_PATCH_OPACITY,
      map: leafAtlas ? shadowTexture : null,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -0.7,
      polygonOffsetUnits: -0.7,
    }),
    shadow: new THREE.MeshBasicMaterial({
      color: '#ffffff',
      map: shadowTexture,
      transparent: true,
      opacity: SHADOW_OPACITY,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };
}

/**
 * Smaller, flattened lobes distributed over two tiers with deterministic
 * jitter. The canopy reads as foliage instead of one opaque green mass, and it
 * hides less of the lots and labels underneath.
 */
export function crownLobeTransform(tree: CommercialMapTree, lobeIndex: number, lobeCount: number, referenceQuadras = false) {
  const profile = commercialTreePresentationProfile(tree);
  const seed = profile.seed * 997 + tree.visualVariant * 13.7 + 1;
  const isCentral = lobeIndex === 0;
  const ringIndex = Math.max(0, lobeIndex - 1);
  const ringCount = Math.max(1, lobeCount - 1);
  const upperTier = !isCentral && ringIndex % 2 === 1;
  const angleJitter = (lobeNoise(seed, lobeIndex * 3.1) - 0.5) * 0.72;
  const ringPhase = seed * 0.44 + (ringIndex / ringCount) * Math.PI * 2 + angleJitter;
  const radialJitter = 0.82 + lobeNoise(seed, lobeIndex * 5.7) * 0.46;
  const radius = isCentral
    ? tree.canopyRadius * 0.06
    : tree.canopyRadius * (upperTier ? 0.26 : 0.42) * radialJitter;
  const widthVariation = 0.82 + lobeNoise(seed, lobeIndex * 7.3) * 0.34;
  const depthVariation = 0.8 + lobeNoise(seed, lobeIndex * 9.1) * 0.36;
  const verticalVariation = 0.78 + lobeNoise(seed, lobeIndex * 11.5) * 0.32;
  const tierHeight = isCentral
    ? 0.16
    : upperTier
      ? 0.24 + lobeNoise(seed, lobeIndex * 2.3) * 0.1
      : -0.06 + lobeNoise(seed, lobeIndex * 4.9) * 0.09;
  const lobeSpread = isCentral ? 0.62 : upperTier ? 0.42 : 0.5;
  const lobeHeight = isCentral ? 0.42 : upperTier ? 0.3 : 0.32;
  const transform = {
    offsetX: Math.cos(ringPhase) * radius,
    offsetY: tree.crownHeight * tierHeight,
    offsetZ: Math.sin(ringPhase) * radius,
    rotation: profile.rotation + seed * 0.83 + lobeIndex * 2.14,
    scaleX: tree.canopyRadius * lobeSpread * widthVariation * profile.crownScaleX,
    scaleY: tree.crownHeight * lobeHeight * verticalVariation,
    scaleZ: tree.canopyRadius * lobeSpread * 0.96 * depthVariation * profile.crownScaleZ,
    lift: profile.crownLift,
  };
  if (referenceQuadras) {
    // Keep the real canopy envelope used by road/building exclusion checks;
    // irregular lobe placement must not silently enlarge that footprint.
    const availableRadius = tree.canopyRadius * 0.98 - Math.hypot(transform.offsetX, transform.offsetZ);
    const horizontalScale = Math.min(1, availableRadius / Math.max(transform.scaleX, transform.scaleZ));
    transform.scaleX *= horizontalScale;
    transform.scaleZ *= horizontalScale;
  }
  return transform;
}

function refreshInstanceBounds(mesh: THREE.InstancedMesh | null) {
  if (!mesh) return;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  // Bounds must cover every possible LOD prefix. Three computes instanced
  // bounds from `count`; using the current far count would cull trees that become
  // visible later when the camera returns to near.
  const renderedCount = mesh.count;
  mesh.count = mesh.instanceMatrix.count;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  mesh.count = renderedCount;
}

function setInstanceCount(mesh: THREE.InstancedMesh | null, count: number) {
  if (mesh && mesh.count !== count) mesh.count = count;
}

function applyCommercialTreeLodCounts(
  counts: CommercialTreeLodInstanceCounts,
  trunk: THREE.InstancedMesh | null,
  branch: THREE.InstancedMesh | null,
  crown: THREE.InstancedMesh | null,
  shadow: THREE.InstancedMesh | null,
  contactPatch: THREE.InstancedMesh | null,
) {
  setInstanceCount(trunk, counts.trunks);
  setInstanceCount(branch, counts.branches);
  setInstanceCount(crown, counts.crowns);
  setInstanceCount(shadow, counts.shadows);
  setInstanceCount(contactPatch, counts.contactPatches);
}

function setCommercialTreeCastShadow(
  castShadow: boolean,
  trunk: THREE.InstancedMesh | null,
  branch: THREE.InstancedMesh | null,
  crown: THREE.InstancedMesh | null,
  crownShadowAllowed = true,
) {
  let changed = false;
  if (trunk && trunk.castShadow !== castShadow) {
    trunk.castShadow = castShadow;
    changed = true;
  }
  if (branch && branch.castShadow !== castShadow) {
    branch.castShadow = castShadow;
    changed = true;
  }
  const crownShadow = castShadow && crownShadowAllowed;
  if (crown && crown.castShadow !== crownShadow) {
    crown.castShadow = crownShadow;
    changed = true;
  }
  return changed;
}

function approachInstanceCount(current: number, target: number, delta: number) {
  if (current === target) return current;
  const frameDelta = Math.min(0.1, Math.max(0, Number.isFinite(delta) ? delta : 0));
  const remaining = Math.abs(target - current);
  const step = Math.max(
    1,
    Math.ceil(remaining * (1 - Math.exp(-COMMERCIAL_TREE_LOD_TRANSITION_RATE * frameDelta))),
  );
  return current < target
    ? Math.min(target, current + step)
    : Math.max(target, current - step);
}

function advanceCommercialTreeLodCounts(
  current: CommercialTreeLodInstanceCounts,
  target: CommercialTreeLodInstanceCounts,
  delta: number,
) {
  current.trees = approachInstanceCount(current.trees, target.trees, delta);
  current.trunks = approachInstanceCount(current.trunks, target.trunks, delta);
  current.branches = approachInstanceCount(current.branches, target.branches, delta);
  current.crowns = approachInstanceCount(current.crowns, target.crowns, delta);
  current.shadows = approachInstanceCount(current.shadows, target.shadows, delta);
  current.contactPatches = approachInstanceCount(current.contactPatches, target.contactPatches, delta);
  current.castsDynamicShadows = target.castsDynamicShadows;
  return current.trunks === target.trunks
    && current.branches === target.branches
    && current.crowns === target.crowns
    && current.shadows === target.shadows
    && current.contactPatches === target.contactPatches;
}

function CommercialTreeInstances({
  trees,
  surfaceResolver,
  visible,
  reducedGraphics,
  qualityTier,
  lodScene,
  referenceQuadras = false,
  internalPark = false,
  leafAtlas = null,
}: {
  trees: readonly CommercialMapTree[];
  surfaceEntities: readonly MapEntity[];
  surfaceResolver: CommercialTreeSurfaceResolver;
  visible: boolean;
  reducedGraphics: boolean;
  qualityTier: CommercialMapQualityTier;
  lodScene: CommercialTreeLodSceneMetrics;
  referenceQuadras?: boolean;
  internalPark?: boolean;
  leafAtlas?: THREE.Texture | null;
}) {
  const warm = useParkAppearance() === 'warm-natural';
  const groupRef = useRef<THREE.Group>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const shadowRef = useRef<THREE.InstancedMesh>(null);
  const contactPatchRef = useRef<THREE.InstancedMesh>(null);
  const visibilityProgress = useRef(visible ? 1 : 0);
  const transitionPending = useRef(true);
  const { camera, gl, invalidate } = useThree();
  const effectiveReducedGraphics = resolveCommercialMapContentPolicy(qualityTier, reducedGraphics).reducedGraphics;
  const execution = resolveCommercialMapExecutionPolicy(qualityTier);
  const perimeterFoliage = Boolean(leafAtlas) && !internalPark;
  const crownShadowAllowed = !internalPark || internalTreeCrownCastsShadow(qualityTier);
  const foliagePalettes = referenceQuadras ? QUADRAS_AB_FOLIAGE_PALETTES
    : perimeterFoliage ? PERIMETER_TREE_FOLIAGE_PALETTES : COMMERCIAL_TREE_FOLIAGE_PALETTES;
  const lodElapsed = useRef(Number.POSITIVE_INFINITY);
  const lobeCount = effectiveReducedGraphics
    ? COMMERCIAL_TREE_REDUCED_CANOPY_LOBES
    : COMMERCIAL_TREE_CANOPY_LOBES;
  // Quality tiers trade lobes, branches and shadow casters, never trees: the
  // authored inventory is a geometric fact of the park, not a detail budget.
  const lodPlan = useMemo(() => buildVegetationLodSelectionPlan(trees, {
    key: (tree) => tree.id,
    seed: referenceQuadras ? 'commercial-tree-quadras-ab' : 'commercial-tree-legacy',
    densityByTier: COMMERCIAL_TREE_LOD_DENSITY,
    densityScale: 1,
  }), [referenceQuadras, trees]);
  const lodControllerRef = useRef<ReturnType<typeof createVegetationLodController> | null>(null);
  if (!lodControllerRef.current) {
    const initialDistance = vegetationLodDistanceToAnchor(camera.position, lodScene.anchor);
    lodControllerRef.current = createVegetationLodController({
      initialTier: resolveVegetationLodTier(initialDistance, lodScene.diagonal),
    });
  }
  const renderedLodTier = lodControllerRef.current.current() ?? 'near';
  const renderedLodCounts = resolveCommercialTreeLodInstanceCounts(
    lodPlan.countByTier,
    renderedLodTier,
    lobeCount,
    effectiveReducedGraphics,
  );
  const lodRenderedCountsRef = useRef<CommercialTreeLodInstanceCounts>({ ...renderedLodCounts });
  const lodTargetCountsRef = useRef<CommercialTreeLodInstanceCounts>({ ...renderedLodCounts });
  const jsxLodCounts = {
    trees: Math.min(trees.length, lodRenderedCountsRef.current.trees),
    trunks: Math.min(trees.length, lodRenderedCountsRef.current.trunks),
    branches: Math.min(
      trees.length * COMMERCIAL_TREE_BRANCHES,
      lodRenderedCountsRef.current.branches,
    ),
    crowns: Math.min(trees.length * lobeCount, lodRenderedCountsRef.current.crowns),
    shadows: Math.min(trees.length, lodRenderedCountsRef.current.shadows),
    contactPatches: Math.min(trees.length, lodRenderedCountsRef.current.contactPatches),
  };
  const geometries = useMemo(() => ({
    trunk: internalPark ? createInternalTrunkGeometry(effectiveReducedGraphics ? 6 : 8) : new THREE.CylinderGeometry(
      perimeterFoliage ? 0.12 : 0.62,
      1,
      1,
      referenceQuadras ? 12 : effectiveReducedGraphics ? 6 : 8,
      2,
    ),
    branch: new THREE.CylinderGeometry(0.42, 0.74, 1, 6, 1),
    crown: perimeterFoliage
      ? createInternalLeafLobe(38, 1.16)
      : internalPark ? createInternalLeafLobe() : createCrownGeometry(effectiveReducedGraphics, referenceQuadras),
    shadow: new THREE.PlaneGeometry(2, 2, 1, 1),
    contactPatch: createIrregularContactPatchGeometry(),
  }), [effectiveReducedGraphics, internalPark, perimeterFoliage, referenceQuadras]);
  const shadowTexture = useMemo(createSoftShadowTexture, []);
  const materials = useMemo(
    () => createTreeMaterials(shadowTexture, { referenceQuadras, reducedGraphics: effectiveReducedGraphics, internalPark, leafAtlas }),
    [effectiveReducedGraphics, internalPark, referenceQuadras, shadowTexture, leafAtlas],
  );

  useLayoutEffect(() => {
    const tinted = warm && !perimeterFoliage;
    materials.crown.color.setRGB(tinted ? 1.04 : 1, 1, tinted ? 1.09 : 1);
    if (materials.crown instanceof THREE.MeshStandardMaterial) {
      materials.crown.roughness = warm ? .85 : .94;
      materials.crown.emissiveIntensity = referenceQuadras ? .075 : warm ? .18 : .3;
    }
    invalidate();
  }, [materials, perimeterFoliage, referenceQuadras, warm, invalidate]);

  useLayoutEffect(() => {
    const trunkMesh = trunkRef.current;
    const branchMesh = branchRef.current;
    const crownMesh = crownRef.current;
    const shadowMesh = shadowRef.current;
    const contactPatchMesh = contactPatchRef.current;
    if (
      !trunkMesh
      || !branchMesh
      || !crownMesh
      || !shadowMesh
      || (!effectiveReducedGraphics && !contactPatchMesh)
    ) return;

    const transform = new THREE.Object3D();
    const direction = new THREE.Vector3();
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    const midpoint = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const trunkColor = new THREE.Color();
    const crownColor = new THREE.Color();
    const contactPatchColor = new THREE.Color();

    // Only the GPU slot changes. Every transform still comes from the same
    // canonical tree and the same surface-clearance functions as before LOD.
    lodPlan.rankedItems.forEach((tree, treeIndex) => {
      const [x, z] = tree.position;
      const groundY = surfaceResolver.groundElevation(tree);
      const trunkPalette = (referenceQuadras ? QUADRAS_AB_TRUNK_PALETTES : TRUNK_PALETTES)[tree.speciesGroup];
      const foliagePalette = foliagePalettes[tree.speciesGroup];
      const profile = commercialTreePresentationProfile(tree);
      const forecourt = eventCenterForecourtTreeProfile(tree);
      const wood = forecourt?.wood ?? commercialTreeWoodStructure(tree);
      const variation = commercialArvoredoTreeVariation(tree.id);
      const trunkScale = (variation?.trunk ?? 1) * (internalPark ? INTERNAL_TREE_TRUNK_RADIUS_FACTOR : 1);
      const crownBaseY = groundY + tree.trunkHeight + tree.crownHeight * 0.32;
      // The tapered stem reaches the centre of the foliage while the planted
      // base and lower forks keep their registered positions.
      const trunkHeight = perimeterFoliage ? tree.trunkHeight + tree.crownHeight * 0.48 : wood.trunkHeight;

      transform.position.set(x, groundY + trunkHeight / 2, z);
      transform.rotation.set(0, profile.rotation, 0);
      transform.scale.set(
        tree.trunkRadius * profile.trunkScaleX * (forecourt?.trunkRadiusScale ?? 1) * trunkScale,
        trunkHeight,
        tree.trunkRadius * profile.trunkScaleZ * (forecourt?.trunkRadiusScale ?? 1) * trunkScale,
      );
      transform.updateMatrix();
      trunkMesh.setMatrixAt(treeIndex, transform.matrix);
      trunkColor.set(forecourt?.barkColor ?? trunkPalette[tree.visualVariant % trunkPalette.length]);
      if (leafAtlas) trunkColor.multiplyScalar(.9 + .2 * profile.seed);
      trunkMesh.setColorAt(treeIndex, trunkColor);

      for (let branchIndex = 0; branchIndex < COMMERCIAL_TREE_BRANCHES; branchIndex += 1) {
        const instanceIndex = treeIndex * COMMERCIAL_TREE_BRANCHES + branchIndex;
        start.set(x, groundY + wood.branches[branchIndex].startY, z);
        if (perimeterFoliage) {
          // The lower leaf masses expose their forks. Grow the existing limbs
          // into the foliage instead of pointing them towards empty space.
          const lobe = crownLobeTransform(tree, Math.min(1 + branchIndex * 2, lobeCount - 1), lobeCount);
          end.set(x + lobe.offsetX, crownBaseY + lobe.offsetY + lobe.lift - lobe.scaleY * 0.18, z + lobe.offsetZ);
        } else {
          const angle = profile.rotation + tree.visualVariant * 0.71 + branchIndex * Math.PI * 0.93;
          end.set(
            x + Math.cos(angle) * tree.canopyRadius * 0.3 * (forecourt?.branchSpreadScale ?? 1),
            groundY + wood.branches[branchIndex].endY,
            z + Math.sin(angle) * tree.canopyRadius * 0.3 * (forecourt?.branchSpreadScale ?? 1),
          );
        }
        direction.subVectors(end, start);
        midpoint.addVectors(start, end).multiplyScalar(0.5);
        quaternion.setFromUnitVectors(UNIT_Y, direction.clone().normalize());
        transform.position.copy(midpoint);
        transform.quaternion.copy(quaternion);
        const branchRadius = tree.trunkRadius * (perimeterFoliage ? 0.4 : 0.52)
          * (forecourt?.branchRadiusScale ?? 1) * trunkScale;
        transform.scale.set(branchRadius, direction.length(), branchRadius);
        transform.updateMatrix();
        branchMesh.setMatrixAt(instanceIndex, transform.matrix);
        branchMesh.setColorAt(instanceIndex, trunkColor);
      }

      for (let lobeIndex = 0; lobeIndex < lobeCount; lobeIndex += 1) {
        const instanceIndex = treeIndex * lobeCount + lobeIndex;
        const lobe = crownLobeTransform(tree, lobeIndex, lobeCount, referenceQuadras);
        transform.position.set(
          x + lobe.offsetX,
          crownBaseY + lobe.offsetY + lobe.lift + (forecourt?.crownLift ?? 0),
          z + lobe.offsetZ,
        );
        transform.rotation.set(referenceQuadras ? 0 : lobe.rotation * 0.08, lobe.rotation, referenceQuadras ? 0 : -lobe.rotation * 0.045);
        transform.scale.set(
          lobe.scaleX * (forecourt?.crownScaleXZ ?? 1) * (variation?.crown ?? 1),
          lobe.scaleY * (forecourt?.crownScaleY ?? 1),
          lobe.scaleZ * (forecourt?.crownScaleXZ ?? 1) * (variation?.crown ?? 1),
        );
        transform.updateMatrix();
        crownMesh.setMatrixAt(instanceIndex, transform.matrix);
        const foliageIndex = (
          tree.visualVariant
          + lobeIndex
          + Math.floor(lobeNoise(profile.seed * 997 + 1, lobeIndex * 1.73) * foliagePalette.length)
        ) % foliagePalette.length;
        crownColor.set(foliagePalette[foliageIndex]);
        crownColor.offsetHSL(
          (lobeNoise(profile.seed * 997 + 3, lobeIndex * 2.31) - 0.5) * 0.015,
          (lobeNoise(profile.seed * 997 + 5, lobeIndex * 2.79) - 0.5) * 0.045,
          (lobeNoise(profile.seed * 997 + 7, lobeIndex * 3.17) - 0.5) * 0.055,
        );
        if (leafAtlas && lobeIndex === 0) crownColor.multiplyScalar(.88);
        crownMesh.setColorAt(instanceIndex, crownColor);
      }

      if (contactPatchMesh) {
        transform.position.set(x, referenceQuadras ? Math.max(groundY - 0.001, 0.0325) : groundY - 0.001, z);
        transform.rotation.set(-Math.PI / 2, 0, profile.contactRotation);
        transform.scale.set(profile.contactScaleX, profile.contactScaleZ, 1);
        transform.updateMatrix();
        contactPatchMesh.setMatrixAt(treeIndex, transform.matrix);
        contactPatchColor.set(profile.contactColor);
        contactPatchMesh.setColorAt(treeIndex, contactPatchColor);
      }

      const shadowOffset = tree.canopyRadius * 0.55;
      const shadowPosition = [
        x + SUNRISE_SHADOW_DIRECTION[0] * shadowOffset,
        z + SUNRISE_SHADOW_DIRECTION[1] * shadowOffset,
      ] as const;
      const shadowGroundY = surfaceResolver.shadowElevationAtPosition(
        tree,
        shadowPosition,
      );
      transform.position.set(
        shadowPosition[0],
        shadowGroundY,
        shadowPosition[1],
      );
      transform.rotation.set(-Math.PI / 2, 0, SUNRISE_SHADOW_ROTATION);
      transform.scale.set(tree.shadowSize[0], tree.shadowSize[1], 1);
      transform.updateMatrix();
      shadowMesh.setMatrixAt(treeIndex, transform.matrix);
    });

    [trunkMesh, branchMesh, crownMesh, shadowMesh, contactPatchMesh].forEach(refreshInstanceBounds);
    const activeTier = lodControllerRef.current?.current() ?? 'near';
    const activeCounts = resolveCommercialTreeLodInstanceCounts(
      lodPlan.countByTier,
      activeTier,
      lobeCount,
      effectiveReducedGraphics,
    );
    lodRenderedCountsRef.current = { ...activeCounts };
    lodTargetCountsRef.current = { ...activeCounts };
    applyCommercialTreeLodCounts(
      activeCounts,
      trunkMesh,
      branchMesh,
      crownMesh,
      shadowMesh,
      contactPatchMesh,
    );
    if (groupRef.current) {
      groupRef.current.userData.vegetationLodTier = activeTier;
      groupRef.current.userData.visibleTreeCount = activeCounts.trees;
    }
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [
    effectiveReducedGraphics,
    foliagePalettes,
    gl,
    invalidate,
    leafAtlas,
    lobeCount,
    lodPlan,
    referenceQuadras,
    internalPark,
    perimeterFoliage,
    surfaceResolver,
  ]);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (visible && group) group.visible = true;
    if (group) group.scale.setScalar(1);
    setCommercialTreeCastShadow(
      visible && lodTargetCountsRef.current.castsDynamicShadows,
      trunkRef.current,
      branchRef.current,
      crownRef.current,
      crownShadowAllowed,
    );
    transitionPending.current = true;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [crownShadowAllowed, gl, invalidate, visible]);

  useEffect(() => () => {
    Object.values(geometries).forEach((geometry) => geometry.dispose());
  }, [geometries]);

  useEffect(() => () => {
    Object.values(materials).forEach((material) => material.dispose());
    shadowTexture.dispose();
  }, [materials, shadowTexture]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const lodController = lodControllerRef.current;
    lodElapsed.current += delta;
    let changedTier: VegetationLodTier | null = null;
    if (lodElapsed.current >= 1 / execution.lodUpdateHz) {
      lodElapsed.current = 0;
      const distance = vegetationLodDistanceToAnchor(state.camera.position, lodScene.anchor);
      changedTier = lodController?.update(distance, lodScene.diagonal) ?? null;
    }
    if (changedTier) {
      lodTargetCountsRef.current = resolveCommercialTreeLodInstanceCounts(
        lodPlan.countByTier,
        changedTier,
        lobeCount,
        effectiveReducedGraphics,
      );
      group.userData.vegetationLodTier = changedTier;
      transitionPending.current = true;
      // Only drop the real caster when the target tier replaces it with the
      // instanced footprint; near<->mid keep casting so shadows never blink.
      if (!lodTargetCountsRef.current.castsDynamicShadows && setCommercialTreeCastShadow(
        false,
        trunkRef.current,
        branchRef.current,
        crownRef.current,
        crownShadowAllowed,
      )) gl.shadowMap.needsUpdate = true;
    }

    const lodCountsSettled = advanceCommercialTreeLodCounts(
      lodRenderedCountsRef.current,
      lodTargetCountsRef.current,
      delta,
    );
    applyCommercialTreeLodCounts(
      lodRenderedCountsRef.current,
      trunkRef.current,
      branchRef.current,
      crownRef.current,
      shadowRef.current,
      contactPatchRef.current,
    );
    group.userData.visibleTreeCount = lodRenderedCountsRef.current.trees;

    const target = visible ? 1 : 0;
    const previous = visibilityProgress.current;
    const next = THREE.MathUtils.damp(previous, target, visible ? 9 : 12, delta);
    const settled = Math.abs(next - target) < 0.002;
    visibilityProgress.current = settled ? target : next;
    const progress = visibilityProgress.current;
    group.position.y = (1 - progress) * -0.16;
    materials.trunk.opacity = progress;
    materials.crown.opacity = progress * (referenceQuadras || perimeterFoliage ? 1 : 0.95);
    materials.shadow.opacity = SHADOW_OPACITY * progress;
    // The warm ground already contains registered litter and exposed soil.
    // Keep only a small trunk contact and let the actual sun cast the canopy.
    materials.contactPatch.opacity = (leafAtlas ? .48 : warm ? .095 : CONTACT_PATCH_OPACITY) * progress;
    if (settled) {
      group.visible = visible;
      if (transitionPending.current && lodCountsSettled) {
        const castShadow = visible && lodTargetCountsRef.current.castsDynamicShadows;
        setCommercialTreeCastShadow(
          castShadow,
          trunkRef.current,
          branchRef.current,
          crownRef.current,
          crownShadowAllowed,
        );
        transitionPending.current = false;
        gl.shadowMap.needsUpdate = true;
      }
      if (!lodCountsSettled) invalidate();
      return;
    }
    invalidate();
  });

  return (
    <group
      ref={groupRef}
      name={referenceQuadras ? 'camada-arvores-quadras-ab' : 'camada-arvores-comerciais'}
      visible={visible || visibilityProgress.current > 0.002}
      userData={{
        presentationVariant: internalPark ? 'internal-leaf-clusters'
          : perimeterFoliage ? 'perimeter-leaf-clusters' : 'quadras-ab-reference',
        treeCount: trees.length,
        vegetationLodTier: renderedLodTier,
        visibleTreeCount: jsxLodCounts.trees,
        nearTierPreservesCanonicalInventory: lodPlan.countByTier.near === trees.length,
        colorPassDrawCalls: effectiveReducedGraphics ? 4 : 5,
      }}
    >
      <instancedMesh
        ref={shadowRef}
        name="sombras-arvores-comerciais"
        args={[geometries.shadow, materials.shadow, trees.length]}
        count={jsxLodCounts.shadows}
        frustumCulled
        renderOrder={3}
        raycast={NO_RAYCAST}
      />
      {!effectiveReducedGraphics && (
        <instancedMesh
          ref={contactPatchRef}
          name="contato-solo-arvores-comerciais"
          args={[geometries.contactPatch, materials.contactPatch, trees.length]}
          count={jsxLodCounts.contactPatches}
          frustumCulled
          renderOrder={2}
          raycast={NO_RAYCAST}
        />
      )}
      <instancedMesh
        ref={trunkRef}
        name="troncos-arvores-comerciais"
        args={[geometries.trunk, materials.trunk, trees.length]}
        count={jsxLodCounts.trunks}
        castShadow={!effectiveReducedGraphics}
        receiveShadow={!effectiveReducedGraphics}
        frustumCulled
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={branchRef}
        name="galhos-arvores-comerciais"
        args={[geometries.branch, materials.trunk, trees.length * COMMERCIAL_TREE_BRANCHES]}
        count={jsxLodCounts.branches}
        castShadow={!effectiveReducedGraphics}
        receiveShadow={!effectiveReducedGraphics}
        frustumCulled
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={crownRef}
        name="copas-arvores-comerciais"
        args={[geometries.crown, materials.crown, trees.length * lobeCount]}
        count={jsxLodCounts.crowns}
        castShadow={!effectiveReducedGraphics && crownShadowAllowed}
        receiveShadow={!effectiveReducedGraphics && crownShadowAllowed}
        frustumCulled
        raycast={NO_RAYCAST}
      />
    </group>
  );
}

export const CommercialTreeLayer = memo(function CommercialTreeLayer({ leafAtlas, ...props }: {
  trees: readonly CommercialMapTree[];
  surfaceEntities: readonly MapEntity[];
  visible: boolean;
  reducedGraphics: boolean;
  qualityTier?: CommercialMapQualityTier;
  leafAtlas: THREE.Texture | null;
}) {
  const pilotEnabled = isVegetationPilotEnabled();
  const { instances, specimens } = useMemo(() => partitionCommercialTreeSpecimens(props.trees), [props.trees]);
  const treeGroups = useMemo(() => ({
    pilot: pilotEnabled ? instances.filter(isVegetationPilotTree) : [],
    referenceQuadras: pilotEnabled ? [] : instances.filter((tree) => tree.area === 'QUADRA_A' || tree.area === 'QUADRA_B'),
    legacy: instances.filter((tree) => !isInternalParkVegetationPoint(tree.position)
      && (pilotEnabled ? !isVegetationPilotTree(tree) : tree.area !== 'QUADRA_A' && tree.area !== 'QUADRA_B')),
    internal: instances.filter((tree) => isInternalParkVegetationPoint(tree.position)
      && (pilotEnabled ? !isVegetationPilotTree(tree) : tree.area !== 'QUADRA_A' && tree.area !== 'QUADRA_B')),
  }), [instances, pilotEnabled]);
  const lodScene = useMemo(() => resolveCommercialTreeLodSceneMetrics(props.trees), [props.trees]);
  const qualityTier = props.qualityTier ?? 'HIGH';
  const content = resolveCommercialMapContentPolicy(qualityTier, props.reducedGraphics);
  const surfaceResolver = useMemo(() => measureCommercialMapSync('tree-surface-preparation',
    () => createCommercialTreeSurfaceResolver(props.surfaceEntities)), [props.surfaceEntities]);
  if (props.trees.length === 0) return null;
  return (
    <>
      {treeGroups.pilot.length > 0 && <>
        <VegetationPilotTreeLayer {...props} trees={treeGroups.pilot} reducedGraphics={content.reducedGraphics} surfaceResolver={surfaceResolver} />
        <VegetationPilotGroundLayer entities={props.surfaceEntities} trees={treeGroups.pilot} visible={props.visible} reducedGraphics={content.reducedGraphics} surfaceResolver={surfaceResolver} />
      </>}
      {treeGroups.legacy.length > 0 && (
        <CommercialTreeInstances
          {...props}
          trees={treeGroups.legacy}
          qualityTier={qualityTier}
          lodScene={lodScene}
          surfaceResolver={surfaceResolver}
          leafAtlas={leafAtlas}
        />
      )}
      {treeGroups.internal.length > 0 && (
        <CommercialTreeInstances {...props} trees={treeGroups.internal}
          qualityTier={qualityTier} lodScene={lodScene} surfaceResolver={surfaceResolver} internalPark leafAtlas={leafAtlas} />
      )}
      {leafAtlas && specimens.length > 0 && (
        <CommercialTreeSpecimens specimens={specimens} qualityTier={qualityTier}
          visible={props.visible} surfaceResolver={surfaceResolver} leafAtlas={leafAtlas} />
      )}
      {treeGroups.referenceQuadras.length > 0 && (
        <CommercialTreeInstances
          {...props}
          trees={treeGroups.referenceQuadras}
          qualityTier={qualityTier}
          lodScene={lodScene}
          referenceQuadras
          surfaceResolver={surfaceResolver}
        />
      )}
    </>
  );
});

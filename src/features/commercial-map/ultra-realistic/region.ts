import {
  DoubleSide, Frustum, Group, Matrix4, Mesh, ShaderMaterial, Sphere, Vector2, Vector3, Vector4,
  type BufferGeometry, type Texture,
} from 'three';
import { COMMERCIAL_MAP_SPATIAL_BOUNDS } from '../data/commercialMapSpatialBounds';
import type { LandscapeManifest, TileData } from './package';
import { districtGeometry, gridIndex, instanceTemplates, surface } from './regionalGeometry';
import type { RegionalLight } from './regionalLight';
import { districtVertex, groundVertex, groundFragment, buildingVertex, buildingFragment, crownVertex, crownFragment } from './regionalShaders';
import { valleyDetail } from './valleys';
import { riverLens } from './riverLens';
import { createPages, type Page } from './refinement';
import type { Request } from './runtime';
import type { Surfaces } from './textures';

export const ignore = () => undefined;
const { coreBounds } = COMMERCIAL_MAP_SPATIAL_BOUNDS;

export function buildRegion(req: Request, data: LandscapeManifest, tiles: TileData[], textures: Surfaces, light: RegionalLight, relief: Texture, nextFrame:()=>Promise<void>) {
  const group = new Group();
  group.name = 'Santa Rosa • cenário regional';
  group.raycast = ignore;
  const charts = data.atlas.map(([x, y, size], i) => new Vector4(
    (x + data.gutter) / 2048, (y + data.gutter) / 2048, (size - 2 * data.gutter) / 2048, data.levels[i],
  ));
  const common = light.uniforms;
  const optics = { value: new Vector4() };
  const land = new ShaderMaterial({
    name: 'RegionalTerrain',
    uniforms: {
      ...common, optics,
      opticalSize: { value: new Vector2(data.horizon.optics.pixels[0] * .5, data.horizon.optics.pixels[1]).multiplyScalar(data.horizon.optics.step) },
      precise:{ value:0 },
      northBend:{ value:new Vector4(...data.horizon.valleys.bounds[0]) },
      westBend:{ value:new Vector4(...data.horizon.valleys.bounds[1]) },
      relief: { value: relief }, land: { value: textures.albedo }, detail: { value: textures.albedo },
      collar: { value: new Vector2(coreBounds.maxX, coreBounds.maxZ) },
      detailWeight: { value: 0 }, chart: { value: charts[0] }, parent: { value: charts[1] },
      block: { value: new Vector4() },
    },
    vertexShader: groundVertex, fragmentShader: groundFragment,
  });
  const city = new ShaderMaterial({
    name: 'RegionalBuildings', uniforms: { ...common }, vertexShader: buildingVertex, fragmentShader: buildingFragment,
  });
  const district = new ShaderMaterial({
    name: 'RegionalFootprints', uniforms: { ...common }, vertexShader: districtVertex,
    fragmentShader: buildingFragment, defines: { CLOSE_DISTRICT: 1 },
  });
  const woods = new ShaderMaterial({
    side: DoubleSide,
    name: 'RegionalCanopies', uniforms: { ...common, optics, crowns: { value: textures.canopy } }, vertexShader: crownVertex, fragmentShader: crownFragment,
  });
  const pages = createPages(req);
  const indices = new Map(Array.from(new Set(data.divisions), n => [n, gridIndex(n)] as const));
  const instances = instanceTemplates();
  const denseCanopies = req.view().tier !== 'LOW' && req.view().tier !== 'MEDIUM';
  const scale = data.scale;
  let bufferBytes = [...indices.values()].reduce((total, index) => total + index.array.byteLength, 0);
  const blocks = tiles.map(tile => {
    const { x, z, size, level, col, row } = tile;
    const asset = data.refinements.find(s => s.level === level && s.row === row && s.col === col);
    const page: Page | undefined = asset && { asset, rank: 0, used: 0, opacity: 0 };
    const radius = size * .70711;
    const sphere = new Sphere(new Vector3(x * scale, 0, z * scale), (radius + 110) * scale);
    const block = new Vector4(x, z, size, level);
    function create(geometry: BufferGeometry, material: ShaderMaterial) {
      const mesh = new Mesh(geometry, material);
      mesh.name = material.name + '-' + level + '-' + row + '-' + col;
      mesh.renderOrder = -20;
      mesh.frustumCulled = false;
      mesh.raycast = ignore;
      mesh.position.set(x * scale, 0, z * scale);
      mesh.scale.setScalar(scale);
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      return mesh;
    }
    const terrain = create(surface(tile, indices.get(tile.divisions)!), land);
    terrain.onBeforeRender = () => {
      land.uniforms.block.value = block;
      land.uniforms.chart.value = charts[level];
      land.uniforms.parent.value = charts[Math.min(level + 1, charts.length - 1)];
      land.uniforms.detail.value = lens.chart() ?? page?.texture ?? textures.albedo;
      land.uniforms.detailWeight.value = page?.opacity ?? 0;
      land.uniformsNeedUpdate = true;
    };
    bufferBytes += tile.terrain.byteLength + tile.buildings.byteLength + tile.foliage.byteLength;
    bufferBytes += tile.district.byteLength + tile.civic.byteLength + tile.power.byteLength;
    const civic = tile.civic.length ? create(districtGeometry(tile.civic),district) : null;
    const power = tile.power.length ? create(districtGeometry(tile.power),district) : null;
    const buildings = tile.district.length ? create(districtGeometry(tile.district), district)
      : tile.buildings.length ? create(instances(tile.buildings, true), city) : null;
    const canopies = tile.foliage.length ? create(instances(tile.foliage, false, denseCanopies && !level), woods) : null;
    return { sphere, size, level, terrain, buildings, canopies, page, civic, power };
  });
  const frustum = new Frustum();
  const clip = new Matrix4();
  const offset = new Vector3();
  const heading = new Vector3();
  const previous = new Vector3();
  const lookAhead = new Vector3();
  const candidates: Page[] = [];
  let visible = 0;
  const valleys=valleyDetail(req,data,land,charts,nextFrame,()=>lens.chart() ?? textures.albedo);
  group.add(valleys.group);
  const lens=riverLens(req,light,blocks,data,scale,optics,valleys,woods,nextFrame);
  return {
    group,lens,
    suspend: pages.suspend,
    update() {
      const { camera, size } = req.get();
      const { tier, treesVisible } = req.view();
      const low = tier === 'LOW';
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      // Plane 4 in Three r170 is the far plane. No changes to the R3F camera.
      frustum.planes[4].constant += 18000;
      const pixels = size.height * camera.projectionMatrix.elements[5] * .5;
      camera.getWorldDirection(heading);
      lookAhead.copy(heading).sub(previous).multiplyScalar(.42).add(heading).normalize();
      previous.copy(heading);
      visible = candidates.length = 0;
      for (const block of blocks) {
        const { sphere, terrain, buildings, canopies, page, level, civic, power } = block;
        const seen = frustum.intersectsSphere(sphere);
        terrain.visible = seen;
        if (seen) visible++;
        offset.subVectors(sphere.center, camera.position);
        const distance = Math.max(1, offset.length());
        const ppm = pixels * scale / Math.max(distance * .53, distance - sphere.radius * .7);
        // Keep all near roofs. Subpixel silhouettes yield before the park or DPR.
        if (buildings) buildings.visible = seen && (level < 3 || ppm * (level > 3 ? 58 : 12) > (low ? 1.15 : .46));
        if (canopies) canopies.visible = seen && treesVisible && (level < 2 || ppm * 12 > (low ? 1.9 : .69));
        if (civic) civic.visible = seen && (level < 2 || ppm*22 > (low ? 1.2 : .72));
        if (power) power.visible = seen && treesVisible && ppm*29 > (low ? 3. : 1.16);
        if (!page || !seen) continue;
        const screenError = block.size * ppm / 252;
        if (screenError < (page.texture ? .53 : .74)) continue;
        const alignment = Math.max(0, offset.dot(lookAhead) / distance);
        // At high elevations several large outer pages can have the same
        // screen error as the nearest district. Prefer the park seam.
        page.rank = screenError * (level === 2 ? .53 : 1) * (.58 + alignment) * (page.texture ? 1.24 : 1);
        candidates.push(page);
      }
      if (valleys.ready()) for (const tile of valleys.tiles) tile.terrain.visible=frustum.intersectsSphere(tile.sphere);
      pages.update(candidates, tier);
      lens.update();
    },
    stats: () => ({ visible, blocks: blocks.length, bufferBytes, ...valleys.stats(), ...lens.stats(), ...pages.stats() }),
    dispose() {
      group.removeFromParent();
      lens.group.removeFromParent();
      lens.dispose();
      valleys.dispose();
      pages.dispose();
      for (const child of group.children) (child as Mesh).geometry.dispose();
      group.clear();
      land.dispose();
      city.dispose();
      district.dispose();
      woods.dispose();
    },
  };
}

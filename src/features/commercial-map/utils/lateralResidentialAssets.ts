import { installRecessedGlass } from './recessedGlass';
import {createArchitecturalPane, createPlantingGeometry} from './architecturalDetails';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LATERAL_DISTRICT_METERS_TO_WORLD } from '../data/lateralResidentialDistrict';
import type { ResidentialBatchKind, ResidentialSurface } from './lateralResidentialGeometry';

/** Unit meshes shared by every property; all upward surfaces use +Y winding. */
export function createResidentialRoof(hip: boolean) {
  const vertices = hip
    ? [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [-.24, 1, 0], [.24, 1, 0]]
    : [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [-.5, 1, 0], [.5, 1, 0]];
  const faces = [[0, 4, 5], [0, 5, 1], [1, 5, 2], [2, 5, 4], [2, 4, 3], [3, 4, 0]];
  const geometry = new THREE.BufferGeometry();
  const points = faces.flatMap((face) => face.flatMap((index) => vertices[index]));
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  // Split UVs at the hips. End triangles run along Z, including the vertical
  // gables, and the four inclined planes use distance from the ridge.
  const uvs = faces.flatMap((face, index) => face.flatMap(vertex => {
    const [x, y, z] = vertices[vertex];
    return [(index === 2 || index === 5 ? z : x) + .5, 1 - y];
  }));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

// One program for both roof batches. UV.x follows the eave. UV.y includes
// the rise, so the pitch does not compress the tile course. The Ultra atlas
// wraps this same hook and adds the fine normal and roughness response.
function installRoofFinish(material: THREE.MeshStandardMaterial) {
  material.customProgramCacheKey = () => 'district-roof-metres-v2';
  material.onBeforeCompile = shader => {
    const varyings = 'varying vec3 roofFace; varying vec2 gablePoint;\n';
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      {
      vec3 roofExtent = vec3(1.);
      #ifdef USE_INSTANCING
        roofExtent = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz),
                      length(instanceMatrix[2].xyz)) / ${LATERAL_DISTRICT_METERS_TO_WORLD};
      #endif
      bool endFace = abs(normal.x) > .5;
      bool gable = abs(normal.y) < .001;
      float run = endFace ? (gable ? 0. : .26 * roofExtent.x) : roofExtent.z * .5;
      vec2 metres = uv * vec2(endFace ? roofExtent.z : roofExtent.x, length(vec2(run, roofExtent.y)));
      roofFace = vec3(metres, gable ? 1. : 0.);
      gablePoint = vec2((uv.x-.5)*roofExtent.z, (1.-uv.y)*roofExtent.y);
      }
    `);
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      // Nominal 25 cm pan and 34 cm exposure. Derivatives precede fract.
      {
      vec2 course = roofFace.xy / vec2(.25,.34);
      vec2 footprint = fwidth(course);
      vec2 weight = 1. - smoothstep(vec2(.16),vec2(.58),footprint);
      vec2 p = fract(course);
      float lap = (1.-smoothstep(.015,.095+footprint.y,p.y))*weight.y;
      float roll = cos(p.x * 6.2831853);
      float groove = 1.-smoothstep(.02,.085+footprint.x,min(p.x,1.-p.x));
      diffuseColor.rgb *= 1.-.26*lap + weight.x*(.086*roll-.23*groove);
      // A plastered end wall does not inherit the rows of the adjacent slope.
      vec2 edge = fwidth(gablePoint);
      if (roofFace.z > .5) {
        diffuseColor.rgb = vec3(.64,.595,.48) * (.86+.14*smoothstep(0.,.22,roofFace.y));
        // Small slatted vent at the base of sufficiently tall end walls.
        vec2 d = abs(gablePoint-vec2(0.,.34));
        vec2 vent = 1.-smoothstep(vec2(.34,.126),vec2(.36,.146)+edge,d);
        float slats = cos(gablePoint.y * 125.664) * (1.-smoothstep(.009,.029,edge.y));
        float mask = vent.x * vent.y * smoothstep(.65,.8,roofFace.y+gablePoint.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13,.062,.031) * (1.+.4*slats),mask);
      }
      }
    `);
  };
}

// Local coordinates keep the grain attached to the plaster when a block
// turns along the avenue. Reserve the lowest 20 cm for splash protection.
// No colour is baked in for a particular sun direction.
function installWallFinish(material: THREE.MeshStandardMaterial) {
  material.customProgramCacheKey = () => 'district-elevation-v1';
  material.onBeforeCompile = shader => {
    const varyings = 'varying vec4 wallFace;\n';
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      {
        vec3 sizeM = vec3(1.);
        #ifdef USE_INSTANCING
          sizeM = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz),
                       length(instanceMatrix[2].xyz)) / ${LATERAL_DISTRICT_METERS_TO_WORLD};
        #endif
        vec3 p = (position + .5) * sizeM;
        wallFace = vec4(abs(normal.x) > .5 ? p.z : p.x, p.y, sizeM.y-p.y, 1.-abs(normal.y));
      }
    `);
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      {
        vec2 grid = wallFace.xy * 36.;
        float fade = 1.-smoothstep(.28,1.,max(fwidth(grid.x),fwidth(grid.y)));
        vec3 h = fract(floor(grid.xyx)*.1031);
        h += dot(h,h.yzx+33.33);
        float grit = fract((h.x+h.y)*h.z)-.5;
        float foot = 1.-smoothstep(.01,.45,wallFace.y);
        float soffit = 1.-smoothstep(0.,.34,wallFace.z);
        float fullHeight = smoothstep(.75,1.25,wallFace.y+wallFace.z);
        diffuseColor.rgb *= 1.+wallFace.w*(.115*fade*grit - fullHeight*(.31*foot+.16*soffit));
      }
    `);
  };
}

function poolGeometry(rounded: boolean, kidney: boolean) {
  const shape = new THREE.Shape();
  if (kidney) {
    shape.moveTo(-.5, 0);
    shape.bezierCurveTo(-.5, -.4, -.28, -.52, .02, -.47);
    shape.bezierCurveTo(.5, -.58, .65, -.18, .34, .03);
    shape.bezierCurveTo(.2, .2, .54, .36, .25, .48);
    shape.bezierCurveTo(-.15, .6, -.5, .36, -.5, 0);
  } else {
    const r = rounded ? .22 : .035;
    shape.moveTo(-.5 + r, -.5); shape.lineTo(.5 - r, -.5);
    shape.quadraticCurveTo(.5, -.5, .5, -.5 + r); shape.lineTo(.5, .5 - r);
    shape.quadraticCurveTo(.5, .5, .5 - r, .5); shape.lineTo(-.5 + r, .5);
    shape.quadraticCurveTo(-.5, .5, -.5, .5 - r); shape.lineTo(-.5, -.5 + r);
    shape.quadraticCurveTo(-.5, -.5, -.5 + r, -.5);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 10 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, -.5, 0);
  return geometry;
}

export function createResidentialPalm(detailed: boolean) {
  const positions: number[] = [];
  const triangle = (a: number[], b: number[], c: number[]) => {
    positions.push(...a, ...b, ...c, ...c, ...b, ...a); // opaque two-sided fronds without alpha sorting
  };
  const fronds = detailed ? 22 : 12;
  for (let leaf = 0; leaf < fronds; leaf++) {
    const angle = leaf * 2.399963;
    const length = .36 + (leaf % 4) * .04;
    const segments = detailed ? 7 : 3;
    const point = (u: number, side = 0): number[] => {
      const radius = length * u;
      const width = Math.sin(Math.PI * u) * (detailed ? .037 : .063) * side;
      return [Math.cos(angle) * radius - Math.sin(angle) * width,
        .17 * Math.min(1, 5 * u) + Math.sin(u * Math.PI * .94) * (.2 + leaf % 3 * .025) - u * u * .31,
        Math.sin(angle) * radius + Math.cos(angle) * width];
    };
    for (let n = 0; n < segments; n++) {
      const u = n / segments, v = (n + 1) / segments;
      // Both sides coincide at the stem and at the tip. Keep one
      // triangle at each end instead of submitting degenerate pairs.
      if (n + 1 < segments) triangle(point(u, -1), point(v, -1), point(v, 1));
      if (n > 0) triangle(point(u, -1), point(v, 1), point(u, 1));
      if (detailed && n > 0) {
        for (const side of [-1, 1]) {
          const center = point(u);
          const tip = point(Math.min(1, u + .18), side * 2.5);
          triangle(center, tip, point(Math.min(1, u + .105), side * .35));
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(positions.flatMap((_value, i) => i % 3 === 0 ? [positions[i] + .5, positions[i + 2] + .5] : []), 2));
  geometry.computeVertexNormals();
  return geometry;
}

export function createResidentialSharedAssets(vegetationEnabled = true) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2);
  const geometries: Record<ResidentialBatchKind, THREE.BufferGeometry | null> = {
    masonry: box, hipRoof: createResidentialRoof(true), gableRoof: createResidentialRoof(false), flatRoof: box,
    trunk: new THREE.CylinderGeometry(.5, .6, 1, 7), canopy: vegetationEnabled ? createPlantingGeometry('crown') : null, palm: vegetationEnabled ? createResidentialPalm(true) : null,
    detail: box, glass: createArchitecturalPane(), solar: box, poolRect: poolGeometry(false, false),
    poolRounded: poolGeometry(true, false), poolKidney: poolGeometry(false, true), lamp: box, lightPool: plane,
  };
  const farPalm = vegetationEnabled ? createResidentialPalm(false) : null;
  const materials = Object.fromEntries<THREE.Material>(Object.keys(geometries).filter(key => geometries[key as ResidentialBatchKind]).map((key) => {
    const kind = key as ResidentialBatchKind;
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: kind.startsWith('pool') ? .42 : .88,
      metalness: kind === 'solar' ? .15 : 0, name: `district-${kind}` });
    if (kind.startsWith('pool')) {
      // Water alone receives a restrained night tint; coping/decks stay opaque.
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance *= step(diffuseColor.r * 1.3, diffuseColor.b);');
      };
      material.customProgramCacheKey = () => 'district-pool-water-v1';
    }
    if (kind === 'hipRoof' || kind === 'gableRoof') installRoofFinish(material);
    if (kind === 'masonry') installWallFinish(material);
    if (kind === 'canopy') material.vertexColors = true;
    if (kind === 'glass') {
      installRecessedGlass(material);
      material.vertexColors = true;
      material.roughness = .19;
      material.metalness = .16;
      material.envMapIntensity = 1.28;
    }
    if (kind === 'solar') {
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec2 cell = vUv * vec2(8., 12.);
          vec2 grid = fract(cell);
          float aa = max(fwidth(cell.x), fwidth(cell.y));
          float seam = smoothstep(.025, .075 + aa, min(grid.x, grid.y));
          diffuseColor.rgb *= mix(mix(1.3, .85, seam), .89, smoothstep(.12,.6,aa));`);
      };
      material.defines = { USE_UV: '' };
      material.customProgramCacheKey = () => 'district-surface-solar-v2';
    }
    return [kind, material];
  })) as Record<ResidentialBatchKind, THREE.Material>;
  materials.lightPool.dispose();
  materials.lightPool = new THREE.ShaderMaterial({
    name: 'district-lamp-ground', transparent: true, depthWrite: false, depthTest: true,
    uniforms: { brightness: { value: 0 } },
    vertexShader: 'varying vec2 vPool; void main(){vPool=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}',
    fragmentShader: 'varying vec2 vPool; uniform float brightness; void main(){float r=length(vPool); float a=pow(max(0.0,1.0-r),2.0)*brightness;gl_FragColor=vec4(1.0,0.79,0.43,a);}',
  });
  return { geometries, farPalm, materials, dispose() {
    new Set([...Object.values(geometries), farPalm]).forEach((geometry) => geometry?.dispose());
    Object.values(materials).forEach((material) => material.dispose());
  } };
}

export function createResidentialGround(surfaces: readonly ResidentialSurface[]) {
  const parts = surfaces.map((surface) => {
    const shape = new THREE.Shape(surface.polygon.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geometry = new THREE.ShapeGeometry(shape); geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, surface.elevation, 0);
    const color = new THREE.Color(surface.color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) { colors[i] = color.r; colors[i + 1] = color.g; colors[i + 2] = color.b; }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geometry;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((part) => part.dispose());
  return merged;
}

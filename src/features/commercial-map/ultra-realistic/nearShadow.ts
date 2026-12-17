import {
  BoxGeometry, Color, DepthTexture, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LessEqualCompare, LinearFilter, Matrix4, Mesh, MeshDepthMaterial, NoBlending,
  OrthographicCamera, Scene, ShaderChunk, UnsignedIntType, Vector3, WebGLRenderTarget,
  type DirectionalLight, type Texture,
} from 'three';
import type { Request } from './runtime';
import { accessShape } from './garden';

// Three r170. Substitute just the direct sun's visibility before BRDF evaluation.
// The base shadow still owns every other light, the rest of the park and every
// unmodified material. A multiplicative second shadow would double-darken edges.
// getShadow runs the park's full PCF kernel. Inside the fully resolved
// local patch all of those taps used to be mixed away. Keep a separate
// scope per light because Three unrolls the loop before compiling GLSL.
export const sunLighting = ShaderChunk.lights_fragment_begin.replace(
  /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]+?\)) : 1\.0;/,
  `if (directLight.visible && receiveShadow) {
    vec2 localSun = sunVisibility(finishPosition,directLight.direction);
    if (localSun.x >= 1.) directLight.color *= localSun.y;
    else directLight.color *= mix($1,localSun.y,localSun.x);
  }`,
);

export const sunVisibility = /* glsl */`
uniform highp sampler2DShadow localDepth;
uniform mat4 toSun;
uniform float localWeight;
uniform float shadowPixel;
vec2 sunVisibility(vec3 pos,vec3 light) {
  if (localWeight<=0.) return vec2(0.);
  // Use the actual receiver plane, before tile/paint normals. A filter tap
  // one texel uphill compares against a different depth even on a plain wall.
  vec3 n = normalize(cross(dFdx(pos),dFdy(pos)));
  vec3 p = (toSun * vec4(pos,1.)).xyz*.5+.5;
  vec2 edge = abs(p.xy-.5);
  float weight = localWeight*(1.-smoothstep(.32,.493,max(edge.x,edge.y)));
  if (weight<=0. || p.z<=0. || p.z>=1.) return vec2(0.);
  float facing = max(.081,dot(n,light * mat3(viewMatrix)));
  // Camera width 15, depth 95.95. For the four bilinear footprints keep
  // one texel of slope bias, plus a small 4 mm contact tolerance.
  vec2 dz = (mat3(toSun)*n).xy * (7.5*15./95.95) / facing;
  dz = clamp(dz,vec2(-1.42),vec2(1.42));
  p.z -= .00000625 + shadowPixel * dot(abs(dz),vec2(1.015));
  vec2 a = vec2(.38,.87)*shadowPixel;
  vec2 b = vec2(-a.y,a.x);
  float visibility = texture(localDepth,vec3(p.xy+a,p.z+dot(a,dz)))
                   + texture(localDepth,vec3(p.xy-a,p.z-dot(a,dz)))
                   + texture(localDepth,vec3(p.xy+b,p.z+dot(b,dz)))
                   + texture(localDepth,vec3(p.xy-b,p.z-dot(b,dz)));
  return vec2(weight,visibility*.25);
}
`;

const half = 7.5;
const snap = half/4;
const square = (n: number) => Math.round(n/snap)*snap;
const options = { blending: NoBlending, colorWrite: false, side: DoubleSide } as const;

/**
 * A cached 100 m sunlight patch, aligned to texels in light space. Rotation
 * alone costs no depth refresh. The stage borrows only leaf meshes (no R3F
 * children or parent changes) and never touches the main camera or its target.
 */
export function nearShadow({ get, view }: Request) {
  const { gl, scene } = get();
  const sun = scene.getObjectByName('CommercialMapAuthoritativeSunLight') as DirectionalLight;
  const stage = new Scene();
  stage.matrixWorldAutoUpdate = false;
  const solid = new MeshDepthMaterial(options);
  const foliage = new MeshDepthMaterial({ ...options, alphaTest: .38 });
  // The access tree batches mix wood and leaves. A single atlas alpha test
  // on both would punch leaf-shaped holes through the trunk's shadow.
  const access = new MeshDepthMaterial({ ...options, alphaTest:.32 });
  access.customProgramCacheKey = () => 'access-shadow-v1';
  access.onBeforeCompile = shader => {
    shader.vertexShader = '#define DEPTH_PASS\nattribute float internalFoliage; varying float leafMask;\n'
      + shader.vertexShader.replace('#include <project_vertex>', 'leafMask = internalFoliage;\n' + accessShape);
    shader.fragmentShader = 'varying float leafMask;\n' + shader.fragmentShader.replace('#include <alphatest_fragment>',
      'if(leafMask<.5) diffuseColor.a = 1.;\n#include <alphatest_fragment>');
  };
  const camera = new OrthographicCamera(-half,half,half,-half,.05,96);
  const direction = new Vector3(), next = new Vector3(), focus = new Vector3();
  const east = new Vector3(), vertical = new Vector3(), up = new Vector3(0,1,0);
  const size = view().tier === 'ULTRA' ? 2048 : 1536;
  // Three r170's generic null sampler has no allocated depth storage at the
  // first offscreen draw. Supply a real compare texture even with weight 0.
  const blank = new DepthTexture(1,1,UnsignedIntType);
  blank.compareFunction = LessEqualCompare;
  blank.needsUpdate = true;
  const uniforms = {
    localDepth: { value: blank as Texture | null }, toSun: { value: new Matrix4() },
    shadowPixel: { value: 1/size }, localWeight: { value: 0 },
  };
  let patch: WebGLRenderTarget | undefined;
  let priorX = Infinity, priorY = Infinity, priorZ = Infinity, refreshed = 0, dirty = true, frames = 0;
  function allocate() {
    const depth = new DepthTexture(size,size,UnsignedIntType);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    depth.name = 'Sol local • oclusão';
    return new WebGLRenderTarget(size,size,{ depthTexture: depth });
  }

  function draw() {
    patch ??= allocate();
    const previous = gl.getRenderTarget(), face = gl.getActiveCubeFace(), level = gl.getActiveMipmapLevel();
    const { autoUpdate, needsUpdate } = gl.shadowMap;
    const autoClear = gl.autoClear;
    const leaves: Mesh[] = [], trees: Mesh[] = [];
    const atlas = view().leafAtlas;
    try {
      scene.traverseVisible(mesh => {
        if (!(mesh instanceof Mesh) || mesh.children.length || Array.isArray(mesh.material)
          || !mesh.material.visible || mesh.material.transparent) return;
        const leaf = atlas && mesh.material.map === atlas;
        if (!leaf && !mesh.castShadow && mesh.material.name !== 'pilot-bark' && mesh.material.name !== 'ArvoredoLeaf') return;
        if (!leaf && (mesh.material.alphaTest || mesh.material.isShaderMaterial)) return;
        mesh.updateWorldMatrix(true,false);
        if (!leaf) stage.children.push(mesh);
        else if (mesh.material.name === 'AccessTree') trees.push(mesh);
        else leaves.push(mesh);
      });
      gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
      gl.autoClear = false;
      gl.setRenderTarget(patch);
      gl.clear(false,true,false);
      stage.overrideMaterial = solid;
      gl.render(stage,camera);
      if (atlas) for (const [batch, material] of [[leaves,foliage], [trees,access]] as const) {
        if (!batch.length) continue;
        stage.children = batch;
        if (material.map !== atlas) {
          material.map = atlas;
          material.needsUpdate = true;
        }
        stage.overrideMaterial = material;
        gl.render(stage,camera);
      }
      uniforms.localDepth.value = patch.depthTexture;
      uniforms.toSun.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frames++;
    } finally {
      stage.children.length = 0;
      stage.overrideMaterial = null;
      gl.autoClear = autoClear;
      gl.shadowMap.autoUpdate = autoUpdate;
      gl.shadowMap.needsUpdate = needsUpdate;
      gl.setRenderTarget(previous,face,level);
    }
  }

  // r170 specializes depth programs for instancing and instance colour,
  // even on a colourless target. Link all six layouts during the download
  // when the camera starts on foot, without drawing the park a second time.
  const proxy = new Group();
  const layout = new BoxGeometry();
  layout.setAttribute('internalFoliage',new Float32BufferAttribute(new Float32Array(24),1));
  const temporary = [solid.clone(),solid.clone(),foliage.clone()];
  const atlas = view().leafAtlas;
  const tier = view().tier;
  if (get().camera.position.y < 8 && sun.castShadow && sun.intensity>.15 &&
    (tier === 'HIGH' || tier === 'ULTRA')) {
    const instance = (material:MeshDepthMaterial,colour=false) => {
      const mesh = new InstancedMesh(layout,material,1);
      if (colour) mesh.setColorAt(0,new Color());
      proxy.add(mesh);
    };
    proxy.add(new Mesh(layout,solid));
    instance(temporary[0]);
    instance(temporary[1],true);
    if (atlas) {
      access.map = foliage.map = temporary[2].map = atlas;
      instance(foliage);
      instance(temporary[2],true);
      instance(access);
    }
  }

  return {
    proxy, stage, uniforms,
    update(changed: boolean) {
      const eye = get().camera.position;
      const { tier } = view();
      const enabled = (tier === 'HIGH' || tier === 'ULTRA') && eye.y < 8 && sun.castShadow && sun.intensity>.15;
      dirty ||= changed;
      if (!enabled) {
        uniforms.localWeight.value = 0;
        dirty = true;
        return;
      }
      next.copy(sun.position).sub(sun.target.position).normalize();
      const now = performance.now();
      if (dirty || (next.dot(direction)<.999998 && now-refreshed>140)) {
        direction.copy(next);
        east.crossVectors(up,direction).normalize();
        vertical.crossVectors(direction,east).normalize();
        dirty = true;
      }
      focus.set(eye.x,Math.min(1.1,eye.y),eye.z);
      const x = square(focus.dot(east)), y = square(focus.dot(vertical));
      const z = Math.round(focus.dot(direction)/16)*16;
      if (dirty || x !== priorX || y !== priorY || z !== priorZ) {
        focus.copy(east).multiplyScalar(x).addScaledVector(vertical,y).addScaledVector(direction,z);
        camera.position.copy(focus).addScaledVector(direction,48);
        camera.lookAt(focus);
        camera.updateMatrixWorld();
        draw();
        priorX = x;
        priorY = y;
        priorZ = z;
        refreshed = now;
        dirty = false;
      }
      uniforms.localWeight.value = Math.min(1,(8-eye.y)/4);
    },
    stats: () => ({ sunPasses: frames, sunTargetBytes: patch ? 8*size*size : 0 }),
    dispose() {
      stage.children.length = 0;
      proxy.children.forEach(child=>{ if (child instanceof InstancedMesh) child.dispose(); });
      proxy.clear();
      temporary.forEach(m=>m.dispose());
      layout.dispose();
      blank.dispose();
      solid.dispose();
      foliage.dispose();
      access.dispose();
      uniforms.localDepth.value = null;
      patch?.dispose();
    },
  };
}
export type LocalSun = ReturnType<typeof nearShadow>;

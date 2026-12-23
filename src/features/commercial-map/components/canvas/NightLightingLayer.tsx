import { useParkStore } from "../../state/useCommercialMapStore";
import { useNightMotion } from './useNightMotion';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  CommercialElectricalConnection,
  CommercialElectricalNode,
} from '../../data/electricalInfrastructure';
import type { MapEntity } from '../../types';
import {
  buildElectricalSceneLayout,
  type ElectricalSceneLayout,
} from '../../utils/electricalInfrastructure';
import { buildNightLampFixtures, NIGHT_LIGHTING_CONFIG } from '../../utils/nightLighting';
import { commercialRainRuntime } from "../../utils/rainRuntime";
import { useCommercialMapStore } from '../../state/useCommercialMapStore';
import {
  headquartersNightReceiver,
  headquartersReceiverFixtures,
  HEADQUARTERS_NIGHT_MASK_POINTS,
  HEADQUARTERS_NIGHT_WALLS,
  HEADQUARTERS_POOL_MASK_SHADER,
} from './headquarters/nightReceiver';

const NO_RAYCAST = () => undefined;
const REVEAL_EPSILON = 0.002;
/** The direct path used while the camera moves blends against already
 * tone-mapped pixels, where the same pool reads stronger; these keep both
 * render paths visually matched. */
const DIRECT_PATH_MULTIPLY_GAIN = 0.7;
const DIRECT_PATH_SCREEN_GAIN = 0.85;
const DIRECT_PATH_GLOW_GAIN = 0.8;

const LAMP_ATTRIBUTE = 'aLamp';

const POOL_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aLamp;
  varying vec2 vLocal;
  varying vec4 vLamp;
  varying vec2 vPoolWorld;
  varying vec3 vPoolPosition;
  void main() {
    vLocal = position.xz;
    vLamp = aLamp;
    vec4 worldPosition=modelMatrix * instanceMatrix * vec4(position, 1.0);
    vPoolWorld=worldPosition.xz;
    vPoolPosition=worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const POOL_FRAGMENT_SHADER = /* glsl */ `
  ${HEADQUARTERS_POOL_MASK_SHADER}
  uniform float uReveal;
  uniform float uGain;
  uniform vec3 uCool;
  uniform vec3 uWarm;
  varying vec2 vLocal;
  varying vec4 vLamp;
  void main() {
    // Project the mask to the receiver plane, not the elevated park pool.
    // This avoids a camera-dependent cut line across the frontage.
    vec3 viewRay=vPoolPosition-cameraPosition;
    float groundT=(uHqGround-cameraPosition.y)/min(-0.00001,viewRay.y);
    vec2 receiverPoint=(cameraPosition+viewRay*groundT).xz;
    bool inHq=inHeadquarters(receiverPoint);
    if(uHqOnly>0.5 ? !inHq : (inHq || crossesHeadquartersWall(vPoolWorld,receiverPoint)))discard;
    // Local +X points away from the pole: stretch the pool along the throw.
    vec2 p = vec2(vLocal.x * 0.86, vLocal.y);
    float d2 = dot(p, p);
    if (d2 >= 1.0) discard;
    float pool = pow(1.0 - d2, 2.1);
    float hotspot = exp(-d2 * 7.0) * 0.3;
    float angle = atan(vLocal.y, vLocal.x);
    float streak = 1.0 + 0.055 * sin(angle * 6.0 + vLamp.z * 6.2831) * smoothstep(0.15, 0.7, sqrt(d2));
    float reveal = smoothstep(vLamp.z * 0.5, vLamp.z * 0.5 + 0.5, uReveal);
    vec3 tint = mix(uCool, uWarm, vLamp.y);
    vec3 light = tint * (pool + hotspot) * streak * vLamp.x * uGain * reveal;
    gl_FragColor = vec4(light, 1.0);
  }
`;

const GLOW_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aLamp;
  uniform float uSize;
  uniform float uMinAngular;
  varying vec2 vLocal;
  varying vec4 vLamp;
  varying float vBoost;
  void main() {
    vLocal = position.xy;
    vLamp = aLamp;
    vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float dist = max(0.001, -center.z);
    // Keep a few pixels of halo from any distance so far poles still read.
    float size = max(uSize, dist * uMinAngular);
    vBoost = uSize / size;
    center.xy += position.xy * size * 0.5;
    gl_Position = projectionMatrix * center;
  }
`;

const GLOW_FRAGMENT_SHADER = /* glsl */ `
  uniform float uReveal;
  uniform float uGain;
  uniform vec3 uColor;
  varying vec2 vLocal;
  varying vec4 vLamp;
  varying float vBoost;
  void main() {
    float d2 = dot(vLocal, vLocal);
    if (d2 >= 1.0) discard;
    float halo = exp(-d2 * 5.5) * (1.0 - d2);
    float core = exp(-d2 * 40.0);
    float reveal = smoothstep(vLamp.z * 0.5, vLamp.z * 0.5 + 0.5, uReveal);
    float energy = mix(1.0, vBoost, 0.72);
    vec3 color = uColor * (halo * 0.55 + core * 1.35) * vLamp.x * uGain * reveal * energy;
    gl_FragColor = vec4(color, 1.0);
  }
`;

function createLampAttribute(values: Float32Array) {
  const attribute = new THREE.InstancedBufferAttribute(values, 4);
  attribute.name = LAMP_ATTRIBUTE;
  return attribute;
}

function createPoolMaterial(
  name: string,
  gain: number,
  blend: {
    blendSrc: THREE.BlendingSrcFactor;
    blendDst: THREE.BlendingDstFactor;
  },
) {
  const config = NIGHT_LIGHTING_CONFIG;
  return new THREE.ShaderMaterial({
    name,
    uniforms: {
      uReveal: { value: 0 },
      uGain: { value: gain },
      uCool: { value: new THREE.Color(config.colors.poolCool) },
      uWarm: { value: new THREE.Color(config.colors.poolWarm) },
      uHqActive: { value: 0 },
      uHqOnly: { value: 0 },
      uHqGround: { value: 0 },
      uHqBounds: { value: new THREE.Vector4() },
      uHqPolygon: {
        value: Array.from({ length: HEADQUARTERS_NIGHT_MASK_POINTS }, () => new THREE.Vector2()),
      },
      uHqWalls: {
        value: Array.from({ length: HEADQUARTERS_NIGHT_WALLS }, () => new THREE.Vector4()),
      },
    },
    vertexShader: POOL_VERTEX_SHADER,
    fragmentShader: POOL_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: blend.blendSrc,
    blendDst: blend.blendDst,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    fog: false,
    toneMapped: false,
  });
}

function createLampHead(dusk: THREE.IUniform<number>) {
  const config = NIGHT_LIGHTING_CONFIG;
  const head = new THREE.MeshStandardMaterial({
    name: "CommercialMapNightLampHead",
    color: "#dfe4de",
    emissive: config.colors.led,
    emissiveIntensity: 0,
    roughness: 0.34,
    metalness: 0.12,
    transparent: true,
    opacity: 0,
    toneMapped: false,
  });
  // Only the underside of the casing is luminous at dusk. A filtered rim
  // keeps distant points legible without turning a row of poles into bars.
  const halfSize = new THREE.Vector3(...config.headSize).multiplyScalar(0.5);
  head.customProgramCacheKey = () => "park-led-underside-v1";
  head.onBeforeCompile = (shader) => {
    shader.uniforms.ledDusk = dusk;
    shader.uniforms.ledExtent = { value: halfSize };
    shader.vertexShader =
      "varying vec3 vLed; uniform vec3 ledExtent;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLed = position / ledExtent;",
      );
    shader.fragmentShader =
      "varying vec3 vLed; uniform float ledDusk;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `
        #include <emissivemap_fragment>
        if (ledDusk > 0.) {
          float width = min(1., fwidth(vLed.y));
          float underside = 1. - smoothstep(-.53-width,.07+width,vLed.y);
          float lens = underside*(1.-smoothstep(.55,1.12,abs(vLed.x)));
          diffuseColor.rgb *= 1.-.89*ledDusk;
          totalEmissiveRadiance *= mix(1., .025 + lens, ledDusk);
        }`,
      );
  };
  return head;
}

function NightLightingInstances({
  nodes,
  connections,
  surfaceEntities,
  rearRoadsActive,
  polesVisible,
  reducedGraphics,
  resolvedScene,
}: {
  nodes: readonly CommercialElectricalNode[];
  connections: readonly CommercialElectricalConnection[];
  surfaceEntities: readonly MapEntity[];
  rearRoadsActive: boolean;
  polesVisible: boolean;
  reducedGraphics: boolean;
  resolvedScene?: ElectricalSceneLayout;
}) {
  const parkStore = useParkStore();
  const groupRef = useRef<THREE.Group>(null);
  const armRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const glowRef = useRef<THREE.InstancedMesh>(null);
  const poolMultiplyRef = useRef<THREE.InstancedMesh>(null);
  const poolScreenRef = useRef<THREE.InstancedMesh>(null);
  const hqMultiplyRef = useRef<THREE.InstancedMesh>(null);
  const hqScreenRef = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);
  const atmosphere = useThree((state) => commercialRainRuntime(state.scene));
  const nightModeActive = useCommercialMapStore((state) => state.nightModeActive);
  const motion = useNightMotion(nightModeActive);
  const runtime = useRef({
    reveal: nightModeActive ? 1 : 0,
    presence: polesVisible ? 1 : 0,
    applied: -1,
    dusk: 0,
    lastPathGain: -1,
  });
  const config = NIGHT_LIGHTING_CONFIG;

  const fixtures = useMemo(() => {
    const layout = resolvedScene ?? buildElectricalSceneLayout(nodes, connections, surfaceEntities, rearRoadsActive);
    return buildNightLampFixtures(layout.placements, layout.crossarms);
  }, [connections, nodes, rearRoadsActive, surfaceEntities, resolvedScene]);

  const lampValues = useMemo(() => {
    const values = new Float32Array(fixtures.length * 4);
    fixtures.forEach((fixture, index) => {
      values[index * 4] = fixture.intensity;
      values[index * 4 + 1] = fixture.warmth;
      values[index * 4 + 2] = fixture.seed;
      values[index * 4 + 3] = 0;
    });
    return values;
  }, [fixtures]);
  const hqReceiver = useMemo(() => headquartersNightReceiver(surfaceEntities), [surfaceEntities]);
  const hqFixtures = useMemo(
    () => headquartersReceiverFixtures(fixtures, hqReceiver),
    [fixtures, hqReceiver],
  );
  const hqLampValues = useMemo(
    () => new Float32Array(hqFixtures.flatMap((f) => [f.intensity, f.warmth, f.seed, 0])),
    [hqFixtures],
  );

  const geometries = useMemo(() => {
    const arm = new THREE.BoxGeometry(1, 1, 1);
    arm.translate(0.5, 0, 0);
    const head = new THREE.BoxGeometry(...config.headSize);
    const glow = new THREE.PlaneGeometry(2, 2, 1, 1);
    glow.setAttribute(LAMP_ATTRIBUTE, createLampAttribute(lampValues));
    const pool = new THREE.PlaneGeometry(2, 2, 1, 1);
    pool.rotateX(-Math.PI / 2);
    pool.setAttribute(LAMP_ATTRIBUTE, createLampAttribute(lampValues));
    const hqPool = new THREE.PlaneGeometry(2, 2, 1, 1);
    hqPool.rotateX(-Math.PI / 2);
    hqPool.setAttribute(LAMP_ATTRIBUTE, createLampAttribute(hqLampValues));
    return { arm, head, glow, pool, hqPool };
  }, [config.headSize, lampValues, hqLampValues]);

  const materials = useMemo(
    () => ({
      arm: new THREE.MeshStandardMaterial({
        name: 'CommercialMapNightLampArm',
        color: config.colors.arm,
        roughness: 0.62,
        metalness: 0.48,
        transparent: true,
        opacity: 0,
      }),
      head: createLampHead(atmosphere.dusk),
      glow: new THREE.ShaderMaterial({
        name: 'CommercialMapNightLampGlow',
        uniforms: {
          uReveal: { value: 0 },
          uGain: { value: config.glowGain },
          uSize: { value: config.glowSize },
          uMinAngular: { value: 0.0034 },
          uColor: { value: new THREE.Color(config.colors.glow) },
        },
        vertexShader: GLOW_VERTEX_SHADER,
        fragmentShader: GLOW_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      }),
      // Ground light is two blended passes over the same instanced disc:
      //  - multiply, out = dst * (1 + light): lots, grass and roofs regain their
      //    own colour and texture under the lamp, exactly like real irradiance;
      //  - screen, out = dst + light * (1 - dst): a low, bounded lift so dark
      //    asphalt and walkways still show the pool instead of staying black.
      // Neither term can run away: the multiply gain stays under x1.75 and the
      // screen term converges to the lamp colour, so overlaps never clip white.
      poolMultiply: createPoolMaterial(
        'CommercialMapNightLightPoolMultiply',
        config.poolMultiplyGain,
        {
          blendSrc: THREE.DstColorFactor,
          blendDst: THREE.OneFactor,
        },
      ),
      poolScreen: createPoolMaterial('CommercialMapNightLightPoolScreen', config.poolScreenGain, {
        blendSrc: THREE.OneMinusDstColorFactor,
        blendDst: THREE.OneFactor,
      }),
    }),
    [config, atmosphere],
  );
  const hqMaterials = useMemo(() => {
    const copy = (source: THREE.ShaderMaterial) => {
      const material = source.clone();
      // Share fade/path uniforms with the park; only the receiver selector differs.
      material.uniforms = { ...source.uniforms, uHqOnly: { value: 1 } };
      return material;
    };
    return {
      multiply: copy(materials.poolMultiply),
      screen: copy(materials.poolScreen),
    };
  }, [materials]);
  useLayoutEffect(() => {
    for (const material of [materials.poolMultiply, materials.poolScreen]) {
      material.uniforms.uHqActive.value = hqReceiver.active ? 1 : 0;
      material.uniforms.uHqBounds.value = hqReceiver.bounds;
      material.uniforms.uHqPolygon.value = hqReceiver.points;
      material.uniforms.uHqWalls.value = hqReceiver.walls;
      material.uniforms.uHqGround.value = hqReceiver.groundY;
    }
    const transform = new THREE.Object3D();
    hqFixtures.forEach((fixture, index) => {
      transform.position.set(fixture.poolCenter[0], hqReceiver.groundY, fixture.poolCenter[2]);
      transform.rotation.set(0, fixture.yawRadians, 0);
      transform.scale.set(fixture.poolRadius, 1, fixture.poolRadius);
      transform.updateMatrix();
      hqMultiplyRef.current?.setMatrixAt(index, transform.matrix);
      hqScreenRef.current?.setMatrixAt(index, transform.matrix);
    });
    for (const mesh of [hqMultiplyRef.current, hqScreenRef.current])
      if (mesh) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingBox();
        mesh.computeBoundingSphere();
      }
    invalidate();
  }, [hqReceiver, hqFixtures, geometries, materials, invalidate]);
  useEffect(() => () => Object.values(hqMaterials).forEach((m) => m.dispose()), [hqMaterials]);

  useLayoutEffect(() => {
    const armMesh = armRef.current;
    const headMesh = headRef.current;
    const glowMesh = glowRef.current;
    const poolMultiplyMesh = poolMultiplyRef.current;
    const poolScreenMesh = poolScreenRef.current;
    if (!armMesh || !headMesh || !poolMultiplyMesh || !poolScreenMesh) return;
    const transform = new THREE.Object3D();
    const armThickness = 0.028;
    fixtures.forEach((fixture, index) => {
      transform.position.set(...fixture.armOrigin);
      transform.rotation.set(0, fixture.yawRadians, 0);
      transform.scale.set(fixture.armLength, armThickness, armThickness);
      transform.updateMatrix();
      armMesh.setMatrixAt(index, transform.matrix);

      transform.position.set(...fixture.headPosition);
      transform.position.y -= config.headSize[1] * 0.35;
      transform.rotation.set(0, fixture.yawRadians, 0);
      transform.scale.set(1, 1, 1);
      transform.updateMatrix();
      headMesh.setMatrixAt(index, transform.matrix);
      if (glowMesh) {
        transform.position.set(...fixture.headPosition);
        transform.position.y -= config.headSize[1] * 0.9;
        transform.rotation.set(0, 0, 0);
        transform.updateMatrix();
        glowMesh.setMatrixAt(index, transform.matrix);
      }

      transform.position.set(...fixture.poolCenter);
      transform.rotation.set(0, fixture.yawRadians, 0);
      transform.scale.set(fixture.poolRadius, 1, fixture.poolRadius);
      transform.updateMatrix();
      poolMultiplyMesh.setMatrixAt(index, transform.matrix);
      poolScreenMesh.setMatrixAt(index, transform.matrix);
    });
    [armMesh, headMesh, glowMesh, poolMultiplyMesh, poolScreenMesh].forEach((mesh) => {
      if (!mesh) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
    });
    if (glowMesh?.boundingSphere) {
      // Billboards grow with distance; pad the culling sphere accordingly.
      glowMesh.boundingSphere.radius += 6;
    }
    runtime.current.applied = -1;
    invalidate();
  }, [config.headSize, fixtures, geometries, invalidate]);

  useEffect(() => {
    runtime.current.applied = -1;
    invalidate();
  }, [invalidate, nightModeActive, polesVisible]);

  useEffect(
    () => () => {
      Object.values(geometries).forEach((geometry) => geometry.dispose());
    },
    [geometries],
  );

  useEffect(
    () => () => {
      Object.values(materials).forEach((material) => material.dispose());
    },
    [materials],
  );

  useFrame((_state, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const state = runtime.current;
    const liveNight = parkStore.getState().nightModeActive;
    const revealTarget = liveNight ? 1 : 0;
    const presenceTarget = polesVisible ? 1 : 0;
    const nextReveal = motion.reduced ? revealTarget : THREE.MathUtils.damp(
      state.reveal,
      revealTarget,
      liveNight ? config.revealLambdaIn : config.revealLambdaOut,
      motion.delta(delta),
    );
    const nextPresence = THREE.MathUtils.damp(state.presence, presenceTarget, 10, delta);
    const revealSettled = Math.abs(nextReveal - revealTarget) < REVEAL_EPSILON;
    const presenceSettled = Math.abs(nextPresence - presenceTarget) < REVEAL_EPSILON;
    state.reveal = revealSettled ? revealTarget : nextReveal;
    state.presence = presenceSettled ? presenceTarget : nextPresence;
    const reveal = state.reveal * state.presence;
    // Use the same fixtures at blue hour. Only the LED and its small halo
    // are lit. Ground pools and the night reveal still belong to Night.
    const dusk = atmosphere.dusk.value * state.presence * (1 - state.reveal);
    const navigating = parkStore.getState().cameraNavigating;
    const pathGain = navigating ? 1 : 0;
    const changed =
      reveal !== state.applied ||
      dusk !== state.dusk ||
      pathGain !== state.lastPathGain;
    if (changed) {
      state.applied = reveal;
      state.dusk = dusk;
      state.lastPathGain = pathGain;
      group.visible = reveal + dusk > REVEAL_EPSILON;
      for (const pool of [
        poolMultiplyRef,
        poolScreenRef,
        hqMultiplyRef,
        hqScreenRef,
      ]) {
        if (pool.current) pool.current.visible = reveal > REVEAL_EPSILON;
      }
      const eased = reveal * reveal * (3 - 2 * reveal);
      materials.arm.opacity = Math.min(1, eased * 1.6 + dusk);
      materials.head.opacity = Math.min(1, eased * 1.6 + dusk);
      materials.head.emissiveIntensity =
        config.headEmissivePeak * eased + 1.65 * dusk;
      materials.poolMultiply.uniforms.uReveal.value = reveal;
      materials.poolMultiply.uniforms.uGain.value =
        config.poolMultiplyGain * (navigating ? DIRECT_PATH_MULTIPLY_GAIN : 1);
      materials.poolScreen.uniforms.uReveal.value = reveal;
      materials.poolScreen.uniforms.uGain.value =
        config.poolScreenGain * (navigating ? DIRECT_PATH_SCREEN_GAIN : 1);
      materials.glow.uniforms.uReveal.value = reveal + dusk;
      materials.glow.uniforms.uSize.value = config.glowSize * (1 - 0.46 * dusk);
      materials.glow.uniforms.uGain.value =
        config.glowGain *
        (1 - 0.62 * dusk) *
        (navigating ? DIRECT_PATH_GLOW_GAIN : 1);
    }
    if (!revealSettled || !presenceSettled) invalidate();
  });

  if (fixtures.length === 0) return null;
  return (
    <group
      ref={groupRef}
      name="camada-iluminacao-noturna"
      visible={
        runtime.current.reveal * runtime.current.presence +
          runtime.current.dusk >
        REVEAL_EPSILON
      }
    >
      <instancedMesh
        ref={armRef}
        name="bracos-luminarias-noturnas"
        args={[geometries.arm, materials.arm, fixtures.length]}
        count={fixtures.length}
        frustumCulled
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={headRef}
        name="luminarias-led-noturnas"
        args={[geometries.head, materials.head, fixtures.length]}
        count={fixtures.length}
        frustumCulled
        raycast={NO_RAYCAST}
      />
      {!reducedGraphics && (
        <instancedMesh
          ref={glowRef}
          name="halos-luminarias-noturnas"
          args={[geometries.glow, materials.glow, fixtures.length]}
          count={fixtures.length}
          frustumCulled
          renderOrder={7}
          raycast={NO_RAYCAST}
        />
      )}
      <instancedMesh
        ref={poolMultiplyRef}
        name="pocas-de-luz-noturnas-irradiancia"
        args={[geometries.pool, materials.poolMultiply, fixtures.length]}
        count={fixtures.length}
        frustumCulled
        renderOrder={5}
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={poolScreenRef}
        name="pocas-de-luz-noturnas-preenchimento"
        args={[geometries.pool, materials.poolScreen, fixtures.length]}
        count={fixtures.length}
        frustumCulled
        renderOrder={6}
        raycast={NO_RAYCAST}
      />
      {hqFixtures.length > 0 && (
        <>
          <instancedMesh
            ref={hqMultiplyRef}
            name="B12:night-pool-irradiance"
            args={[geometries.hqPool, hqMaterials.multiply, hqFixtures.length]}
            renderOrder={5}
            raycast={NO_RAYCAST}
          />
          <instancedMesh
            ref={hqScreenRef}
            name="B12:night-pool-fill"
            args={[geometries.hqPool, hqMaterials.screen, hqFixtures.length]}
            renderOrder={6}
            raycast={NO_RAYCAST}
          />
        </>
      )}
    </group>
  );
}

/**
 * Park-wide LED lighting for Night Mode. Two heads per pole (three on chain
 * junctions) share five instanced draw calls; ground light is approximated by
 * blended pools (irradiance multiply + bounded fill) instead of hundreds of
 * dynamic lights, so the whole network fades in and out without recompiling a
 * single scene material.
 */
export const NightLightingLayer = memo(function NightLightingLayer(props: {
  nodes: readonly CommercialElectricalNode[];
  connections: readonly CommercialElectricalConnection[];
  surfaceEntities: readonly MapEntity[];
  rearRoadsActive?: boolean;
  polesVisible: boolean;
  reducedGraphics: boolean;
  resolvedScene?: ElectricalSceneLayout;
}) {
  if (props.nodes.length === 0) return null;
  return (
    <NightLightingInstances
      key={props.reducedGraphics ? 'night-lighting-reduced' : 'night-lighting-full'}
      nodes={props.nodes}
      connections={props.connections}
      surfaceEntities={props.surfaceEntities}
      rearRoadsActive={props.rearRoadsActive ?? false}
      polesVisible={props.polesVisible}
      reducedGraphics={props.reducedGraphics}
      resolvedScene={props.resolvedScene}
    />
  );
});
